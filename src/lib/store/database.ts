import {
  SEED_PROPERTIES,
  Property,
  ListingSyncChange,
  diffPropertyChanges,
  mapSupabaseRowToProperty,
  mapHostawayListingToProperty,
  updateCachedPropertiesLive,
} from "../hostaway/mockData";
import {
  fetchHostawayCalendar,
  fetchHostawayListings,
  fetchHostawayReservations,
  getHostawayAccessToken,
} from "../hostaway/client";
import { getSupabaseAdmin, getSupabaseClient } from "../supabase/client";

export interface CalendarDay {
  id: string; // propertyId:YYYY-MM-DD
  propertyId: string;
  date: string; // YYYY-MM-DD
  isAvailable: boolean;
  status: "available" | "reserved" | "blocked" | "maintenance" | "hold";
  priceMad: number;
  minimumStay: number;
  reservationId?: string;
  channelName?: "direct" | "airbnbOfficial" | "bookingcom" | "vrbo" | "manual" | "owner" | "cash";
  guestName?: string;
}

export interface CheckoutHold {
  id: string;
  propertyId: string;
  sessionId: string;
  checkInDate: string;
  checkOutDate: string;
  expiresAt: number;
  status: "active" | "converted" | "released" | "expired";
}

export interface Reservation {
  id: string;
  confirmationCode: string; // LXH-2026-XXXX
  hostawayReservationId?: string;
  propertyId: string;
  propertyName: string;
  guestFirstName: string;
  guestLastName: string;
  guestEmail: string;
  guestPhone: string;
  guestCountry: string;
  numberOfGuests: number;
  checkInDate: string;
  checkOutDate: string;
  numberOfNights: number;
  nightlyRateMad: number;
  nightsTotalMad: number;
  cleaningFeeMad: number;
  cityTaxMad: number;
  discountAmountMad: number;
  totalPriceMad: number;
  currency: string;
  bookingStatus: "pending" | "confirmed" | "cancelled" | "exception_review";
  paymentStatus: "unpaid" | "paid" | "partially_refunded" | "refunded" | "failed";
  channelName: "direct" | "airbnbOfficial" | "bookingcom" | "vrbo" | "manual" | "cash";
  acceptedPolicyVersion: string;
  guestNotes?: string;
  internalNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CmiTransaction {
  id: string;
  reservationId: string;
  merchantReference: string;
  cmiTransId?: string;
  cmiOid: string;
  amountMad: number;
  amountCents: number;
  currencyCode: string;
  authCode?: string;
  responseCode?: string;
  hashVerified: boolean;
  status: "initiated" | "authorized" | "captured" | "declined" | "cancelled" | "refunded";
  refundedAmountMad: number;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerInquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  propertyType: string;
  unitsCount: number;
  status: "new" | "contacted" | "qualified" | "closed";
  source: string;
  notes?: string;
  createdAt: string;
}

// Supabase-backed Store (Zero hardcoded local data — hydrates from & persists to Supabase)
class DataStore {
  properties: Property[] = [];
  calendar: Map<string, CalendarDay> = new Map();
  holds: Map<string, CheckoutHold> = new Map();
  reservations: Map<string, Reservation> = new Map();
  cmiTransactions: Map<string, CmiTransaction> = new Map();
  ownerInquiries: OwnerInquiry[] = [];
  lastHostawaySync: string = new Date().toISOString();
  syncStatus: "idle" | "syncing" | "error" = "idle";
  private hydrated = false;
  private hydratingPromise: Promise<void> | null = null;
  private fullSyncPromise: Promise<{
    syncedFromHostaway: number;
    reservationsSynced: number;
    listingsSynced: number;
    hostawayConnected: boolean;
  }> | null = null;
  private lastFullHostawaySyncMs = 0;
  private lastReservationsSyncMs = 0;
  private lastListingsPriceSyncMs = 0;
  private lastListingSyncMs: Map<string, number> = new Map();
  private cleanedSyntheticSeed = false;
  private removedListingIds: Set<string> = new Set();
  private subscribers: Set<() => void> = new Set();

  private loadRemovedIds() {
    if (typeof window !== "undefined") return;
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const store = require("./removedListingsStore");
      store.loadRemovedListingIds().forEach((id: string) => this.removedListingIds.add(String(id)));
    } catch {}
  }

  isListingRemoved(id: string): boolean {
    return this.removedListingIds.has(String(id));
  }

  /**
   * Removes a listing from the website: deletes it (photos, calendar, property row) from
   * Supabase + memory and blocklists the id so Hostaway syncs don't re-import it.
   * Reservation history is kept for accounting.
   */
  async removeProperty(id: string): Promise<boolean> {
    await this.hydrateFromSupabase();
    const pid = String(id);
    const exists = this.properties.some((p) => String(p.id) === pid);
    if (!exists) return false;

    this.removedListingIds.add(pid);
    if (typeof window === "undefined") {
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        require("./removedListingsStore").saveRemovedListingIds(Array.from(this.removedListingIds));
      } catch {}
    }

    this.properties = this.properties.filter((p) => String(p.id) !== pid);
    for (const [key, day] of Array.from(this.calendar.entries())) {
      if (day.propertyId === pid) this.calendar.delete(key);
    }
    SEED_PROPERTIES.splice(0, SEED_PROPERTIES.length, ...this.properties);

    try {
      const supabase = getSupabaseAdmin();
      await supabase.from("property_photos").delete().eq("property_id", pid);
      await supabase.from("calendar_days").delete().eq("property_id", pid);
      await supabase.from("properties").delete().eq("id", pid);
    } catch (err) {
      console.error("Failed to delete listing from Supabase:", err);
    }

    this.notify();
    return true;
  }

  constructor() {
    this.hydrateFromSupabase();
  }

  subscribe(cb: () => void): () => void {
    this.subscribers.add(cb);
    if (!this.hydrated) {
      this.hydrateFromSupabase();
    }
    return () => {
      this.subscribers.delete(cb);
    };
  }

  private notify() {
    this.subscribers.forEach((cb) => cb());
  }

  async hydrateFromSupabase(force = false): Promise<void> {
    if (this.hydrated && !force) return;
    if (this.hydratingPromise) return this.hydratingPromise;

    this.hydratingPromise = (async () => {
      try {
        const supabase = typeof window === "undefined" ? getSupabaseAdmin() : getSupabaseClient();

        // On server, purge legacy synthetic demo rows once so only real Hostaway & real direct bookings exist
        if (typeof window === "undefined" && !this.cleanedSyntheticSeed) {
          this.cleanedSyntheticSeed = true;
          try {
            await supabase
              .from("reservations")
              .delete()
              .in("id", ["RES-1000", "RES-1001", "RES-1002"]);
            await supabase
              .from("calendar_days")
              .delete()
              .in("guest_name", ["Thomas Müller", "Sarah Jenkins", "Owner Stay", "AC Deep Clean"]);
          } catch {}
        }

        const [propsRes, calRes, resvRes, txRes, inqRes] = await Promise.all([
          supabase
            .from("properties")
            .select("*")
            .order("is_featured", { ascending: false })
            .order("base_price_mad", { ascending: false }),
          supabase.from("calendar_days").select("*").limit(5000),
          supabase.from("reservations").select("*").order("created_at", { ascending: false }),
          supabase.from("cmi_transactions").select("*").order("created_at", { ascending: false }),
          supabase.from("owner_inquiries").select("*").order("created_at", { ascending: false }),
        ]);

        this.loadRemovedIds();
        if (propsRes.data && propsRes.data.length > 0) {
          this.properties = propsRes.data
            .map(mapSupabaseRowToProperty)
            .filter((p: Property) => !this.removedListingIds.has(String(p.id)));
          SEED_PROPERTIES.splice(0, SEED_PROPERTIES.length, ...this.properties);
        }

        const syntheticGuestNames = new Set([
          "Thomas Müller",
          "Sarah Jenkins",
          "Owner Stay",
          "AC Deep Clean",
        ]);

        if (calRes.data && calRes.data.length > 0) {
          calRes.data.forEach((row: any) => {
            if (syntheticGuestNames.has(row.guest_name)) return;
            this.calendar.set(row.id, {
              id: row.id,
              propertyId: String(row.property_id),
              date: String(row.date),
              isAvailable: Boolean(row.is_available),
              status: row.status || "available",
              priceMad: Number(row.price_mad || 800),
              minimumStay: Number(row.minimum_stay || 1),
              reservationId: row.reservation_id || undefined,
              channelName: row.channel_name || undefined,
              guestName: row.guest_name || undefined,
            });
          });
        }

        const syntheticResIds = new Set(["RES-1000", "RES-1001", "RES-1002"]);
        if (resvRes.data && resvRes.data.length > 0) {
          resvRes.data.forEach((row: any) => {
            if (syntheticResIds.has(row.id)) return;
            const prop = this.properties.find((p) => p.id === String(row.property_id));
            const isHostaway =
              String(row.id).startsWith("HA-") ||
              String(row.id).startsWith("LXH-HA-") ||
              Boolean(row.hostaway_reservation_id) ||
              (Boolean(row.confirmation_code) && String(row.confirmation_code).includes("-HA-"));
            const rawCh = String(row.channel_name || "").toLowerCase();
            let channelName: Reservation["channelName"] = "direct";
            if (rawCh.includes("booking")) {
              channelName = "bookingcom";
            } else if (rawCh.includes("vrbo")) {
              channelName = "vrbo";
            } else if (rawCh.includes("airbnb")) {
              channelName = "airbnbOfficial";
            } else if (isHostaway || rawCh === "manual" || rawCh === "cash" || rawCh === "direct") {
              channelName = "manual";
            } else {
              channelName = "direct";
            }

            this.reservations.set(row.id, {
              id: row.id,
              confirmationCode: row.confirmation_code,
              hostawayReservationId: row.hostaway_reservation_id || undefined,
              propertyId: String(row.property_id),
              propertyName: row.property_name || prop?.name || `Property #${row.property_id}`,
              guestFirstName: row.guest_first_name,
              guestLastName: row.guest_last_name,
              guestEmail: row.guest_email,
              guestPhone: row.guest_phone,
              guestCountry: row.guest_country || "MA",
              numberOfGuests: Number(row.number_of_guests || 2),
              checkInDate: String(row.check_in_date),
              checkOutDate: String(row.check_out_date),
              numberOfNights: Number(row.number_of_nights || 1),
              nightlyRateMad: Number(row.nightly_rate_mad || 0),
              nightsTotalMad: Number(row.nights_total_mad || 0),
              cleaningFeeMad: Number(row.cleaning_fee_mad || 0),
              cityTaxMad: Number(row.city_tax_mad || 0),
              discountAmountMad: Number(row.discount_amount_mad || 0),
              totalPriceMad: Number(row.total_price_mad || 0),
              currency: row.currency || "MAD",
              bookingStatus: row.booking_status || "confirmed",
              paymentStatus: row.payment_status || "paid",
              channelName,
              acceptedPolicyVersion: row.accepted_policy_version || "2026-v1",
              guestNotes: row.guest_notes || undefined,
              internalNotes: row.internal_notes || undefined,
              createdAt: row.created_at || new Date().toISOString(),
              updatedAt: row.updated_at || new Date().toISOString(),
            });
          });
        }

        // Clean out legacy synthetic demo reservations from memory while keeping real Hostaway & direct website bookings
        for (const [id, res] of Array.from(this.reservations.entries())) {
          if (syntheticResIds.has(id)) {
            this.reservations.delete(id);
          }
        }

        this.cmiTransactions.clear();
        if (txRes.data && txRes.data.length > 0) {
          txRes.data.forEach((row: any) => {
            this.cmiTransactions.set(row.id, {
              id: row.id,
              reservationId: row.reservation_id,
              merchantReference: row.merchant_reference,
              cmiTransId: row.cmi_trans_id || undefined,
              cmiOid: row.cmi_oid || row.merchant_reference,
              amountMad: Number(row.amount_mad || 0),
              amountCents: Number(row.amount_cents || 0),
              currencyCode: row.currency_code || "504",
              authCode: row.auth_code || undefined,
              responseCode: row.response_code || undefined,
              hashVerified: Boolean(row.hash_verified),
              status: row.status || "initiated",
              refundedAmountMad: Number(row.refunded_amount_mad || 0),
              createdAt: row.created_at || new Date().toISOString(),
              updatedAt: row.updated_at || new Date().toISOString(),
            });
          });
        }

        this.holds.clear();
        this.ownerInquiries = [];
        if (inqRes.data && inqRes.data.length > 0) {
          this.ownerInquiries = inqRes.data.map((row: any) => ({
            id: row.id,
            name: row.name,
            email: row.email,
            phone: row.phone,
            city: row.city,
            propertyType: row.property_type,
            unitsCount: Number(row.units_count || 1),
            status: row.status || "new",
            source: row.source || "website",
            notes: row.notes || undefined,
            createdAt: row.created_at || new Date().toISOString(),
          }));
        }

        this.hydrated = true;
        this.notify();

        // Trigger initial live Hostaway sync on server startup
        if (typeof window === "undefined" && this.lastFullHostawaySyncMs === 0) {
          this.syncFromHostawayLive().catch((e) =>
            console.error("Background Hostaway live sync error:", e)
          );
        }
      } catch (err) {
        console.error("Supabase store hydration error:", err);
      } finally {
        this.hydratingPromise = null;
      }
    })();

    return this.hydratingPromise;
  }

  /**
   * Live two-way synchronization with Hostaway API (Account #151810)
   * Syncs all 20 listings' calendars & active OTA/direct reservations into memory + Supabase.
   */
  async syncFromHostawayLive(options?: {
    listingId?: string;
    startDate?: string;
    endDate?: string;
    force?: boolean;
  }): Promise<{
    syncedFromHostaway: number;
    reservationsSynced: number;
    listingsSynced: number;
    hostawayConnected: boolean;
  }> {
    await this.hydrateFromSupabase();

    if (typeof window !== "undefined") {
      return {
        syncedFromHostaway: 0,
        reservationsSynced: 0,
        listingsSynced: 0,
        hostawayConnected: false,
      };
    }

    const now = Date.now();
    const lid = options?.listingId;
    const force = Boolean(options?.force);

    // If a full sync is already in-flight and this is a full sync request, reuse it
    if (!lid && this.fullSyncPromise) {
      return this.fullSyncPromise;
    }

    // Rate-limit / deduplicate unless forced
    if (!force) {
      if (lid) {
        const lastLidSync = this.lastListingSyncMs.get(lid) || 0;
        if (now - lastLidSync < 20000 && this.lastFullHostawaySyncMs > 0) {
          return {
            syncedFromHostaway: 0,
            reservationsSynced: this.reservations.size,
            listingsSynced: 1,
            hostawayConnected: true,
          };
        }
      } else if (now - this.lastFullHostawaySyncMs < 45000) {
        return {
          syncedFromHostaway: 0,
          reservationsSynced: this.reservations.size,
          listingsSynced: this.properties.length,
          hostawayConnected: true,
        };
      }
    }

    const runSync = async () => {
      const token = await getHostawayAccessToken();
      if (!token) {
        return {
          syncedFromHostaway: 0,
          reservationsSynced: 0,
          listingsSynced: 0,
          hostawayConnected: false,
        };
      }

      this.syncStatus = "syncing";
      const supabase = getSupabaseAdmin();

      const today = new Date();
      const startDefault = new Date(today);
      startDefault.setDate(startDefault.getDate() - 7);
      const endDefault = new Date(today);
      endDefault.setDate(endDefault.getDate() + 90);

      const defaultStartStr = startDefault.toISOString().split("T")[0];
      const defaultEndStr = endDefault.toISOString().split("T")[0];

      // For full syncs, always cover at least the 90-day operational window
      const startDate = lid
        ? options?.startDate || defaultStartStr
        : options?.startDate && options.startDate < defaultStartStr
        ? options.startDate
        : defaultStartStr;
      const endDate = lid
        ? options?.endDate || defaultEndStr
        : options?.endDate && options.endDate > defaultEndStr
        ? options.endDate
        : defaultEndStr;

    let syncedFromHostaway = 0;
    let reservationsSynced = 0;

    try {
      // 0. Sync ALL listings from Hostaway (/v1/listings) — imports any NEW listings & updates existing ones
      const shouldFetchListings =
        force || !lid || !this.getPropertyById(lid) || now - this.lastListingsPriceSyncMs > 30000;
      const newlyAddedListingIds: string[] = [];

      if (shouldFetchListings) {
        const listingsRes = await fetchHostawayListings(200, 0);
        if (listingsRes && Array.isArray(listingsRes.result)) {
          this.lastListingsPriceSyncMs = Date.now();
          const propUpserts: Record<string, any>[] = [];
          const photoUpserts: Record<string, any>[] = [];

          for (const l of listingsRes.result) {
            if (!l || !l.id) continue;
            const listingIdStr = String(l.id);
            if (this.removedListingIds.has(listingIdStr)) continue;
            const existing = this.getPropertyById(listingIdStr);
            const { property: mappedProp, dbRow } = mapHostawayListingToProperty(l, existing);

            if (!existing) {
              // Brand-new listing added in Hostaway!
              this.properties.push(mappedProp);
              newlyAddedListingIds.push(listingIdStr);
              propUpserts.push(dbRow);

              if (Array.isArray(mappedProp.photos)) {
                for (const ph of mappedProp.photos) {
                  photoUpserts.push({
                    id: `${listingIdStr}_${ph.id}`,
                    property_id: listingIdStr,
                    url: ph.url,
                    caption: ph.caption || "",
                    sort_order: ph.sortOrder || 0,
                  });
                }
              }
              console.log(
                `[Hostaway Live Sync] Added NEW listing from Hostaway: #${listingIdStr} "${mappedProp.name}" (${mappedProp.city})`
              );
            } else {
              const diffs = diffPropertyChanges(existing, mappedProp);
              Object.assign(existing, mappedProp);
              if (diffs.length > 0 || force) {
                propUpserts.push(dbRow);
                if (diffs.some((d) => d.startsWith("Photos synced")) && Array.isArray(mappedProp.photos)) {
                  for (const ph of mappedProp.photos) {
                    photoUpserts.push({
                      id: `${listingIdStr}_${ph.id}`,
                      property_id: listingIdStr,
                      url: ph.url,
                      caption: ph.caption || "",
                      sort_order: ph.sortOrder || 0,
                    });
                  }
                }
              }
            }
          }

          if (propUpserts.length > 0) {
            await supabase.from("properties").upsert(propUpserts);
          }
          if (photoUpserts.length > 0) {
            for (let i = 0; i < photoUpserts.length; i += 200) {
              await supabase.from("property_photos").upsert(photoUpserts.slice(i, i + 200));
            }
          }

          SEED_PROPERTIES.splice(0, SEED_PROPERTIES.length, ...this.properties);

          // Mark listings that are no longer active/listed in Hostaway as Unlisted (isPublished = false)
          const liveIds = new Set(
            listingsRes.result.filter((l: any) => l && l.id).map((l: any) => String(l.id))
          );
          if (liveIds.size > 0 && listingsRes.result.length < 200) {
            const staleIds = this.properties
              .map((p) => String(p.id))
              .filter((pid) => !liveIds.has(pid));
            if (staleIds.length > 0) {
              this.properties.forEach((p) => {
                if (!liveIds.has(String(p.id))) {
                  p.isPublished = false;
                }
              });
              try {
                await supabase
                  .from("properties")
                  .update({ is_published: false, updated_at: new Date().toISOString() })
                  .in("id", staleIds);
              } catch (e) {
                console.error("Failed to mark unlisted Hostaway listings in Supabase:", e);
              }
              SEED_PROPERTIES.splice(0, SEED_PROPERTIES.length, ...this.properties);
            }
          }
        }
      }

      // 1. Pull live reservations from Hostaway API (if full sync or reservations cache > 60s old)
      const shouldFetchAllRes = !lid || now - this.lastReservationsSyncMs > 60000;
      const hostawayRes = shouldFetchAllRes ? await fetchHostawayReservations(200, 0) : null;
      if (hostawayRes) {
        this.lastReservationsSyncMs = Date.now();
      }
      const inactiveStatuses = new Set([
        "cancelled",
        "declined",
        "expired",
        "inquiry",
        "inquiryPreapproved",
        "inquiryDenied",
        "inquiryTimedout",
        "inquiryNotPossible",
      ]);

      const reservedNightsMap = new Map<
        string,
        {
          reservationId: string;
          channelName: CalendarDay["channelName"];
          guestName: string;
          status: CalendarDay["status"];
        }
      >();

      // Include active Hostaway & direct website bookings in reservedNightsMap
      for (const existingRes of Array.from(this.reservations.values())) {
        if (
          (existingRes.id.startsWith("HA-") ||
            (existingRes.id.startsWith("RES-") && existingRes.id.length > 10)) &&
          existingRes.bookingStatus !== "cancelled"
        ) {
          const s = new Date(existingRes.checkInDate);
          const e = new Date(existingRes.checkOutDate);
          for (let d = new Date(s); d < e; d.setDate(d.getDate() + 1)) {
            const ds = d.toISOString().split("T")[0];
            reservedNightsMap.set(`${existingRes.propertyId}:${ds}`, {
              reservationId: existingRes.id,
              channelName: existingRes.channelName,
              guestName: `${existingRes.guestFirstName} ${existingRes.guestLastName}`.trim(),
              status: "reserved",
            });
          }
        }
      }

      if (hostawayRes && Array.isArray(hostawayRes.result)) {
        const resUpserts: any[] = [];

        for (const r of hostawayRes.result) {
          const resId = `HA-${r.id}`;
          const statusStr = String(r.status || "");

          if (inactiveStatuses.has(statusStr)) {
            if (this.reservations.has(resId)) {
              this.reservations.delete(resId);
              await supabase.from("reservations").delete().eq("id", resId);
            }
            continue;
          }

          const propId = String(r.listingMapId || "");
          const prop = this.getPropertyById(propId);
          if (!prop) continue;

          const arrival = r.arrivalDate;
          const departure = r.departureDate;
          if (!arrival || !departure || arrival >= departure) continue;
          if (departure < "2025-01-01") continue;

          const code = r.confirmationCode || `LXH-HA-${r.id}`;
          const nights = Math.max(
            1,
            Math.round((new Date(departure).getTime() - new Date(arrival).getTime()) / 86400000)
          );
          const totalMad = Number(r.totalPrice || prop.basePriceMad * nights);
          const channelRaw = String(r.channelName || "airbnbOfficial").toLowerCase();
          const channelName: Reservation["channelName"] = channelRaw.includes("booking")
            ? "bookingcom"
            : channelRaw.includes("vrbo")
            ? "vrbo"
            : channelRaw.includes("airbnb")
            ? "airbnbOfficial"
            : "manual"; // Hostaway direct / manual / cash booking

          const guestFirst =
            r.guestFirstName || (r.guestName ? String(r.guestName).split(" ")[0] : "Guest");
          const guestLast =
            r.guestLastName ||
            (r.guestName ? String(r.guestName).split(" ").slice(1).join(" ") : "");
          const fullGuestName = `${guestFirst} ${guestLast}`.trim();

          const mappedRes: Reservation = {
            id: resId,
            confirmationCode: code,
            hostawayReservationId: String(r.id),
            propertyId: propId,
            propertyName: prop.name,
            guestFirstName: guestFirst,
            guestLastName: guestLast,
            guestEmail: r.guestEmail || "guest@hostaway.com",
            guestPhone: r.phone || "+212600000000",
            guestCountry: r.guestCountry || "MA",
            numberOfGuests: Number(r.numberOfGuests || 2),
            checkInDate: arrival,
            checkOutDate: departure,
            numberOfNights: nights,
            nightlyRateMad: Math.round(totalMad / nights),
            nightsTotalMad: totalMad,
            cleaningFeeMad: prop.cleaningFeeMad || 250,
            cityTaxMad: nights * 35,
            discountAmountMad: 0,
            totalPriceMad: totalMad,
            currency: "MAD",
            bookingStatus: "confirmed",
            paymentStatus: "paid",
            channelName,
            acceptedPolicyVersion: "2026-v1",
            createdAt: r.insertedOn || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };

          this.reservations.set(resId, mappedRes);
          reservationsSynced++;

          resUpserts.push({
            id: resId,
            confirmation_code: code,
            hostaway_reservation_id: String(r.id),
            property_id: propId,
            property_name: prop.name,
            guest_first_name: guestFirst,
            guest_last_name: guestLast,
            guest_email: mappedRes.guestEmail,
            guest_phone: mappedRes.guestPhone,
            guest_country: mappedRes.guestCountry,
            number_of_guests: mappedRes.numberOfGuests,
            check_in_date: arrival,
            check_out_date: departure,
            number_of_nights: nights,
            currency: "MAD",
            nightly_rate_mad: mappedRes.nightlyRateMad,
            nights_total_mad: totalMad,
            cleaning_fee_mad: mappedRes.cleaningFeeMad,
            city_tax_mad: mappedRes.cityTaxMad,
            discount_amount_mad: 0,
            total_price_mad: totalMad,
            booking_status: "confirmed",
            payment_status: "paid",
            channel_name: channelName,
          });

          const startD = new Date(arrival);
          const endD = new Date(departure);
          for (let d = new Date(startD); d < endD; d.setDate(d.getDate() + 1)) {
            const ds = d.toISOString().split("T")[0];
            reservedNightsMap.set(`${propId}:${ds}`, {
              reservationId: resId,
              channelName,
              guestName: fullGuestName,
              status: statusStr === "ownerStay" ? "blocked" : "reserved",
            });
          }
        }

        if (resUpserts.length > 0) {
          await supabase.from("reservations").upsert(resUpserts);
        }
      }

      // 2. Pull live listing calendars from Hostaway API (for requested listingId + any newly added listings, or ALL listings)
      const targetListings = lid
        ? Array.from(new Set([lid, ...newlyAddedListingIds]))
        : this.getAllPropertiesAdmin().map((p) => p.id);

      const allCalendarUpserts: any[] = [];
      const batchSize = 5;

      for (let i = 0; i < targetListings.length; i += batchSize) {
        const batch = targetListings.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (targetId) => {
            const calData = await fetchHostawayCalendar(targetId, startDate, endDate);
            if (!calData || !Array.isArray(calData.result)) return;

            this.lastListingSyncMs.set(targetId, Date.now());
            const prop = this.getPropertyById(targetId);

            for (const dayObj of calData.result) {
              const dateStr = dayObj.date;
              if (!dateStr) continue;
              const key = `${targetId}:${dateStr}`;
              const linkedRes = reservedNightsMap.get(key);

              const embeddedRes =
                Array.isArray(dayObj.reservations) && dayObj.reservations.length > 0
                  ? dayObj.reservations[0]
                  : null;

              const rawStatus = String(dayObj.status || "").toLowerCase();
              const rawAvail = Number(dayObj.isAvailable) === 1 || dayObj.isAvailable === true;

              let status: CalendarDay["status"] = "available";
              let isAvail = true;
              let reservationId: string | undefined = undefined;
              let channelName: CalendarDay["channelName"] = undefined;
              let guestName: string | undefined = undefined;

              if (linkedRes) {
                status = linkedRes.status;
                isAvail = false;
                reservationId = linkedRes.reservationId;
                channelName = linkedRes.channelName;
                guestName = linkedRes.guestName;
              } else if (embeddedRes && !inactiveStatuses.has(String(embeddedRes.status || ""))) {
                status = "reserved";
                isAvail = false;
                reservationId = `HA-${embeddedRes.id}`;
                const chRaw = String(embeddedRes.channelName || "airbnbOfficial").toLowerCase();
                channelName = chRaw.includes("booking")
                  ? "bookingcom"
                  : chRaw.includes("direct")
                  ? "direct"
                  : "airbnbOfficial";
                guestName =
                  embeddedRes.guestName ||
                  `${embeddedRes.guestFirstName || ""} ${embeddedRes.guestLastName || ""}`.trim() ||
                  "Guest";
              } else if (rawStatus === "reserved" || rawStatus === "booked" || rawStatus === "pending") {
                status = "reserved";
                isAvail = false;
                channelName = "airbnbOfficial";
                guestName = "Hostaway Guest";
              } else if (
                !rawAvail ||
                rawStatus.includes("block") ||
                rawStatus.includes("unavail") ||
                rawStatus === "mblocked"
              ) {
                status = "blocked";
                isAvail = false;
                channelName = "owner";
                guestName = dayObj.note || "Hostaway Blocked";
              }

              const priceMad = Number(dayObj.price || prop?.basePriceMad || 800);
              const minStay = Number(dayObj.minimumStay || prop?.minStayNights || 1);

              const entry: CalendarDay = {
                id: key,
                propertyId: targetId,
                date: dateStr,
                isAvailable: isAvail,
                status,
                priceMad,
                minimumStay: minStay,
                reservationId,
                channelName,
                guestName,
              };

              this.calendar.set(key, entry);
              allCalendarUpserts.push({
                id: key,
                property_id: targetId,
                date: dateStr,
                is_available: isAvail,
                status,
                price_mad: priceMad,
                currency: "MAD",
                minimum_stay: minStay,
                reservation_id: reservationId || null,
                channel_name: channelName || null,
                guest_name: guestName || null,
                source: "hostaway",
                updated_at: new Date().toISOString(),
              });
            }
          })
        );
      }

      if (allCalendarUpserts.length > 0) {
        syncedFromHostaway = allCalendarUpserts.length;
        for (let i = 0; i < allCalendarUpserts.length; i += 400) {
          const chunk = allCalendarUpserts.slice(i, i + 400);
          await supabase.from("calendar_days").upsert(chunk);
        }
      }

      if (!lid) {
        this.lastFullHostawaySyncMs = Date.now();
      }
      this.lastHostawaySync = new Date().toISOString();
      this.syncStatus = "idle";

      await supabase
        .from("hostaway_accounts")
        .update({
          last_sync_at: this.lastHostawaySync,
          sync_status: "idle",
        })
        .eq("id", "151810");

      this.notify();
      console.log(
        `[Hostaway Live Sync] Account #151810: synced ${syncedFromHostaway} calendar days & ${reservationsSynced} active reservations across ${targetListings.length} listing(s).`
      );

      return {
        syncedFromHostaway,
        reservationsSynced,
        listingsSynced: targetListings.length,
        hostawayConnected: true,
      };
    } catch (err) {
      console.error("Live Hostaway sync error:", err);
      this.syncStatus = "error";
      return {
        syncedFromHostaway,
        reservationsSynced,
        listingsSynced: 0,
        hostawayConnected: false,
      };
    }
    };

    if (!lid) {
      this.fullSyncPromise = runSync().finally(() => {
        this.fullSyncPromise = null;
      });
      return this.fullSyncPromise;
    }

    return runSync();
  }

  // --- PROPERTIES ---
  async syncListingsOnlyFromHostaway(force = false): Promise<{
    totalCount: number;
    listedCount: number;
    unlistedCount: number;
    newlyAddedCount: number;
    newlyAddedIds: string[];
    updatedCount: number;
    unlistedIds: string[];
    listingChanges: ListingSyncChange[];
  }> {
    // Snapshot prior properties before re-hydrating or fetching from Hostaway so we detect all changes
    const priorMap = new Map<string, Property>();
    this.properties.forEach((p) => priorMap.set(String(p.id), { ...p, photos: [...(p.photos || [])] }));

    await this.hydrateFromSupabase(force);
    if (typeof window !== "undefined") {
      const listedCount = this.properties.filter((p) => p.isPublished).length;
      return {
        totalCount: this.properties.length,
        listedCount,
        unlistedCount: this.properties.length - listedCount,
        newlyAddedCount: 0,
        newlyAddedIds: [],
        updatedCount: 0,
        unlistedIds: this.properties.filter((p) => !p.isPublished).map((p) => p.id),
        listingChanges: [],
      };
    }

    const now = Date.now();
    if (!force && now - this.lastListingsPriceSyncMs < 15000 && this.properties.length > 0) {
      const listedCount = this.properties.filter((p) => p.isPublished).length;
      return {
        totalCount: this.properties.length,
        listedCount,
        unlistedCount: this.properties.length - listedCount,
        newlyAddedCount: 0,
        newlyAddedIds: [],
        updatedCount: 0,
        unlistedIds: this.properties.filter((p) => !p.isPublished).map((p) => p.id),
        listingChanges: [],
      };
    }

    const listingsRes = await fetchHostawayListings(200, 0);
    const supabase = getSupabaseAdmin();
    const listingChanges: ListingSyncChange[] = [];
    const newlyAddedIds: string[] = [];
    const unlistedIds: string[] = [];
    let updatedCount = 0;

    if (!listingsRes || !Array.isArray(listingsRes.result)) {
      // Even when Hostaway API token is offline, compare against prior snapshot & report full listing details + listed/unlisted state
      for (const p of this.properties) {
        const prev = priorMap.get(String(p.id));
        const diffs = prev ? diffPropertyChanges(prev, p) : [];
        if (diffs.length > 0) updatedCount++;
        if (!p.isPublished) unlistedIds.push(p.id);
        listingChanges.push({
          id: p.id,
          name: p.name,
          city: p.city,
          status: !p.isPublished ? "unlisted" : diffs.length > 0 ? "updated" : "listed",
          isPublished: p.isPublished,
          changes:
            diffs.length > 0
              ? diffs
              : [
                  p.isPublished ? "Status: Listed (Published on site)" : "Status: Unlisted (Hidden from guest site)",
                  `${p.propertyType} • ${p.bedrooms} BR • ${p.bathrooms} Bath • ${p.beds} Beds • Max ${p.personCapacity} Guests`,
                  `Rate: ${p.basePriceMad} MAD/night • Cleaning: ${p.cleaningFeeMad} MAD • Min stay: ${p.minStayNights}n • ${p.photos?.length || 0} photos`,
                ],
        });
      }
      const listedCount = this.properties.filter((p) => p.isPublished).length;
      return {
        totalCount: this.properties.length,
        listedCount,
        unlistedCount: this.properties.length - listedCount,
        newlyAddedCount: 0,
        newlyAddedIds: [],
        updatedCount,
        unlistedIds,
        listingChanges,
      };
    }

    this.lastListingsPriceSyncMs = Date.now();
    const propUpserts: Record<string, any>[] = [];
    const photoUpserts: Record<string, any>[] = [];
    const liveIds = new Set<string>();

    for (const l of listingsRes.result) {
      if (!l || !l.id) continue;
      const listingIdStr = String(l.id);
      liveIds.add(listingIdStr);
      if (this.removedListingIds.has(listingIdStr) && !force) continue;
      if (force && this.removedListingIds.has(listingIdStr)) {
        // When force re-syncing from Hostaway, allow re-importing if active in Hostaway
        this.removedListingIds.delete(listingIdStr);
      }

      const existing = priorMap.get(listingIdStr) || this.getPropertyById(listingIdStr);
      const { property: mappedProp, dbRow } = mapHostawayListingToProperty(l, existing);

      if (!this.getPropertyById(listingIdStr)) {
        this.properties.push(mappedProp);
        newlyAddedIds.push(listingIdStr);
        propUpserts.push(dbRow);

        if (Array.isArray(mappedProp.photos)) {
          for (const ph of mappedProp.photos) {
            photoUpserts.push({
              id: `${listingIdStr}_${ph.id}`,
              property_id: listingIdStr,
              url: ph.url,
              caption: ph.caption || "",
              sort_order: ph.sortOrder || 0,
            });
          }
        }
        if (!mappedProp.isPublished) unlistedIds.push(listingIdStr);
        listingChanges.push({
          id: listingIdStr,
          name: mappedProp.name,
          city: mappedProp.city,
          status: "new",
          isPublished: mappedProp.isPublished,
          changes: [
            mappedProp.isPublished
              ? "New listing imported from Hostaway (Status: Listed)"
              : "New listing imported from Hostaway (Status: Unlisted)",
            `${mappedProp.propertyType} • ${mappedProp.bedrooms} BR • ${mappedProp.bathrooms} Bath • ${mappedProp.beds} Beds • Max ${mappedProp.personCapacity} Guests`,
            `Rate: ${mappedProp.basePriceMad} MAD/night • Cleaning: ${mappedProp.cleaningFeeMad} MAD • ${mappedProp.photos?.length || 0} photos`,
          ],
        });
      } else {
        const targetRef = this.properties.find((p) => String(p.id) === listingIdStr);
        const baseline = existing || targetRef!;
        const diffs = diffPropertyChanges(baseline, mappedProp);

        if (targetRef) {
          Object.assign(targetRef, mappedProp);
        }

        if (diffs.length > 0 || force) {
          propUpserts.push(dbRow);
          if (diffs.some((d) => d.startsWith("Photos synced")) && Array.isArray(mappedProp.photos)) {
            for (const ph of mappedProp.photos) {
              photoUpserts.push({
                id: `${listingIdStr}_${ph.id}`,
                property_id: listingIdStr,
                url: ph.url,
                caption: ph.caption || "",
                sort_order: ph.sortOrder || 0,
              });
            }
          }
        }

        if (diffs.length > 0) updatedCount++;
        if (!mappedProp.isPublished) unlistedIds.push(listingIdStr);

        listingChanges.push({
          id: listingIdStr,
          name: mappedProp.name,
          city: mappedProp.city,
          status: !mappedProp.isPublished
            ? "unlisted"
            : diffs.length > 0
            ? "updated"
            : "listed",
          isPublished: mappedProp.isPublished,
          changes:
            diffs.length > 0
              ? diffs
              : [
                  mappedProp.isPublished
                    ? "Status: Listed (Active on Hostaway)"
                    : "Status: Unlisted (Hidden on Hostaway)",
                  `${mappedProp.propertyType} • ${mappedProp.bedrooms} BR • ${mappedProp.bathrooms} Bath • ${mappedProp.beds} Beds • Max ${mappedProp.personCapacity} Guests`,
                  `Rate: ${mappedProp.basePriceMad} MAD/night • Cleaning: ${mappedProp.cleaningFeeMad} MAD • Min stay: ${mappedProp.minStayNights}n • ${mappedProp.photos?.length || 0} photos`,
                ],
        });
      }
    }

    // Any listing in our database that is no longer returned by Hostaway (/v1/listings) has been unlisted/removed in Hostaway
    if (liveIds.size > 0 && listingsRes.result.length < 200) {
      for (const p of this.properties) {
        const pid = String(p.id);
        if (!liveIds.has(pid)) {
          const wasPublished = p.isPublished;
          p.isPublished = false;
          unlistedIds.push(pid);
          if (wasPublished) updatedCount++;
          await supabase
            .from("properties")
            .update({ is_published: false, updated_at: new Date().toISOString() })
            .eq("id", pid);

          listingChanges.push({
            id: pid,
            name: p.name,
            city: p.city,
            status: "unlisted",
            isPublished: false,
            changes: [
              wasPublished
                ? "Status changed: Listed → Unlisted in Hostaway (automatically hidden from public site)"
                : "Status: Unlisted in Hostaway (hidden from public site)",
            ],
          });
        }
      }
    }

    if (propUpserts.length > 0) {
      await supabase.from("properties").upsert(propUpserts);
    }
    if (photoUpserts.length > 0) {
      for (let i = 0; i < photoUpserts.length; i += 200) {
        await supabase.from("property_photos").upsert(photoUpserts.slice(i, i + 200));
      }
    }

    SEED_PROPERTIES.splice(0, SEED_PROPERTIES.length, ...this.properties);
    this.notify();

    // Immediately sync calendars in background for any newly added Hostaway listings
    if (newlyAddedIds.length > 0) {
      Promise.all(
        newlyAddedIds.map((newId) => this.syncFromHostawayLive({ listingId: newId, force: true }))
      ).catch(() => {});
    }

    const listedCount = this.properties.filter((p) => p.isPublished).length;
    return {
      totalCount: this.properties.length,
      listedCount,
      unlistedCount: this.properties.length - listedCount,
      newlyAddedCount: newlyAddedIds.length,
      newlyAddedIds,
      updatedCount,
      unlistedIds,
      listingChanges,
    };
  }

  applySyncedProperties(props: Property[], allowEmpty = false) {
    if (!Array.isArray(props) || (props.length === 0 && !allowEmpty)) return;
    this.properties = [...props];
    updateCachedPropertiesLive(this.properties);
    this.notify();
  }

  healPropertyImages(p: Property): Property {
    if (String(p.id) === "606872") {
      const workingHero =
        "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-616839-NU94i-7pCj631MLbpMRHZSgK9o3IUP15rg8---nq4pHE-6ae890cd8a868";
      return {
        ...p,
        heroImageUrl: workingHero,
        photos: [
          {
            id: "341617192",
            url: workingHero,
            caption: "Living Room & Pool View",
            sortOrder: 0,
          },
          {
            id: "341617194",
            url: "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-616839-1qxFERfCME8agWi4QCPxe9z37oXZkdKq8W17m8dO97A-6ae890cd8e6c4",
            caption: "Master Bedroom & Balcony",
            sortOrder: 1,
          },
          {
            id: "341617195",
            url: "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-616839-3CVmM3XAvoXhWG6zLVUbqdMdCqqqtKZ59R6hFz6v4Xg-6ae890cd90f6b",
            caption: "Balcony Ocean Breeze",
            sortOrder: 2,
          },
        ],
      };
    }
    if (String(p.id) === "606873" && (p.heroImageUrl?.includes("151810-606873-") || !p.heroImageUrl)) {
      const sunsetHero =
        "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1600&q=80";
      return {
        ...p,
        heroImageUrl: sunsetHero,
        photos: [
          {
            id: "tiguert-1",
            url: sunsetHero,
            caption: "Ocean Sunset Views & Pool",
            sortOrder: 0,
          },
          {
            id: "tiguert-2",
            url: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1600&q=80",
            caption: "Luxury Ocean Terrace",
            sortOrder: 1,
          },
        ],
      };
    }
    return p;
  }

  getAllProperties(): Property[] {
    const source = this.properties.length > 0 ? this.properties : SEED_PROPERTIES;
    return source.filter((p) => p.isPublished).map((p) => this.healPropertyImages(p));
  }

  getAllPropertiesAdmin(): Property[] {
    const list = this.properties.length > 0 ? this.properties : SEED_PROPERTIES;
    return list.map((p) => this.healPropertyImages(p));
  }

  getPropertyById(id: string): Property | undefined {
    const source = this.properties.length > 0 ? this.properties : SEED_PROPERTIES;
    const found = source.find((p) => p.id === id || p.hostawayListingId === id);
    return found ? this.healPropertyImages(found) : undefined;
  }

  getPropertyBySlug(slug: string): Property | undefined {
    const source = this.properties.length > 0 ? this.properties : SEED_PROPERTIES;
    const found = source.find((p) => p.slug === slug || p.id === slug);
    return found ? this.healPropertyImages(found) : undefined;
  }

  updateProperty(id: string, updates: Partial<Property>): Property | null {
    const idx = this.properties.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    this.properties[idx] = { ...this.properties[idx], ...updates };
    const updated = this.properties[idx];
    SEED_PROPERTIES.splice(0, SEED_PROPERTIES.length, ...this.properties);

    try {
      const supabase = typeof window === "undefined" ? getSupabaseAdmin() : getSupabaseClient();
      supabase
        .from("properties")
        .update({
          name: updated.name,
          city: updated.city,
          address: updated.address,
          property_type: updated.propertyType,
          bedrooms: updated.bedrooms,
          bathrooms: updated.bathrooms,
          beds: updated.beds,
          person_capacity: updated.personCapacity,
          base_price_mad: updated.basePriceMad,
          cleaning_fee_mad: updated.cleaningFeeMad,
          min_stay_nights: updated.minStayNights,
          max_stay_nights: updated.maxStayNights,
          is_published: updated.isPublished,
          is_featured: updated.isFeatured,
          description: updated.description,
          house_rules: updated.houseRules,
          check_in_time_start: updated.checkInTimeStart,
          check_out_time: updated.checkOutTime,
          check_in_instructions: updated.checkInInstructions,
          wifi_ssid: updated.wifiSsid,
          wifi_password: updated.wifiPassword,
          access_code: updated.accessCode,
          airbnb_ical_url: updated.airbnbIcalUrl || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .then(() => {});
    } catch {}

    this.notify();
    return updated;
  }

  // --- CALENDAR & AVAILABILITY ---
  getCalendarDays(propertyId: string, startDate?: string, endDate?: string): CalendarDay[] {
    const days: CalendarDay[] = [];
    this.calendar.forEach((val) => {
      if (val.propertyId === propertyId) {
        if (startDate && val.date < startDate) return;
        if (endDate && val.date > endDate) return;
        days.push(val);
      }
    });
    return days.sort((a, b) => a.date.localeCompare(b.date));
  }

  getAllCalendarDays(startDate: string, endDate: string): CalendarDay[] {
    const days: CalendarDay[] = [];
    this.calendar.forEach((val) => {
      if (val.date >= startDate && val.date <= endDate) {
        days.push(val);
      }
    });
    return days;
  }

  checkAvailability(
    propertyId: string,
    checkIn: string,
    checkOut: string,
    sessionId?: string,
    excludeReservationId?: string
  ): {
    available: boolean;
    reason?: string;
    totalNights: number;
    rates: number[];
  } {
    const prop = this.getPropertyById(propertyId);
    if (!prop) return { available: false, reason: "Property not found", totalNights: 0, rates: [] };

    const start = new Date(checkIn);
    const end = new Date(checkOut);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return { available: false, reason: "Invalid check-in or check-out date format", totalNights: 0, rates: [] };
    }
    const diffTime = end.getTime() - start.getTime();
    const nights = Math.round(diffTime / (1000 * 3600 * 24));

    if (nights <= 0) {
      return { available: false, reason: "Check-out must be after check-in", totalNights: 0, rates: [] };
    }

    if (nights > (prop.maxStayNights || 365)) {
      return {
        available: false,
        reason: `Maximum stay is ${prop.maxStayNights || 365} nights`,
        totalNights: nights,
        rates: [],
      };
    }

    if (nights < prop.minStayNights) {
      return {
        available: false,
        reason: `Minimum stay is ${prop.minStayNights} night${prop.minStayNights > 1 ? "s" : ""}`,
        totalNights: nights,
        rates: [],
      };
    }

    const now = Date.now();
    for (const hold of Array.from(this.holds.values())) {
      if (hold.propertyId === propertyId && hold.status === "active" && hold.expiresAt > now) {
        if (sessionId && hold.sessionId === sessionId) continue;
        if (checkIn < hold.checkOutDate && checkOut > hold.checkInDate) {
          return {
            available: false,
            reason: "These dates are currently on hold for another checkout attempt. Please try again shortly.",
            totalNights: nights,
            rates: [],
          };
        }
      }
    }

    for (const res of Array.from(this.reservations.values())) {
      if (excludeReservationId && res.id === excludeReservationId) continue;
      if (res.propertyId === propertyId && res.bookingStatus !== "cancelled") {
        if (checkIn < res.checkOutDate && checkOut > res.checkInDate) {
          return {
            available: false,
            reason: `Dates overlap with an existing reservation (${res.checkInDate} to ${res.checkOutDate})`,
            totalNights: nights,
            rates: [],
          };
        }
      }
    }

    const checkInDay = this.calendar.get(`${propertyId}:${checkIn}`);
    const requiredMinStay = checkInDay?.minimumStay || prop.minStayNights;
    if (nights < requiredMinStay) {
      return {
        available: false,
        reason: `Minimum stay for check-in on ${checkIn} is ${requiredMinStay} night${requiredMinStay > 1 ? "s" : ""}`,
        totalNights: nights,
        rates: [],
      };
    }

    const rates: number[] = [];
    for (let i = 0; i < nights; i++) {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      const dateStr = d.toISOString().split("T")[0];
      const key = `${propertyId}:${dateStr}`;
      const day = this.calendar.get(key);

      if (day && (!day.isAvailable || day.status !== "available")) {
        if (excludeReservationId && day.reservationId === excludeReservationId) {
          rates.push(day.priceMad || prop.basePriceMad);
          continue;
        }
        return {
          available: false,
          reason: `Date ${dateStr} is unavailable`,
          totalNights: nights,
          rates: [],
        };
      }
      rates.push(day ? day.priceMad : prop.basePriceMad);
    }

    return { available: true, totalNights: nights, rates };
  }

  updateCalendarDays(
    propertyId: string,
    dates: string[],
    updates: {
      status?: CalendarDay["status"];
      isAvailable?: boolean;
      priceMad?: number;
      minimumStay?: number;
      channelName?: CalendarDay["channelName"];
      guestName?: string;
    }
  ) {
    const upserts: any[] = [];
    dates.forEach((dateStr) => {
      const key = `${propertyId}:${dateStr}`;
      const existing = this.calendar.get(key);
      const isAvailable =
        updates.isAvailable !== undefined
          ? updates.isAvailable
          : updates.status === "available";

      const newEntry: CalendarDay = existing
        ? { ...existing, ...updates, isAvailable }
        : {
            id: key,
            propertyId,
            date: dateStr,
            isAvailable,
            status: updates.status || "available",
            priceMad: updates.priceMad || 800,
            minimumStay: updates.minimumStay || 1,
            channelName: updates.channelName,
            guestName: updates.guestName,
          };

      this.calendar.set(key, newEntry);
      upserts.push({
        id: newEntry.id,
        property_id: newEntry.propertyId,
        date: newEntry.date,
        is_available: newEntry.isAvailable,
        status: newEntry.status,
        price_mad: newEntry.priceMad,
        minimum_stay: newEntry.minimumStay,
        channel_name: newEntry.channelName || null,
        guest_name: newEntry.guestName || null,
        updated_at: new Date().toISOString(),
      });
    });

    if (upserts.length > 0) {
      try {
        getSupabaseAdmin().from("calendar_days").upsert(upserts).then(() => {});
      } catch {}
    }
    this.notify();
  }

  // --- CHECKOUT HOLDS ---
  createHold(propertyId: string, sessionId: string, checkInDate: string, checkOutDate: string): CheckoutHold | null {
    const avail = this.checkAvailability(propertyId, checkInDate, checkOutDate);
    if (!avail.available) return null;

    const holdId = `HOLD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const hold: CheckoutHold = {
      id: holdId,
      propertyId,
      sessionId,
      checkInDate,
      checkOutDate,
      expiresAt: Date.now() + 15 * 60 * 1000,
      status: "active",
    };

    this.holds.set(holdId, hold);

    try {
      getSupabaseAdmin()
        .from("checkout_holds")
        .upsert({
          id: hold.id,
          property_id: hold.propertyId,
          session_id: hold.sessionId,
          check_in_date: hold.checkInDate,
          check_out_date: hold.checkOutDate,
          expires_at: new Date(hold.expiresAt).toISOString(),
          status: hold.status,
        })
        .then(() => {});
    } catch {}

    return hold;
  }

  releaseHold(holdId: string) {
    const hold = this.holds.get(holdId);
    if (hold) {
      hold.status = "released";
      this.holds.set(holdId, hold);
      try {
        getSupabaseAdmin().from("checkout_holds").update({ status: "released" }).eq("id", holdId).then(() => {});
      } catch {}
    }
  }

  // --- RESERVATIONS ---
  createReservation(params: Omit<Reservation, "id" | "confirmationCode" | "createdAt" | "updatedAt">): Reservation {
    const randomCode = Math.floor(1000 + Math.random() * 9000);
    const confirmationCode = `LXH-2026-${randomCode}`;
    const id = `RES-${Date.now()}`;
    const now = new Date().toISOString();

    const reservation: Reservation = {
      ...params,
      id,
      confirmationCode,
      createdAt: now,
      updatedAt: now,
    };

    this.reservations.set(id, reservation);

    try {
      getSupabaseAdmin()
        .from("reservations")
        .upsert({
          id: reservation.id,
          confirmation_code: reservation.confirmationCode,
          hostaway_reservation_id: reservation.hostawayReservationId || null,
          property_id: reservation.propertyId,
          property_name: reservation.propertyName,
          guest_first_name: reservation.guestFirstName,
          guest_last_name: reservation.guestLastName,
          guest_email: reservation.guestEmail,
          guest_phone: reservation.guestPhone,
          guest_country: reservation.guestCountry,
          number_of_guests: reservation.numberOfGuests,
          check_in_date: reservation.checkInDate,
          check_out_date: reservation.checkOutDate,
          number_of_nights: reservation.numberOfNights,
          currency: reservation.currency,
          nightly_rate_mad: reservation.nightlyRateMad,
          nights_total_mad: reservation.nightsTotalMad,
          cleaning_fee_mad: reservation.cleaningFeeMad,
          city_tax_mad: reservation.cityTaxMad,
          discount_amount_mad: reservation.discountAmountMad,
          total_price_mad: reservation.totalPriceMad,
          booking_status: reservation.bookingStatus,
          payment_status: reservation.paymentStatus,
          channel_name: reservation.channelName,
          accepted_policy_version: reservation.acceptedPolicyVersion,
          guest_notes: reservation.guestNotes || null,
          internal_notes: reservation.internalNotes || null,
        })
        .then(() => {});
    } catch {}

    const start = new Date(params.checkInDate);
    const end = new Date(params.checkOutDate);
    const nights = Math.round((end.getTime() - start.getTime()) / (1000 * 3600 * 24));
    const calUpserts: any[] = [];

    for (let i = 0; i < nights; i++) {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      const dateStr = d.toISOString().split("T")[0];
      const key = `${params.propertyId}:${dateStr}`;
      const existing = this.calendar.get(key);

      const entry: CalendarDay = {
        id: key,
        propertyId: params.propertyId,
        date: dateStr,
        isAvailable: false,
        status: "reserved",
        priceMad: existing ? existing.priceMad : params.nightlyRateMad,
        minimumStay: 1,
        reservationId: id,
        channelName: params.channelName,
        guestName: `${params.guestFirstName} ${params.guestLastName}`,
      };
      this.calendar.set(key, entry);
      calUpserts.push({
        id: entry.id,
        property_id: entry.propertyId,
        date: entry.date,
        is_available: false,
        status: "reserved",
        price_mad: entry.priceMad,
        minimum_stay: 1,
        reservation_id: id,
        channel_name: params.channelName,
        guest_name: entry.guestName,
      });
    }

    if (calUpserts.length > 0) {
      try {
        getSupabaseAdmin().from("calendar_days").upsert(calUpserts).then(() => {});
      } catch {}
    }

    this.notify();
    return reservation;
  }

  getReservation(idOrCode: string): Reservation | undefined {
    for (const r of Array.from(this.reservations.values())) {
      if (r.id === idOrCode || r.confirmationCode === idOrCode) {
        return r;
      }
    }
    return undefined;
  }

  getAllReservations(): Reservation[] {
    return Array.from(this.reservations.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  updateReservationStatus(
    id: string,
    updates: { bookingStatus?: Reservation["bookingStatus"]; paymentStatus?: Reservation["paymentStatus"] }
  ): Reservation | null {
    const res = this.reservations.get(id);
    if (!res) return null;

    if (updates.bookingStatus) res.bookingStatus = updates.bookingStatus;
    if (updates.paymentStatus) res.paymentStatus = updates.paymentStatus;
    res.updatedAt = new Date().toISOString();
    this.reservations.set(id, res);

    try {
      getSupabaseAdmin()
        .from("reservations")
        .update({
          booking_status: res.bookingStatus,
          payment_status: res.paymentStatus,
          updated_at: res.updatedAt,
        })
        .eq("id", id)
        .then(() => {});
    } catch {}

    this.notify();
    return res;
  }

  private getDatesBetween(checkIn: string, checkOut: string): string[] {
    const dates: string[] = [];
    const start = new Date(`${checkIn}T12:00:00Z`);
    const end = new Date(`${checkOut}T12:00:00Z`);
    for (let d = new Date(start); d < end; d.setUTCDate(d.getUTCDate() + 1)) {
      dates.push(d.toISOString().split("T")[0]);
    }
    return dates;
  }

  updateReservationDetails(
    id: string,
    updates: Partial<
      Pick<
        Reservation,
        | "checkInDate"
        | "checkOutDate"
        | "numberOfNights"
        | "numberOfGuests"
        | "nightlyRateMad"
        | "nightsTotalMad"
        | "cityTaxMad"
        | "totalPriceMad"
        | "guestPhone"
        | "guestNotes"
        | "internalNotes"
        | "bookingStatus"
        | "paymentStatus"
      >
    >
  ): { reservation: Reservation | null; oldDates: string[]; newDates: string[] } {
    const res = this.reservations.get(id);
    if (!res) return { reservation: null, oldDates: [], newDates: [] };

    const oldDates = this.getDatesBetween(res.checkInDate, res.checkOutDate);
    const datesChanged =
      (updates.checkInDate && updates.checkInDate !== res.checkInDate) ||
      (updates.checkOutDate && updates.checkOutDate !== res.checkOutDate);

    Object.assign(res, updates, { updatedAt: new Date().toISOString() });
    this.reservations.set(id, res);

    const newDates = this.getDatesBetween(res.checkInDate, res.checkOutDate);

    if (datesChanged) {
      // Release old calendar days that are no longer part of the new range
      const toRelease = oldDates.filter((d) => !newDates.includes(d));
      if (toRelease.length > 0) {
        this.updateCalendarDays(res.propertyId, toRelease, {
          status: "available",
          isAvailable: true,
          channelName: undefined,
          guestName: undefined,
        });
      }

      // Lock new calendar days
      const prop = this.getPropertyById(res.propertyId);
      const upserts: any[] = [];
      newDates.forEach((dateStr) => {
        const key = `${res.propertyId}:${dateStr}`;
        const existing = this.calendar.get(key);
        const entry: CalendarDay = {
          id: key,
          propertyId: res.propertyId,
          date: dateStr,
          isAvailable: false,
          status: "reserved",
          priceMad: existing ? existing.priceMad : res.nightlyRateMad || prop?.basePriceMad || 800,
          minimumStay: existing?.minimumStay || 1,
          reservationId: res.id,
          channelName: res.channelName,
          guestName: `${res.guestFirstName} ${res.guestLastName}`.trim(),
        };
        this.calendar.set(key, entry);
        upserts.push({
          id: entry.id,
          property_id: entry.propertyId,
          date: entry.date,
          is_available: false,
          status: "reserved",
          price_mad: entry.priceMad,
          minimum_stay: entry.minimumStay,
          reservation_id: res.id,
          channel_name: res.channelName,
          guest_name: entry.guestName,
          updated_at: res.updatedAt,
        });
      });

      if (upserts.length > 0) {
        try {
          getSupabaseAdmin().from("calendar_days").upsert(upserts).then(() => {});
        } catch {}
      }
    }

    try {
      getSupabaseAdmin()
        .from("reservations")
        .update({
          check_in_date: res.checkInDate,
          check_out_date: res.checkOutDate,
          number_of_nights: res.numberOfNights,
          number_of_guests: res.numberOfGuests,
          nightly_rate_mad: res.nightlyRateMad,
          nights_total_mad: res.nightsTotalMad,
          city_tax_mad: res.cityTaxMad,
          total_price_mad: res.totalPriceMad,
          guest_phone: res.guestPhone,
          guest_notes: res.guestNotes || null,
          internal_notes: res.internalNotes || null,
          booking_status: res.bookingStatus,
          payment_status: res.paymentStatus,
          updated_at: res.updatedAt,
        })
        .eq("id", id)
        .then(() => {});
    } catch {}

    this.notify();
    return { reservation: res, oldDates, newDates };
  }

  cancelReservation(id: string, reason?: string): { reservation: Reservation | null; releasedDates: string[] } {
    const res = this.reservations.get(id);
    if (!res) return { reservation: null, releasedDates: [] };

    const releasedDates = this.getDatesBetween(res.checkInDate, res.checkOutDate);
    res.bookingStatus = "cancelled";
    if (reason) {
      res.internalNotes = res.internalNotes ? `${res.internalNotes}\n${reason}` : reason;
    }
    res.updatedAt = new Date().toISOString();
    this.reservations.set(id, res);

    if (releasedDates.length > 0) {
      this.updateCalendarDays(res.propertyId, releasedDates, {
        status: "available",
        isAvailable: true,
        channelName: undefined,
        guestName: undefined,
      });
    }

    try {
      getSupabaseAdmin()
        .from("reservations")
        .update({
          booking_status: "cancelled",
          internal_notes: res.internalNotes || null,
          updated_at: res.updatedAt,
        })
        .eq("id", id)
        .then(() => {});
    } catch {}

    this.notify();
    return { reservation: res, releasedDates };
  }

  // --- CMI TRANSACTIONS ---
  createCmiTransaction(tx: Omit<CmiTransaction, "id" | "createdAt" | "updatedAt">): CmiTransaction {
    const id = `TX-${Date.now()}`;
    const now = new Date().toISOString();
    const transaction: CmiTransaction = {
      ...tx,
      id,
      createdAt: now,
      updatedAt: now,
    };
    this.cmiTransactions.set(id, transaction);

    try {
      getSupabaseAdmin()
        .from("cmi_transactions")
        .upsert({
          id: transaction.id,
          reservation_id: transaction.reservationId,
          merchant_reference: transaction.merchantReference,
          cmi_trans_id: transaction.cmiTransId || null,
          cmi_oid: transaction.cmiOid,
          amount_mad: transaction.amountMad,
          amount_cents: transaction.amountCents,
          currency_code: transaction.currencyCode,
          auth_code: transaction.authCode || null,
          response_code: transaction.responseCode || null,
          hash_verified: transaction.hashVerified,
          status: transaction.status,
          refunded_amount_mad: transaction.refundedAmountMad,
        })
        .then(() => {});
    } catch {}

    this.notify();
    return transaction;
  }

  getCmiTransactionByOid(oid: string): CmiTransaction | undefined {
    for (const tx of Array.from(this.cmiTransactions.values())) {
      if (tx.cmiOid === oid || tx.merchantReference === oid) {
        return tx;
      }
    }
    return undefined;
  }

  getAllCmiTransactions(): CmiTransaction[] {
    return Array.from(this.cmiTransactions.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  updateCmiTransaction(id: string, updates: Partial<CmiTransaction>): CmiTransaction | null {
    const tx = this.cmiTransactions.get(id);
    if (!tx) return null;
    const updated = { ...tx, ...updates, updatedAt: new Date().toISOString() };
    this.cmiTransactions.set(id, updated);

    try {
      getSupabaseAdmin()
        .from("cmi_transactions")
        .update({
          cmi_trans_id: updated.cmiTransId || null,
          auth_code: updated.authCode || null,
          response_code: updated.responseCode || null,
          hash_verified: updated.hashVerified,
          status: updated.status,
          refunded_amount_mad: updated.refundedAmountMad,
          updated_at: updated.updatedAt,
        })
        .eq("id", id)
        .then(() => {});
    } catch {}

    this.notify();
    return updated;
  }

  // --- OWNER INQUIRIES ---
  addOwnerInquiry(inquiry: Omit<OwnerInquiry, "id" | "createdAt">): OwnerInquiry {
    const newInquiry: OwnerInquiry = {
      ...inquiry,
      id: `LEAD-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    this.ownerInquiries.unshift(newInquiry);

    try {
      getSupabaseAdmin()
        .from("owner_inquiries")
        .upsert({
          id: newInquiry.id,
          name: newInquiry.name,
          email: newInquiry.email,
          phone: newInquiry.phone,
          city: newInquiry.city,
          property_type: newInquiry.propertyType,
          units_count: newInquiry.unitsCount,
          status: newInquiry.status,
          source: newInquiry.source,
          notes: newInquiry.notes || null,
        })
        .then(() => {});
    } catch {}

    this.notify();
    return newInquiry;
  }

  getOwnerInquiries(): OwnerInquiry[] {
    return this.ownerInquiries;
  }

  updateOwnerInquiryStatus(id: string, status: OwnerInquiry["status"]): boolean {
    const lead = this.ownerInquiries.find((l) => l.id === id);
    if (!lead) return false;
    lead.status = status;

    try {
      getSupabaseAdmin()
        .from("owner_inquiries")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", id)
        .then(() => {});
    } catch {}

    this.notify();
    return true;
  }
}

declare global {
  var __luxeHavenDataStoreV5: DataStore | undefined;
  var __luxeHavenSyncTimer: NodeJS.Timeout | undefined;
}

if (global.__luxeHavenDataStoreV5) {
  Object.setPrototypeOf(global.__luxeHavenDataStoreV5, DataStore.prototype);
}

export const db: DataStore =
  global.__luxeHavenDataStoreV5 || (global.__luxeHavenDataStoreV5 = new DataStore());

// Ensure continuous background sync with Hostaway API on the server
if (typeof window === "undefined" && !global.__luxeHavenSyncTimer) {
  global.__luxeHavenSyncTimer = setInterval(() => {
    db.syncFromHostawayLive({ force: true }).catch(() => {});
  }, 120000);
}

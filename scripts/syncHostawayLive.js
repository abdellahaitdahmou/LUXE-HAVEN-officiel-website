const fs = require("fs");
const path = require("path");
const https = require("https");
const { createClient } = require("@supabase/supabase-js");

try {
  const envFile = fs.readFileSync(path.join(__dirname, "..", ".env.local"), "utf8");
  envFile.split(/\r?\n/).forEach((line) => {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  });
} catch {}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || "";
const HOSTAWAY_CLIENT_ID = process.env.HOSTAWAY_CLIENT_ID || "";
const HOSTAWAY_CLIENT_SECRET = process.env.HOSTAWAY_CLIENT_SECRET || "";

const keepAliveAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 30000,
  maxSockets: 6,
  timeout: 12000,
});

function httpsRequestJson(urlStr, options = {}, retries = 2) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const req = https.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || 443,
        path: url.pathname + url.search,
        method: options.method || "GET",
        headers: {
          Connection: "keep-alive",
          Accept: "application/json",
          ...(options.headers || {}),
        },
        agent: keepAliveAgent,
        family: 4,
        timeout: options.timeoutMs || 12000,
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let data = null;
          try {
            data = JSON.parse(text);
          } catch {}
          const status = res.statusCode || 500;
          resolve({ ok: status >= 200 && status < 300, status, data, text });
        });
      }
    );

    req.on("timeout", () => req.destroy(new Error("Request timeout")));
    req.on("error", async (err) => {
      if (retries > 0) {
        await new Promise((r) => setTimeout(r, 350));
        try {
          resolve(await httpsRequestJson(urlStr, options, retries - 1));
        } catch (e) {
          reject(e);
        }
      } else {
        reject(err);
      }
    });

    if (options.body) req.write(options.body);
    req.end();
  });
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

async function getHostawayToken() {
  const bodyStr = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: HOSTAWAY_CLIENT_ID,
    client_secret: HOSTAWAY_CLIENT_SECRET,
    scope: "general",
  }).toString();

  const res = await httpsRequestJson("https://api.hostaway.com/v1/accessTokens", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": String(Buffer.byteLength(bodyStr)),
    },
    body: bodyStr,
  });

  if (!res.ok || !res.data) {
    throw new Error(`Hostaway token failed: ${res.status} ${res.text}`);
  }
  return res.data.access_token;
}

async function main() {
  console.log("1. Authenticating with live Hostaway API (Account #" + HOSTAWAY_CLIENT_ID + ")...");
  const token = await getHostawayToken();
  console.log("   ✓ Obtained Hostaway Bearer token.");

  const listingsRes = await httpsRequestJson("https://api.hostaway.com/v1/listings?limit=200", {
    headers: { Authorization: `Bearer ${token}` },
  });
  const listings = (listingsRes.data && listingsRes.data.result) || [];
  console.log(`2. Fetched ${listings.length} live listings from Hostaway.`);

  const { data: sbProps } = await supabase.from("properties").select("*");
  const existingPropMap = new Map();
  if (sbProps) {
    for (const p of sbProps) {
      existingPropMap.set(String(p.id), p);
    }
  }

  const listingMap = new Map();
  let newlyInsertedListings = 0;

  for (const l of listings) {
    const id = String(l.id);
    const existing = existingPropMap.get(id);
    const name = String(l.name || l.externalListingName || l.internalListingName || existing?.name || `Residence #${id}`).trim();
    const city = String(l.city || existing?.city || "Agadir").trim();
    const livePrice = Number(l.price || 0) > 0 ? Math.round(Number(l.price)) : Number(existing?.base_price_mad || 800);
    const liveCleaning = l.cleaningFee !== undefined && l.cleaningFee !== null ? Math.round(Number(l.cleaningFee)) : Number(existing?.cleaning_fee_mad ?? 250);
    const liveMinNights = Number(l.minNights || 0) > 0 ? Number(l.minNights) : Number(existing?.min_stay_nights || 1);

    listingMap.set(id, {
      id,
      name,
      sbName: existing?.name || name,
      basePrice: livePrice,
      cleaningFee: liveCleaning,
      minNights: liveMinNights,
    });

    if (!existing) {
      const baseSlug = name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
      const slug = baseSlug ? `${baseSlug}-${id}` : id;
      const nameLower = name.toLowerCase();
      const propertyType = nameLower.includes("villa")
        ? "Villa"
        : nameLower.includes("studio")
        ? "Studio"
        : nameLower.includes("penthouse")
        ? "Penthouse"
        : nameLower.includes("riad")
        ? "Riad"
        : "Apartment";

      const photos =
        Array.isArray(l.listingImages) && l.listingImages.length > 0
          ? [...l.listingImages]
              .filter((img) => img && img.url)
              .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0))
              .map((img, idx) => ({
                id: String(img.id || idx + 1),
                url: String(img.url),
                caption: String(img.caption || ""),
                sortOrder: Number(img.sortOrder ?? idx),
              }))
          : l.thumbnailUrl
          ? [{ id: "1", url: String(l.thumbnailUrl), caption: name, sortOrder: 0 }]
          : [];

      const heroImageUrl =
        (photos[0] && photos[0].url) ||
        l.thumbnailUrl ||
        "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80";

      await supabase.from("properties").upsert({
        id,
        hostaway_account_id: "151810",
        slug,
        name,
        city,
        neighborhood: city,
        address: String(l.publicAddress || l.address || l.street || `${city}, Morocco`),
        country: String(l.country || "Morocco"),
        lat: Number(l.lat || 30.4278),
        lng: Number(l.lng || -9.5981),
        property_type: propertyType,
        bedrooms: Number(l.bedroomsNumber ?? l.bedrooms ?? 1),
        bathrooms: Number(l.bathroomsNumber ?? l.bathrooms ?? 1),
        beds: Number(l.bedsNumber ?? l.beds ?? 1),
        person_capacity: Number(l.personCapacity ?? 2),
        base_price_mad: livePrice,
        cleaning_fee_mad: liveCleaning,
        city_tax_mad: 35,
        min_stay_nights: liveMinNights,
        max_stay_nights: Number(l.maxNights || 365),
        check_in_time_start: "15:00",
        check_in_time_end: "22:00",
        check_out_time: "11:00",
        description: String(l.description || `${name} in ${city}, Morocco.`),
        house_rules: String(l.houseRules || "No smoking indoors. No parties or events."),
        cancellation_policy: "Free cancellation up to 5 days before check-in.",
        check_in_instructions: String(l.specialInstruction || l.keyPickup || "Self check-in or concierge welcome."),
        wifi_ssid: String(l.wifiUsername || ""),
        wifi_password: String(l.wifiPassword || ""),
        access_code: String(l.doorSecurityCode || ""),
        is_published: true,
        is_featured: false,
        hero_image_url: heroImageUrl,
        photos_json: photos,
      });

      if (photos.length > 0) {
        await supabase.from("property_photos").upsert(
          photos.map((ph) => ({
            id: `${id}_${ph.id}`,
            property_id: id,
            url: ph.url,
            caption: ph.caption || "",
            sort_order: ph.sortOrder || 0,
          }))
        );
      }

      newlyInsertedListings++;
      console.log(`   + Imported NEW Hostaway listing #${id}: "${name}" (${city})`);
    } else {
      await supabase
        .from("properties")
        .update({
          base_price_mad: livePrice,
          cleaning_fee_mad: liveCleaning,
          min_stay_nights: liveMinNights,
        })
        .eq("id", id);
    }
  }

  if (newlyInsertedListings > 0) {
    console.log(`   ✓ Imported ${newlyInsertedListings} brand-new listing(s) from Hostaway!`);
  }

  console.log("3. Cleaning up synthetic demo reservations & calendar entries in Supabase...");
  await supabase.from("reservations").delete().in("id", ["RES-1000", "RES-1001", "RES-1002"]);
  await supabase
    .from("calendar_days")
    .delete()
    .in("guest_name", ["Thomas Müller", "Sarah Jenkins", "Owner Stay", "AC Deep Clean"]);

  console.log("4. Fetching live reservations from Hostaway API...");
  const resResponse = await httpsRequestJson(
    "https://api.hostaway.com/v1/reservations?limit=200&includeResources=1",
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  const rawReservations = (resResponse.data && resResponse.data.result) || [];
  console.log(`   Fetched ${rawReservations.length} total reservations from Hostaway.`);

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

  const validReservations = [];
  const reservedDatesByListing = new Map();

  for (const r of rawReservations) {
    const statusStr = String(r.status || "");
    if (inactiveStatuses.has(statusStr)) continue;

    const propId = String(r.listingMapId || "");
    if (!listingMap.has(propId)) continue;
    const propInfo = listingMap.get(propId);

    const arrival = r.arrivalDate;
    const departure = r.departureDate;
    if (!arrival || !departure || arrival >= departure) continue;
    if (departure < "2025-01-01") continue;

    const nights = Math.max(
      1,
      Math.round((new Date(departure).getTime() - new Date(arrival).getTime()) / 86400000)
    );
    const totalMad = Number(r.totalPrice || (propInfo.sbPrice || propInfo.basePrice) * nights);
    const channelRaw = String(r.channelName || "airbnbOfficial").toLowerCase();
    const channelName = channelRaw.includes("booking")
      ? "bookingcom"
      : channelRaw.includes("vrbo")
      ? "vrbo"
      : channelRaw.includes("airbnb")
      ? "airbnbOfficial"
      : "manual"; // Hostaway manual / cash / direct booking

    const guestFirst =
      r.guestFirstName || (r.guestName ? String(r.guestName).split(" ")[0] : "Hostaway");
    const guestLast =
      r.guestLastName ||
      (r.guestName ? String(r.guestName).split(" ").slice(1).join(" ") : "Guest");
    const fullGuestName = `${guestFirst} ${guestLast}`.trim();

    const resId = `HA-${r.id}`;
    const code = r.confirmationCode || `LXH-HA-${r.id}`;

    validReservations.push({
      id: resId,
      confirmation_code: code,
      hostaway_reservation_id: String(r.id),
      property_id: propId,
      property_name: propInfo.sbName || propInfo.name,
      guest_first_name: guestFirst,
      guest_last_name: guestLast,
      guest_email: r.guestEmail || "guest@hostaway.com",
      guest_phone: r.phone || "+212600000000",
      guest_country: r.guestCountry || "MA",
      number_of_guests: Number(r.numberOfGuests || 2),
      check_in_date: arrival,
      check_out_date: departure,
      number_of_nights: nights,
      currency: "MAD",
      nightly_rate_mad: Math.round(totalMad / nights),
      nights_total_mad: totalMad,
      cleaning_fee_mad: propInfo.cleaningFee || 250,
      city_tax_mad: nights * 35,
      discount_amount_mad: 0,
      total_price_mad: totalMad,
      booking_status: "confirmed",
      payment_status: "paid",
      channel_name: channelName,
      accepted_policy_version: "2026-v1",
    });

    const startD = new Date(arrival);
    const endD = new Date(departure);
    for (let d = new Date(startD); d < endD; d.setDate(d.getDate() + 1)) {
      const ds = d.toISOString().split("T")[0];
      reservedDatesByListing.set(`${propId}:${ds}`, {
        reservationId: resId,
        channelName,
        guestName: fullGuestName,
        status: statusStr === "ownerStay" ? "blocked" : "reserved",
      });
    }
  }

  console.log(`   Found ${validReservations.length} active/confirmed Hostaway reservations.`);
  if (validReservations.length > 0) {
    for (let i = 0; i < validReservations.length; i += 100) {
      const chunk = validReservations.slice(i, i + 100);
      await supabase.from("reservations").upsert(chunk);
    }
    console.log(`   ✓ Upserted ${validReservations.length} live Hostaway reservations into Supabase.`);
  }

  const today = new Date();
  const startD = new Date(today);
  startD.setDate(startD.getDate() - 7);
  const endD = new Date(today);
  endD.setDate(endD.getDate() + 90);
  const startDate = startD.toISOString().split("T")[0];
  const endDate = endD.toISOString().split("T")[0];

  const allListingIds = Array.from(listingMap.keys());
  console.log(
    `5. Fetching live Hostaway calendars (${startDate} to ${endDate}) for all ${allListingIds.length} listings...`
  );

  let totalCalendarRows = 0;
  let reservedDaysCount = 0;
  let blockedDaysCount = 0;
  let availableDaysCount = 0;
  const allUpserts = [];

  for (let i = 0; i < allListingIds.length; i += 5) {
    const batch = allListingIds.slice(i, i + 5);
    await Promise.all(
      batch.map(async (lid) => {
        const calRes = await httpsRequestJson(
          `https://api.hostaway.com/v1/listings/${lid}/calendar?startDate=${startDate}&endDate=${endDate}&includeResources=1`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!calRes.ok || !calRes.data) return;
        const days = calRes.data.result || [];
        const propInfo = listingMap.get(lid);

        for (const dayObj of days) {
          const dateStr = dayObj.date;
          if (!dateStr) continue;
          const key = `${lid}:${dateStr}`;
          const linkedRes = reservedDatesByListing.get(key);
          const embeddedRes =
            Array.isArray(dayObj.reservations) && dayObj.reservations.length > 0
              ? dayObj.reservations[0]
              : null;

          const rawStatus = String(dayObj.status || "").toLowerCase();
          const rawAvail = Number(dayObj.isAvailable) === 1 || dayObj.isAvailable === true;

          let status = "available";
          let isAvailable = true;
          let reservationId = null;
          let channelName = null;
          let guestName = null;

          if (linkedRes) {
            status = linkedRes.status;
            isAvailable = false;
            reservationId = linkedRes.reservationId;
            channelName = linkedRes.channelName;
            guestName = linkedRes.guestName;
          } else if (embeddedRes && !inactiveStatuses.has(String(embeddedRes.status || ""))) {
            status = "reserved";
            isAvailable = false;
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
            isAvailable = false;
            channelName = "airbnbOfficial";
            guestName = "Hostaway Guest";
          } else if (
            !rawAvail ||
            rawStatus.includes("block") ||
            rawStatus.includes("unavail") ||
            rawStatus === "mblocked"
          ) {
            status = "blocked";
            isAvailable = false;
            channelName = "owner";
            guestName = dayObj.note || "Hostaway Blocked";
          }

          if (status === "reserved") reservedDaysCount++;
          else if (status === "blocked") blockedDaysCount++;
          else availableDaysCount++;

          const priceMad =
            Number(dayObj.price) > 0
              ? Math.round(Number(dayObj.price))
              : Number(propInfo?.basePrice || 800);
          const minStay = Number(dayObj.minimumStay || propInfo?.minNights || 1);

          allUpserts.push({
            id: key,
            property_id: lid,
            date: dateStr,
            is_available: isAvailable,
            status,
            price_mad: priceMad,
            currency: "MAD",
            minimum_stay: minStay,
            reservation_id: reservationId,
            channel_name: channelName,
            guest_name: guestName,
            source: "hostaway",
            updated_at: new Date().toISOString(),
          });
          totalCalendarRows++;
        }
      })
    );
  }

  for (let i = 0; i < allUpserts.length; i += 400) {
    const chunk = allUpserts.slice(i, i + 400);
    await supabase.from("calendar_days").upsert(chunk);
  }

  await supabase.from("hostaway_accounts").upsert({
    id: HOSTAWAY_CLIENT_ID,
    account_name: "Luxe Haven Morocco",
    api_key_preview: "dbd3...b486",
    is_active: true,
    last_sync_at: new Date().toISOString(),
    sync_status: "idle",
  });

  console.log(`   ✓ Synced ${totalCalendarRows} live calendar days across ${allListingIds.length} listings!`);
  console.log(
    `   Breakdown: ${availableDaysCount} available, ${reservedDaysCount} reserved, ${blockedDaysCount} blocked.`
  );

  // Also notify the running Next.js dev server on localhost:3000 to refresh its in-memory store
  try {
    console.log("6. Refreshing running Next.js server calendar cache at http://localhost:3000/api/hostaway/calendar?sync=1...");
    const localRes = await fetch("http://localhost:3000/api/hostaway/calendar?sync=1");
    if (localRes.ok) {
      const localJson = await localRes.json();
      console.log(
        `   ✓ Next.js server live calendar synced (${localJson.calendarDays?.length || 0} days, ${
          localJson.reservations?.length || 0
        } reservations active).`
      );
    }
  } catch (e) {
    console.log("   (Note: localhost:3000 refresh skipped or completed in background)");
  }
}

main().catch((err) => {
  console.error("Sync failed:", err);
  process.exit(1);
});

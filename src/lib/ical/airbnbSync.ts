import { db, CalendarDay } from "@/lib/store/database";
import { getSupabaseAdmin } from "@/lib/supabase/client";

export interface IcsEvent {
  uid: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD (exclusive)
  summary: string;
}

function formatIcsDate(dateStr: string): string {
  return dateStr.replace(/-/g, "");
}

function parseIcsDateValue(raw: string): string | null {
  const clean = raw.trim().replace(/[^0-9]/g, "");
  if (clean.length < 8) return null;
  const y = clean.slice(0, 4);
  const m = clean.slice(4, 6);
  const d = clean.slice(6, 8);
  return `${y}-${m}-${d}`;
}

function escapeIcsText(text: string): string {
  return String(text || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Generates an RFC 5545 iCalendar (.ics) feed for a listing, exporting all
 * active website/direct reservations and manual blocks so Airbnb blocks those dates.
 * Excludes dates imported from Airbnb itself to avoid echo loops.
 */
export async function generatePropertyIcs(propertyId: string): Promise<string | null> {
  await db.hydrateFromSupabase();
  const prop = db.getPropertyById(propertyId);
  if (!prop) return null;

  const events: string[] = [];
  const dtstamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  // 1. Export only active direct Luxe Haven website reservations (exclude old Hostaway/OTA records)
  const reservations = db
    .getAllReservations()
    .filter(
      (r) =>
        r.propertyId === propertyId &&
        r.bookingStatus !== "cancelled" &&
        r.channelName === "direct" &&
        !r.id.startsWith("HA-") &&
        !r.hostawayReservationId
    );

  for (const res of reservations) {
    events.push(
      [
        "BEGIN:VEVENT",
        `UID:lxh-res-${res.id}@luxehaven.ma`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART;VALUE=DATE:${formatIcsDate(res.checkInDate)}`,
        `DTEND;VALUE=DATE:${formatIcsDate(res.checkOutDate)}`,
        `SUMMARY:${escapeIcsText(`Reserved (${res.confirmationCode}) - Luxe Haven`)}`,
        "STATUS:CONFIRMED",
        "END:VEVENT",
      ].join("\r\n")
    );
  }

  // 2. Also export only explicit Luxe Haven manual blocks (exclude Airbnb imports and old Hostaway blocks)
  const calDays = db
    .getCalendarDays(propertyId)
    .filter(
      (d) =>
        !d.isAvailable &&
        d.channelName !== "airbnbOfficial" &&
        d.channelName !== "owner" &&
        d.guestName !== "Hostaway Blocked" &&
        d.reservationId !== "AIRBNB-ICAL" &&
        !reservations.some((r) => d.date >= r.checkInDate && d.date < r.checkOutDate)
    );

  // Group contiguous blocked days into VEVENT spans
  let spanStart: string | null = null;
  let prevDate: string | null = null;

  const addOneDay = (dateStr: string) => {
    const dt = new Date(`${dateStr}T12:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + 1);
    return dt.toISOString().split("T")[0];
  };

  for (const day of calDays) {
    if (!spanStart) {
      spanStart = day.date;
      prevDate = day.date;
    } else if (prevDate && addOneDay(prevDate) === day.date) {
      prevDate = day.date;
    } else {
      const spanEnd = addOneDay(prevDate!);
      events.push(
        [
          "BEGIN:VEVENT",
          `UID:lxh-blk-${propertyId}-${spanStart}@luxehaven.ma`,
          `DTSTAMP:${dtstamp}`,
          `DTSTART;VALUE=DATE:${formatIcsDate(spanStart)}`,
          `DTEND;VALUE=DATE:${formatIcsDate(spanEnd)}`,
          `SUMMARY:${escapeIcsText("Blocked - Luxe Haven")}`,
          "END:VEVENT",
        ].join("\r\n")
      );
      spanStart = day.date;
      prevDate = day.date;
    }
  }

  if (spanStart && prevDate) {
    const spanEnd = addOneDay(prevDate);
    events.push(
      [
        "BEGIN:VEVENT",
        `UID:lxh-blk-${propertyId}-${spanStart}@luxehaven.ma`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART;VALUE=DATE:${formatIcsDate(spanStart)}`,
        `DTEND;VALUE=DATE:${formatIcsDate(spanEnd)}`,
        `SUMMARY:${escapeIcsText("Blocked - Luxe Haven")}`,
        "END:VEVENT",
      ].join("\r\n")
    );
  }

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Luxe Haven Morocco//Direct Booking Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(prop.name)}`,
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");
}

/**
 * Parses VEVENT blocks from an Airbnb iCalendar (.ics) string.
 */
export function parseIcsEvents(icsText: string): IcsEvent[] {
  // Unfold RFC 5545 wrapped lines
  const unfolded = icsText.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  const events: IcsEvent[] = [];
  let inEvent = false;
  let uid = "";
  let startDate = "";
  let endDate = "";
  let summary = "";

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      uid = "";
      startDate = "";
      endDate = "";
      summary = "";
      continue;
    }
    if (line === "END:VEVENT") {
      if (inEvent && startDate && endDate && endDate > startDate) {
        events.push({
          uid: uid || `${startDate}-${endDate}`,
          startDate,
          endDate,
          summary: summary || "Airbnb Reservation",
        });
      }
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const rawKey = line.slice(0, colonIdx).toUpperCase();
    const key = rawKey.split(";")[0];
    const value = line.slice(colonIdx + 1).trim();

    if (key === "UID") uid = value;
    else if (key === "DTSTART") startDate = parseIcsDateValue(value) || "";
    else if (key === "DTEND") endDate = parseIcsDateValue(value) || "";
    else if (key === "SUMMARY") summary = value;
  }

  return events;
}

/**
 * Fetches an Airbnb iCal feed for a listing, locks booked Airbnb nights on the
 * website calendar & Supabase, and releases any prior AIRBNB-ICAL nights that
 * are no longer present in the Airbnb feed.
 */
export async function syncPropertyFromAirbnbIcal(
  propertyId: string,
  icsUrl: string
): Promise<{ ok: boolean; blockedNights: number; releasedNights: number; eventsCount: number; error?: string }> {
  await db.hydrateFromSupabase();
  const prop = db.getPropertyById(propertyId);
  if (!prop) {
    return { ok: false, blockedNights: 0, releasedNights: 0, eventsCount: 0, error: "Listing not found" };
  }

  const cleanUrl = icsUrl.trim();
  if (!cleanUrl.startsWith("http://") && !cleanUrl.startsWith("https://")) {
    return { ok: false, blockedNights: 0, releasedNights: 0, eventsCount: 0, error: "Invalid Airbnb iCal URL" };
  }

  const res = await fetch(cleanUrl, {
    cache: "no-store",
    headers: { "User-Agent": "LuxeHaven-iCal-Sync/1.0" },
  });

  if (!res.ok) {
    return {
      ok: false,
      blockedNights: 0,
      releasedNights: 0,
      eventsCount: 0,
      error: `Airbnb returned HTTP ${res.status}`,
    };
  }

  const icsText = await res.text();
  if (!icsText.includes("BEGIN:VCALENDAR")) {
    return {
      ok: false,
      blockedNights: 0,
      releasedNights: 0,
      eventsCount: 0,
      error: "URL did not return a valid iCalendar (.ics) feed",
    };
  }

  const events = parseIcsEvents(icsText);
  const todayStr = new Date().toISOString().split("T")[0];

  const addOneDay = (dateStr: string) => {
    const dt = new Date(`${dateStr}T12:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + 1);
    return dt.toISOString().split("T")[0];
  };

  const expandDateRange = (startStr: string, endStr: string): string[] => {
    const dates: string[] = [];
    let cur = startStr;
    let guard = 0;
    while (cur < endStr && guard < 400) {
      dates.push(cur);
      cur = addOneDay(cur);
      guard++;
    }
    return dates;
  };

  const airbnbBookedDates = new Set<string>();
  for (const ev of events) {
    if (ev.endDate <= todayStr) continue;
    const nights = expandDateRange(ev.startDate, ev.endDate);
    nights.forEach((d) => {
      if (d >= todayStr) airbnbBookedDates.add(d);
    });
  }

  // Find previously imported Airbnb iCal days that are no longer booked on Airbnb
  const existingDays = db.getCalendarDays(propertyId);
  const toRelease: string[] = [];
  for (const day of existingDays) {
    if (
      (day.reservationId === "AIRBNB-ICAL" || day.guestName === "Airbnb (iCal)") &&
      !day.isAvailable &&
      day.date >= todayStr &&
      !airbnbBookedDates.has(day.date)
    ) {
      toRelease.push(day.date);
    }
  }

  if (toRelease.length > 0) {
    db.updateCalendarDays(propertyId, toRelease, {
      isAvailable: true,
      status: "available",
      channelName: undefined,
      guestName: undefined,
    });
  }

  // Upsert new Airbnb-booked nights (never overwriting active direct Luxe Haven bookings)
  const upserts: any[] = [];
  const nowIso = new Date().toISOString();

  for (const dateStr of airbnbBookedDates) {
    const key = `${propertyId}:${dateStr}`;
    const existing = existingDays.find((d) => d.date === dateStr);
    if (existing && !existing.isAvailable && existing.channelName === "direct") {
      continue;
    }

    const entry: CalendarDay = {
      id: key,
      propertyId,
      date: dateStr,
      isAvailable: false,
      status: "reserved",
      priceMad: existing?.priceMad || prop.basePriceMad || 800,
      minimumStay: existing?.minimumStay || prop.minStayNights || 1,
      reservationId: "AIRBNB-ICAL",
      channelName: "airbnbOfficial",
      guestName: "Airbnb (iCal)",
    };

    db.updateCalendarDays(propertyId, [dateStr], entry);
    upserts.push({
      id: entry.id,
      property_id: entry.propertyId,
      date: entry.date,
      is_available: false,
      status: "reserved",
      price_mad: entry.priceMad,
      minimum_stay: entry.minimumStay,
      reservation_id: "AIRBNB-ICAL",
      channel_name: "airbnbOfficial",
      guest_name: "Airbnb (iCal)",
      updated_at: nowIso,
    });
  }

  if (upserts.length > 0) {
    try {
      await getSupabaseAdmin().from("calendar_days").upsert(upserts);
    } catch (err) {
      console.error("[Airbnb iCal Sync][Supabase upsert error]", err);
    }
  }

  return {
    ok: true,
    blockedNights: airbnbBookedDates.size,
    releasedNights: toRelease.length,
    eventsCount: events.length,
  };
}

export async function syncAllAirbnbIcals() {
  await db.hydrateFromSupabase();
  // Always read latest airbnb_ical_url directly from Supabase so warm serverless instances stay fresh
  const { data: freshRows } = await getSupabaseAdmin()
    .from("properties")
    .select("id, name, airbnb_ical_url")
    .not("airbnb_ical_url", "is", null);

  const targets =
    freshRows && freshRows.length > 0
      ? freshRows
          .filter((r: any) => Boolean(String(r.airbnb_ical_url || "").trim()))
          .map((r: any) => ({
            id: String(r.id),
            name: String(r.name || r.id),
            airbnbIcalUrl: String(r.airbnb_ical_url).trim(),
          }))
      : db
          .getAllPropertiesAdmin()
          .filter((p) => Boolean(p.airbnbIcalUrl?.trim()))
          .map((p) => ({ id: p.id, name: p.name, airbnbIcalUrl: p.airbnbIcalUrl!.trim() }));

  const results = [];
  for (const prop of targets) {
    db.updateProperty(prop.id, { airbnbIcalUrl: prop.airbnbIcalUrl });
    const r = await syncPropertyFromAirbnbIcal(prop.id, prop.airbnbIcalUrl);
    results.push({ propertyId: prop.id, propertyName: prop.name, ...r });
  }

  return results;
}

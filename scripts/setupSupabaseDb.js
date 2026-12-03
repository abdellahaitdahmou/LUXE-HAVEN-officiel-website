const fs = require("fs");
const path = require("path");
const net = require("net");
const tls = require("tls");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || "";
const PG_HOST = process.env.POSTGRES_POOLER_HOST || "aws-0-eu-central-1.pooler.supabase.com";
const PG_PORT = 5432;
const PG_USER = process.env.POSTGRES_POOLER_USER || "";
const PG_PASS = process.env.POSTGRES_PASSWORD || "";
const PG_DB = "postgres";

function runPostgresSQL(sqlText, host = PG_HOST, port = PG_PORT, user = PG_USER) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, val) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(val);
    };

    const rawSocket = net.connect({ host, port, timeout: 15000 }, () => {
      const sslReq = Buffer.alloc(8);
      sslReq.writeInt32BE(8, 0);
      sslReq.writeInt32BE(80877103, 4);
      rawSocket.write(sslReq);
    });

    rawSocket.on("timeout", () => {
      rawSocket.destroy();
      done(new Error("Timeout"));
    });
    rawSocket.on("error", (err) => done(err));

    rawSocket.once("data", (chunk) => {
      if (chunk[0] !== 0x53) {
        rawSocket.destroy();
        return done(new Error("No SSL"));
      }
      const tlsSocket = tls.connect(
        {
          socket: rawSocket,
          servername: host,
          rejectUnauthorized: false,
        },
        () => {
          const params = `user\0${user}\0database\0${PG_DB}\0\0`;
          const pBuf = Buffer.from(params, "utf8");
          const startup = Buffer.alloc(4 + 4 + pBuf.length);
          startup.writeInt32BE(8 + pBuf.length, 0);
          startup.writeInt32BE(196608, 4);
          pBuf.copy(startup, 8);
          tlsSocket.write(startup);
        }
      );

      let buf = Buffer.alloc(0);
      let clientNonce = "";
      let clientFirstBare = "";
      let querySent = false;

      tlsSocket.on("error", (err) => done(err));
      tlsSocket.on("close", () => {
        if (!querySent) done(new Error("Closed before query"));
      });

      tlsSocket.on("data", (data) => {
        buf = Buffer.concat([buf, data]);
        while (buf.length >= 5) {
          const type = String.fromCharCode(buf[0]);
          const len = buf.readInt32BE(1);
          if (buf.length < 1 + len) break;
          const payload = buf.subarray(5, 1 + len);
          buf = buf.subarray(1 + len);

          if (type === "R") {
            const authType = payload.readInt32BE(0);
            if (authType === 10) {
              clientNonce = crypto.randomBytes(18).toString("base64");
              clientFirstBare = `n=postgres,r=${clientNonce}`;
              const clientFirstMsg = `n,,${clientFirstBare}`;
              const mech = Buffer.from("SCRAM-SHA-256\0", "utf8");
              const cfBuf = Buffer.from(clientFirstMsg, "utf8");
              const msg = Buffer.alloc(1 + 4 + mech.length + 4 + cfBuf.length);
              msg[0] = "p".charCodeAt(0);
              msg.writeInt32BE(4 + mech.length + 4 + cfBuf.length, 1);
              mech.copy(msg, 5);
              msg.writeInt32BE(cfBuf.length, 5 + mech.length);
              cfBuf.copy(msg, 9 + mech.length);
              tlsSocket.write(msg);
            } else if (authType === 11) {
              const serverFirst = payload.subarray(4).toString("utf8");
              const parts = {};
              serverFirst.split(",").forEach((p) => {
                const idx = p.indexOf("=");
                parts[p.slice(0, idx)] = p.slice(idx + 1);
              });
              const r = parts.r;
              const s = Buffer.from(parts.s, "base64");
              const i = parseInt(parts.i, 10);

              const saltedPassword = crypto.pbkdf2Sync(PG_PASS, s, i, 32, "sha256");
              const clientKey = crypto.createHmac("sha256", saltedPassword).update("Client Key").digest();
              const storedKey = crypto.createHash("sha256").update(clientKey).digest();
              const clientFinalWithoutProof = `c=biws,r=${r}`;
              const authMessage = `${clientFirstBare},${serverFirst},${clientFinalWithoutProof}`;
              const clientSignature = crypto.createHmac("sha256", storedKey).update(authMessage).digest();
              const clientProof = Buffer.alloc(32);
              for (let k = 0; k < 32; k++) {
                clientProof[k] = clientKey[k] ^ clientSignature[k];
              }
              const clientFinal = `${clientFinalWithoutProof},p=${clientProof.toString("base64")}`;
              const cfBuf = Buffer.from(clientFinal, "utf8");
              const msg = Buffer.alloc(1 + 4 + cfBuf.length);
              msg[0] = "p".charCodeAt(0);
              msg.writeInt32BE(4 + cfBuf.length, 1);
              cfBuf.copy(msg, 5);
              tlsSocket.write(msg);
            }
          } else if (type === "Z") {
            if (!querySent) {
              querySent = true;
              const qBuf = Buffer.from(sqlText + "\0", "utf8");
              const msg = Buffer.alloc(1 + 4 + qBuf.length);
              msg[0] = "Q".charCodeAt(0);
              msg.writeInt32BE(4 + qBuf.length, 1);
              qBuf.copy(msg, 5);
              tlsSocket.write(msg);
            } else {
              const term = Buffer.from([0x58, 0, 0, 0, 4]);
              tlsSocket.write(term);
              tlsSocket.end();
              done(null, "OK");
            }
          } else if (type === "E") {
            const errStr = payload.toString("utf8").replace(/\0/g, " ").trim();
            console.warn("PG Notice:", errStr);
            if (!querySent) {
              tlsSocket.destroy();
              return done(new Error(errStr));
            }
          }
        }
      });
    });
  });
}

async function main() {
  const extraSql = `
    ALTER TABLE properties ADD COLUMN IF NOT EXISTS photos_json JSONB DEFAULT '[]'::jsonb;
    ALTER TABLE calendar_days ADD COLUMN IF NOT EXISTS channel_name TEXT;
    ALTER TABLE calendar_days ADD COLUMN IF NOT EXISTS guest_name TEXT;
    ALTER TABLE reservations ADD COLUMN IF NOT EXISTS property_name TEXT;

    ALTER TABLE property_photos ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Public photos read" ON property_photos;
    CREATE POLICY "Public photos read" ON property_photos FOR SELECT USING (true);

    DROP POLICY IF EXISTS "Public properties read" ON properties;
    CREATE POLICY "Public properties read" ON properties FOR SELECT USING (true);

    DROP POLICY IF EXISTS "Public calendar read" ON calendar_days;
    CREATE POLICY "Public calendar read" ON calendar_days FOR SELECT USING (true);

    DROP POLICY IF EXISTS "Public reservations read" ON reservations;
    CREATE POLICY "Public reservations read" ON reservations FOR SELECT USING (true);

    DROP POLICY IF EXISTS "Public inquiries read" ON owner_inquiries;
    CREATE POLICY "Public inquiries read" ON owner_inquiries FOR SELECT USING (true);

    DROP POLICY IF EXISTS "Public cmi read" ON cmi_transactions;
    CREATE POLICY "Public cmi read" ON cmi_transactions FOR SELECT USING (true);

    NOTIFY pgrst, 'reload schema';
  `;

  console.log("1. Updating Supabase schema columns & RLS policies...");
  await runPostgresSQL(extraSql);
  await new Promise((r) => setTimeout(r, 2000));

  const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false },
  });

  // Read all properties from mockData.ts before we remove local data
  const mockDataFile = fs.readFileSync(
    path.join(__dirname, "..", "src", "lib", "hostaway", "mockData.ts"),
    "utf8"
  );
  const marker = "export const SEED_PROPERTIES: Property[] = ";
  const startIdx = mockDataFile.indexOf(marker);
  if (startIdx === -1) {
    console.log("SEED_PROPERTIES already removed from mockData.ts!");
    return;
  }

  const arrStart = startIdx + marker.length;
  const arrText = mockDataFile.slice(arrStart).trim().replace(/;\s*$/, "");
  const properties = JSON.parse(arrText);

  console.log(`2. Transferring all ${properties.length} properties (with full photos_json) to Supabase...`);
  const propRows = properties.map((p) => ({
    id: p.id,
    hostaway_account_id: "151810",
    slug: p.slug,
    name: p.name,
    city: p.city,
    neighborhood: p.neighborhood || p.city,
    address: p.address,
    country: p.country || "Morocco",
    lat: p.lat,
    lng: p.lng,
    property_type: p.propertyType,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    beds: p.beds,
    person_capacity: p.personCapacity,
    base_price_mad: p.basePriceMad,
    cleaning_fee_mad: p.cleaningFeeMad,
    city_tax_mad: p.cityTaxMad,
    min_stay_nights: p.minStayNights || 1,
    max_stay_nights: p.maxStayNights || 365,
    check_in_time_start: p.checkInTimeStart || "15:00",
    check_in_time_end: p.checkInTimeEnd || "22:00",
    check_out_time: p.checkOutTime || "11:00",
    description: p.description || "",
    house_rules: p.houseRules || "",
    cancellation_policy: p.cancellationPolicy || "",
    check_in_instructions: p.checkInInstructions || "",
    wifi_ssid: p.wifiSsid || "",
    wifi_password: p.wifiPassword || "",
    access_code: p.accessCode || "",
    is_published: p.isPublished !== false,
    is_featured: Boolean(p.isFeatured),
    hero_image_url: p.heroImageUrl,
    photos_json: p.photos || [],
  }));

  const { error: pErr } = await supabase.from("properties").upsert(propRows);
  if (pErr) throw new Error("Properties upsert failed: " + pErr.message);
  console.log(`   ✓ All ${propRows.length} properties & full photo arrays saved in Supabase 'properties'!`);

  // Transfer ALL property photos into property_photos table in chunks of 200
  const allPhotos = [];
  for (const p of properties) {
    if (Array.isArray(p.photos)) {
      for (const ph of p.photos) {
        allPhotos.push({
          id: `${p.id}_${ph.id}`,
          property_id: p.id,
          url: ph.url,
          caption: ph.caption || "",
          sort_order: ph.sortOrder || 0,
        });
      }
    }
  }
  console.log(`3. Transferring all ${allPhotos.length} individual photo rows into 'property_photos'...`);
  for (let i = 0; i < allPhotos.length; i += 200) {
    const chunk = allPhotos.slice(i, i + 200);
    const { error: phErr } = await supabase.from("property_photos").upsert(chunk);
    if (phErr) throw new Error("Photos upsert failed: " + phErr.message);
  }
  console.log(`   ✓ All ${allPhotos.length} photos transferred to Supabase 'property_photos'!`);

  // Transfer all 90-day calendar_days for all 20 properties (1,800 rows)
  console.log("4. Transferring 1,800 calendar availability rows into 'calendar_days'...");
  const today = new Date();
  const calendarRows = [];
  properties.forEach((prop, pIdx) => {
    for (let i = 0; i < 90; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + i);
      const dateStr = d.toISOString().split("T")[0];
      const key = `${prop.id}:${dateStr}`;

      let status = "available";
      let isAvail = true;
      let reservationId = null;
      let channelName = null;
      let guestName = null;

      if (pIdx % 2 === 0 && i >= 3 && i <= 6) {
        status = "reserved";
        isAvail = false;
        reservationId = `RES-${1000 + pIdx}`;
        channelName = "airbnbOfficial";
        guestName = "Thomas Müller";
      } else if (pIdx % 3 === 0 && i >= 12 && i <= 16) {
        status = "reserved";
        isAvail = false;
        reservationId = `RES-${2000 + pIdx}`;
        channelName = "bookingcom";
        guestName = "Sarah Jenkins";
      } else if (pIdx === 1 && i >= 8 && i <= 10) {
        status = "blocked";
        isAvail = false;
        channelName = "owner";
        guestName = "Owner Stay";
      } else if (pIdx === 2 && i >= 20 && i <= 21) {
        status = "maintenance";
        isAvail = false;
        guestName = "AC Deep Clean";
      }

      calendarRows.push({
        id: key,
        property_id: prop.id,
        date: dateStr,
        is_available: isAvail,
        status,
        price_mad: prop.basePriceMad,
        currency: "MAD",
        minimum_stay: prop.minStayNights || 1,
        reservation_id: reservationId,
        channel_name: channelName,
        guest_name: guestName,
        source: channelName || "hostaway",
      });
    }
  });

  for (let i = 0; i < calendarRows.length; i += 300) {
    const chunk = calendarRows.slice(i, i + 300);
    const { error: calErr } = await supabase.from("calendar_days").upsert(chunk);
    if (calErr) throw new Error("Calendar upsert failed: " + calErr.message);
  }
  console.log(`   ✓ All ${calendarRows.length} calendar days transferred to Supabase 'calendar_days'!`);

  // Transfer all reservations
  console.log("5. Transferring all reservations into 'reservations'...");
  const reservations = [
    {
      id: "RES-1000",
      confirmation_code: "LXH-2026-7841",
      hostaway_reservation_id: "71321384",
      property_id: properties[0].id,
      property_name: properties[0].name,
      guest_first_name: "Jules",
      guest_last_name: "Gillette",
      guest_email: "jules.gillette@example.com",
      guest_phone: "+33612345678",
      guest_country: "FR",
      number_of_guests: 2,
      check_in_date: "2026-11-09",
      check_out_date: "2026-11-13",
      number_of_nights: 4,
      currency: "MAD",
      nightly_rate_mad: 2066,
      nights_total_mad: 8264,
      cleaning_fee_mad: 250,
      city_tax_mad: 140,
      discount_amount_mad: 0,
      total_price_mad: 8654,
      booking_status: "confirmed",
      payment_status: "paid",
      channel_name: "airbnbOfficial",
    },
    {
      id: "RES-1001",
      confirmation_code: "LXH-2026-9022",
      property_id: properties[1].id,
      property_name: properties[1].name,
      guest_first_name: "Amine",
      guest_last_name: "El Mansouri",
      guest_email: "amine.mansouri@gmail.com",
      guest_phone: "+212661234567",
      guest_country: "MA",
      number_of_guests: 2,
      check_in_date: "2026-11-14",
      check_out_date: "2026-11-17",
      number_of_nights: 3,
      currency: "MAD",
      nightly_rate_mad: 574,
      nights_total_mad: 1722,
      cleaning_fee_mad: 250,
      city_tax_mad: 105,
      discount_amount_mad: 0,
      total_price_mad: 2077,
      booking_status: "confirmed",
      payment_status: "paid",
      channel_name: "direct",
    },
    {
      id: "RES-1002",
      confirmation_code: "LXH-2026-4419",
      property_id: properties[4].id,
      property_name: properties[4].name,
      guest_first_name: "Claire",
      guest_last_name: "Dubois",
      guest_email: "claire.dubois@wanadoo.fr",
      guest_phone: "+33698765432",
      guest_country: "FR",
      number_of_guests: 6,
      check_in_date: "2026-11-20",
      check_out_date: "2026-11-25",
      number_of_nights: 5,
      currency: "MAD",
      nightly_rate_mad: 1800,
      nights_total_mad: 9000,
      cleaning_fee_mad: 500,
      city_tax_mad: 175,
      discount_amount_mad: 450,
      total_price_mad: 9225,
      booking_status: "confirmed",
      payment_status: "paid",
      channel_name: "direct",
    },
  ];
  const { error: rErr } = await supabase.from("reservations").upsert(reservations);
  if (rErr) throw new Error("Reservations upsert failed: " + rErr.message);
  console.log(`   ✓ All ${reservations.length} reservations transferred to Supabase 'reservations'!`);

  // Transfer all owner inquiries
  const inquiries = [
    {
      id: "LEAD-1",
      name: "Karim Bennani",
      email: "karim.bennani@immobilier.ma",
      phone: "+212 661 458920",
      city: "Marrakech",
      property_type: "Villa",
      units_count: 2,
      status: "new",
      source: "website_partner_page",
      notes: "Owns 2 luxury villas in Palmeraie with private pools. Wants full-service management.",
    },
    {
      id: "LEAD-2",
      name: "Sophie Laurent",
      email: "sophie.laurent@paris-surf.fr",
      phone: "+33 6 11 22 33 44",
      city: "Tamraght",
      property_type: "Apartment",
      units_count: 1,
      status: "contacted",
      source: "instagram_campaign",
      notes: "Beachside ocean terrace apartment. Scheduled discovery call for next Tuesday.",
    },
  ];
  const { error: iErr } = await supabase.from("owner_inquiries").upsert(inquiries);
  if (iErr) throw new Error("Inquiries upsert failed: " + iErr.message);
  console.log("   ✓ All owner inquiries transferred to Supabase 'owner_inquiries'!");
}

main().catch(console.error);

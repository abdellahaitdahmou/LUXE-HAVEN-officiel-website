import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";
import { generateCmiPaymentParams } from "@/lib/cmi/client";

const sanitizeText = (val: unknown, maxLen = 200): string =>
  String(val ?? "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLen);

export async function POST(req: NextRequest) {
  try {
    await db.hydrateFromSupabase();
    const body = await req.json();
    const {
      propertyId,
      checkIn,
      checkOut,
      guests,
      firstName,
      lastName,
      email,
      phone,
      country,
      notes,
      sessionId,
    } = body;

    const cleanFirst = sanitizeText(firstName, 80);
    const cleanLast = sanitizeText(lastName, 80);
    const cleanEmail = sanitizeText(email, 120);
    const cleanPhone = sanitizeText(phone, 40);
    const cleanCountry = sanitizeText(country || "MA", 60);
    const cleanNotes = sanitizeText(notes, 500);

    if (!propertyId || !checkIn || !checkOut || !cleanFirst || !cleanLast || !cleanEmail || !cleanPhone) {
      return NextResponse.json(
        { error: "Missing required guest or booking fields" },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
    }

    const prop = db.getPropertyById(String(propertyId));
    if (!prop) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    const numGuests = Math.max(1, Number(guests) || 2);
    if (numGuests > prop.personCapacity) {
      return NextResponse.json(
        { error: `Guest count (${numGuests}) exceeds maximum capacity (${prop.personCapacity})` },
        { status: 400 }
      );
    }

    // Verify live Hostaway availability right before locking CMI checkout
    await db.syncFromHostawayLive({
      listingId: propertyId,
      startDate: checkIn,
      endDate: checkOut,
      force: true,
    });

    const avail = db.checkAvailability(propertyId, checkIn, checkOut, sessionId);
    if (!avail.available) {
      return NextResponse.json({ error: avail.reason || "Dates are unavailable" }, { status: 409 });
    }

    const nights = avail.totalNights;
    const nightlyTotal = avail.rates.reduce((sum, r) => sum + r, 0);
    const cleaningFee = prop.cleaningFeeMad || 250;
    const cityTax = nights * (prop.cityTaxMad || 35);
    const totalPrice = nightlyTotal + cleaningFee + cityTax;

    // Create provisional reservation
    const reservation = db.createReservation({
      propertyId,
      propertyName: prop.name,
      guestFirstName: cleanFirst,
      guestLastName: cleanLast,
      guestEmail: cleanEmail,
      guestPhone: cleanPhone,
      guestCountry: cleanCountry,
      numberOfGuests: numGuests,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      numberOfNights: nights,
      nightlyRateMad: Math.round(nightlyTotal / nights),
      nightsTotalMad: nightlyTotal,
      cleaningFeeMad: cleaningFee,
      cityTaxMad: cityTax,
      discountAmountMad: 0,
      totalPriceMad: totalPrice,
      currency: "MAD",
      bookingStatus: "pending",
      paymentStatus: "unpaid",
      channelName: "direct",
      acceptedPolicyVersion: "2026-v1",
      guestNotes: cleanNotes,
    });

    const orderId = `LXH-${reservation.confirmationCode}-${Date.now().toString().slice(-4)}`;

    // Generate signed CMI params
    const cmiParams = generateCmiPaymentParams({
      orderId,
      amountMad: totalPrice,
      guestEmail: cleanEmail,
      guestName: `${cleanFirst} ${cleanLast}`,
      guestPhone: cleanPhone,
      billToCity: prop.city,
      reservationId: reservation.id,
    });

    // Record CMI transaction attempt
    db.createCmiTransaction({
      reservationId: reservation.id,
      merchantReference: orderId,
      cmiOid: orderId,
      amountMad: totalPrice,
      amountCents: Math.round(totalPrice * 100),
      currencyCode: "504",
      hashVerified: false,
      status: "initiated",
      refundedAmountMad: 0,
    });

    return NextResponse.json({
      status: "success",
      orderId,
      reservationId: reservation.id,
      confirmationCode: reservation.confirmationCode,
      cmiParams,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

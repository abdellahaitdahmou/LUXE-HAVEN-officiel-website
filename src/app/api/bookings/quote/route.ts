import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";

export async function POST(req: NextRequest) {
  try {
    await db.hydrateFromSupabase();
    const { propertyId, checkIn, checkOut } = await req.json();

    if (!propertyId || !checkIn || !checkOut) {
      return NextResponse.json({ error: "Missing required booking dates or property ID" }, { status: 400 });
    }

    const prop = db.getPropertyById(propertyId);
    if (!prop) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    // Live check against Hostaway API calendar before issuing quote
    await db.syncFromHostawayLive({
      listingId: propertyId,
      startDate: checkIn,
      endDate: checkOut,
    });

    const avail = db.checkAvailability(propertyId, checkIn, checkOut);
    if (!avail.available) {
      return NextResponse.json({ error: avail.reason || "Dates are unavailable" }, { status: 409 });
    }

    const nights = avail.totalNights;
    const nightlyTotal = avail.rates.reduce((sum, r) => sum + r, 0);
    const cleaningFee = prop.cleaningFeeMad || 250;
    const cityTax = nights * (prop.cityTaxMad || 35);
    const totalPrice = nightlyTotal + cleaningFee + cityTax;

    return NextResponse.json({
      propertyId,
      propertyName: prop.name,
      checkIn,
      checkOut,
      nights,
      nightlyRates: avail.rates,
      nightlyTotalMad: nightlyTotal,
      cleaningFeeMad: cleaningFee,
      cityTaxMad: cityTax,
      totalPriceMad: totalPrice,
      currency: "MAD",
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

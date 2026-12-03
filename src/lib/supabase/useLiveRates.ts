"use client";

import { useEffect, useState, useCallback } from "react";
import type { Property } from "../hostaway/mockData";

/**
 * Shared live Hostaway nightly-rate store.
 * One network request feeds every PropertyCard / search result so that the
 * "From X MAD / night" price on listing cards always matches the price shown
 * in the booking panel of the property page (same Hostaway calendar source).
 */

interface RateDay {
  price: number;
  available: boolean;
}

type PropertyRates = Map<string, RateDay>;

const ratesByProperty = new Map<string, PropertyRates>();
const listeners = new Set<() => void>();
let loadedStart = "";
let loadedEnd = "";
let inFlight: Promise<void> | null = null;
let lastFetchMs = 0;

function notify() {
  listeners.forEach((fn) => fn());
}

function isoToday(): string {
  return new Date().toISOString().split("T")[0];
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

async function loadRates(startDate: string, endDate: string, force = false) {
  const covered = loadedStart && startDate >= loadedStart && endDate <= loadedEnd;
  if (!force && covered && Date.now() - lastFetchMs < 60000) return;
  if (inFlight) return inFlight;

  const reqStart = loadedStart && loadedStart < startDate ? loadedStart : startDate;
  const reqEnd = loadedEnd && loadedEnd > endDate ? loadedEnd : endDate;

  inFlight = (async () => {
    try {
      const res = await fetch(
        `/api/hostaway/calendar?sync=0&startDate=${reqStart}&endDate=${reqEnd}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (Array.isArray(data.calendarDays)) {
        ratesByProperty.clear();
        for (const d of data.calendarDays) {
          const pid = String(d.propertyId);
          let m = ratesByProperty.get(pid);
          if (!m) {
            m = new Map();
            ratesByProperty.set(pid, m);
          }
          m.set(String(d.date), {
            price: Number(d.priceMad) || 0,
            available: Boolean(d.isAvailable) && d.status === "available",
          });
        }
        loadedStart = reqStart;
        loadedEnd = reqEnd;
        lastFetchMs = Date.now();
        notify();
      }
    } catch {
      // ignore transient errors – cards keep showing last known / base price
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

/**
 * Same rule as BookingPanel's header price:
 *  - dates selected  → average nightly rate across the selected nights
 *  - no dates        → today's rate, else first upcoming available day, else base price
 */
export function getDisplayedNightlyRate(
  property: Pick<Property, "id" | "basePriceMad">,
  checkIn?: string,
  checkOut?: string
): number {
  const rates = ratesByProperty.get(property.id);
  const base = property.basePriceMad;
  if (!rates) return base;

  if (checkIn && checkOut && checkOut > checkIn) {
    let sum = 0;
    let nights = 0;
    for (let d = checkIn; d < checkOut && nights < 400; d = addDays(d, 1)) {
      const day = rates.get(d);
      sum += day && day.price > 0 ? day.price : base;
      nights++;
    }
    if (nights > 0) return Math.round(sum / nights);
  }

  const today = isoToday();
  const todayDay = rates.get(today);
  if (todayDay && todayDay.price > 0) return todayDay.price;

  const upcoming = Array.from(rates.entries())
    .filter(([date, day]) => date >= today && day.available && day.price > 0)
    .sort((a, b) => a[0].localeCompare(b[0]))[0];
  if (upcoming) return upcoming[1].price;

  return base;
}

/**
 * Subscribes a component to live Hostaway rates and returns a getter
 * (re-created whenever rates change so memoised consumers refresh).
 */
export function useLiveRates(checkIn?: string, checkOut?: string) {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const onChange = () => setVersion((v) => v + 1);
    listeners.add(onChange);

    const today = isoToday();
    const start = checkIn && checkIn < today ? checkIn : today;
    const defaultEnd = addDays(today, 90);
    const end = checkOut && checkOut > defaultEnd ? checkOut : defaultEnd;
    loadRates(addDays(start, -7), end);

    const interval = setInterval(() => loadRates(addDays(start, -7), end, true), 60000);
    return () => {
      listeners.delete(onChange);
      clearInterval(interval);
    };
  }, [checkIn, checkOut]);

  const getRate = useCallback(
    (property: Pick<Property, "id" | "basePriceMad">) =>
      getDisplayedNightlyRate(property, checkIn, checkOut),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, checkIn, checkOut]
  );

  return { getRate, version };
}

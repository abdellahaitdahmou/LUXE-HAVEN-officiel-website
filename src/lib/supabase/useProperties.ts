"use client";

import { useState, useEffect } from "react";
import {
  Property,
  SEED_PROPERTIES,
  fetchPropertiesFromSupabase,
  subscribeToProperties,
  updateCachedPropertiesLive,
} from "../hostaway/mockData";
import { db } from "../store/database";

let lastClientSyncMs = 0;

function syncListingsFromServer(force = false) {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (!force && now - lastClientSyncMs < 15000) return;
  lastClientSyncMs = now;

  fetch(`/api/hostaway/sync${force ? "?force=1" : ""}`, { cache: "no-store" })
    .then((r) => r.json())
    .then((data) => {
      if (Array.isArray(data.properties) && data.properties.length > 0) {
        updateCachedPropertiesLive(data.properties);
        db.applySyncedProperties(data.properties);
      }
    })
    .catch(() => {});
}

export function useSupabaseProperties(): { properties: Property[]; loading: boolean } {
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const unsub = subscribeToProperties((updated) => {
      setProperties(updated);
      setLoading(false);
    });

    if (SEED_PROPERTIES.length === 0) {
      fetchPropertiesFromSupabase().then((res) => {
        setProperties([...res]);
        setLoading(false);
      });
    } else {
      setProperties([...SEED_PROPERTIES]);
      setLoading(false);
    }

    syncListingsFromServer(true);

    const interval = setInterval(() => {
      syncListingsFromServer(true);
    }, 15000);

    const handleFocus = () => {
      syncListingsFromServer(true);
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      unsub();
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  return { properties, loading };
}

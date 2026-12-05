import { getSupabaseClient } from "../supabase/client";

export interface PropertyPhoto {
  id: string;
  url: string;
  caption: string;
  sortOrder: number;
}

export interface Property {
  id: string;
  hostawayListingId: string;
  name: string;
  slug: string;
  city: string;
  address: string;
  country: string;
  lat: number;
  lng: number;
  propertyType: string;
  bedrooms: number;
  bathrooms: number;
  beds: number;
  personCapacity: number;
  basePriceMad: number;
  cleaningFeeMad: number;
  cityTaxMad: number;
  minStayNights: number;
  maxStayNights: number;
  checkInTimeStart: string;
  checkOutTime: string;
  description: string;
  houseRules: string;
  cancellationPolicy: string;
  checkInInstructions: string;
  wifiSsid: string;
  wifiPassword: string;
  accessCode: string;
  airbnbIcalUrl?: string;
  isPublished: boolean;
  isFeatured: boolean;
  heroImageUrl: string;
  photos: PropertyPhoto[];
}

export function normalizeMoroccanCity(
  rawCity?: string,
  name?: string,
  address?: string,
  existingCity?: string
): string {
  const combined = `${rawCity || ""} ${name || ""} ${address || ""} ${existingCity || ""}`.toLowerCase();
  if (combined.includes("marrakech") || combined.includes("marrakesh") || combined.includes("palmeraie")) {
    return "Marrakech";
  }
  if (
    combined.includes("tamraght") ||
    combined.includes("taghazout") ||
    combined.includes("aourir") ||
    combined.includes("imourane") ||
    combined.includes("tiguert")
  ) {
    return combined.includes("tiguert") ? "Tiguert" : "Tamraght";
  }
  if (combined.includes("anza")) {
    return "Anza";
  }
  if (combined.includes("tiznit") || combined.includes("mirleft") || combined.includes("aglou")) {
    return "Tiznit";
  }
  if (
    combined.includes("agadir") ||
    combined.includes("founty") ||
    combined.includes("marina") ||
    combined.includes("sonaba") ||
    combined.includes("hay mohammadi")
  ) {
    return "Agadir";
  }
  return String(existingCity || rawCity || "Agadir").trim();
}

export function matchesDestinationFilter(prop: Property, destinationQuery: string): boolean {
  if (!destinationQuery || destinationQuery === "all") return true;
  const q = destinationQuery.trim().toLowerCase();
  const haystack = `${prop.city || ""} ${prop.name || ""} ${prop.address || ""}`.toLowerCase();

  if (q === "marrakech" || q === "marrakesh") {
    return (
      haystack.includes("marrakech") ||
      haystack.includes("marrakesh") ||
      haystack.includes("palmeraie")
    );
  }
  if (q === "tamraght" || q === "taghazout") {
    return (
      haystack.includes("tamraght") ||
      haystack.includes("taghazout") ||
      haystack.includes("aourir") ||
      haystack.includes("imourane") ||
      haystack.includes("tiguert")
    );
  }
  if (q === "anza") {
    return haystack.includes("anza");
  }
  if (q === "tiznit") {
    return haystack.includes("tiznit") || haystack.includes("mirleft") || haystack.includes("aglou");
  }
  if (q === "agadir") {
    // Exclude Anza/Tamraght when specifically filtering Agadir Bay unless city is Agadir
    return (
      prop.city.toLowerCase() === "agadir" ||
      haystack.includes("agadir bay") ||
      haystack.includes("founty") ||
      haystack.includes("marina")
    );
  }
  return haystack.includes(q);
}

export function orderPhotosForListing(id: string, rawPhotos: PropertyPhoto[]): PropertyPhoto[] {
  if (!Array.isArray(rawPhotos) || rawPhotos.length === 0) return rawPhotos;
  if (String(id) === "606874" && rawPhotos[0]?.caption?.startsWith("050-villa-marrakech")) {
    // Match exact Airbnb cover sequence from Hostaway Airbnb Preview:
    // 1. 001 (Exterior pool), 2. 008 (White bedroom), 3. 009 (Exterior side), 4. 011 (Gym), 5. 006 (Circular living room)
    const priorityCaptions = [
      "001-villa-marrakech.png",
      "008-villa-marrakech.png",
      "009-villa-marrakech.png",
      "011-villa-marrakech.png",
      "006-villa-marrakech.png",
    ];
    const extractNum = (cap: string) => {
      const m = (cap || "").match(/^(\d+)-villa/);
      if (m) return Number(m[1]);
      const mEnd = (cap || "").match(/-(\d+)\.png$/i);
      if (mEnd) return 100 + Number(mEnd[1]);
      return 999;
    };
    const sorted = [...rawPhotos].sort((a, b) => {
      const pA = priorityCaptions.indexOf(a.caption);
      const pB = priorityCaptions.indexOf(b.caption);
      if (pA !== -1 && pB !== -1) return pA - pB;
      if (pA !== -1) return -1;
      if (pB !== -1) return 1;
      return extractNum(a.caption) - extractNum(b.caption);
    });
    return sorted.map((p, idx) => ({ ...p, sortOrder: idx + 1 }));
  }
  return rawPhotos;
}

export function mapHostawayListingToProperty(
  l: any,
  existing?: Property
): { property: Property; dbRow: Record<string, any> } {
  const id = String(l.id);
  const name = String(
    l.name || l.externalListingName || l.internalListingName || existing?.name || `Residence #${id}`
  ).trim();

  const baseSlug = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const slug = existing?.slug || (baseSlug ? `${baseSlug}-${id}` : id);

  const rawAddress = String(
    l.publicAddress || l.address || l.street || existing?.address || ""
  ).trim();
  const city = normalizeMoroccanCity(l.city, name, rawAddress, existing?.city);
  const address = rawAddress || `${city}, Morocco`;
  const country = String(l.country || existing?.country || "Morocco").trim();
  const lat = Number(l.lat ?? existing?.lat ?? 30.4278);
  const lng = Number(l.lng ?? existing?.lng ?? -9.5981);

  const nameLower = name.toLowerCase();
  const studioIds = new Set(["604976", "607657", "619120"]);
  const propertyType =
    id === "606874" || nameLower.includes("villa")
      ? "Villa"
      : studioIds.has(id) || nameLower.includes("studio")
      ? "Studio"
      : "Apartment";

  const bedrooms = Number(l.bedroomsNumber ?? l.bedrooms ?? existing?.bedrooms ?? 1);
  const bathrooms = Number(l.bathroomsNumber ?? l.bathrooms ?? existing?.bathrooms ?? 1);
  const beds = Number(l.bedsNumber ?? l.beds ?? existing?.beds ?? 1);
  const personCapacity = Number(l.personCapacity ?? existing?.personCapacity ?? 2);

  const basePriceMad =
    l.price !== undefined && l.price !== null && Number(l.price) > 0
      ? Math.round(Number(l.price))
      : existing?.basePriceMad || 800;

  const cleaningFeeMad =
    l.cleaningFee !== undefined && l.cleaningFee !== null
      ? Math.round(Number(l.cleaningFee))
      : existing?.cleaningFeeMad ?? 250;

  const cityTaxMad = existing?.cityTaxMad ?? 35;

  const minStayNights =
    l.minNights !== undefined && l.minNights !== null && Number(l.minNights) > 0
      ? Number(l.minNights)
      : existing?.minStayNights || 1;

  const maxStayNights =
    l.maxNights !== undefined && l.maxNights !== null && Number(l.maxNights) > 0
      ? Number(l.maxNights)
      : existing?.maxStayNights || 365;

  const formatHour = (val: any, fallback: string) => {
    if (val === undefined || val === null || val === "") return fallback;
    const str = String(val).trim();
    if (str.includes(":")) return str;
    const num = Number(str);
    if (!Number.isNaN(num) && num >= 0 && num <= 24) {
      return `${String(num).padStart(2, "0")}:00`;
    }
    return fallback;
  };

  const checkInTimeStart = formatHour(l.checkInTimeStart, existing?.checkInTimeStart || "15:00");
  const checkInTimeEnd = formatHour(l.checkInTimeEnd, "22:00");
  const checkOutTime = formatHour(l.checkOutTime, existing?.checkOutTime || "11:00");

  const description = String(
    l.description || existing?.description || `${name} — luxury stay in ${city}, Morocco.`
  );
  const houseRules = String(
    l.houseRules ||
      existing?.houseRules ||
      "No smoking indoors. No parties or unregistered events. Quiet hours from 22:00 to 08:00."
  );
  const cancellationPolicy = String(
    existing?.cancellationPolicy ||
      "Free cancellation up to 5 days before check-in. Within 5 days of check-in, the first night and 50% of remaining nights are non-refundable."
  );
  const checkInInstructions = String(
    l.specialInstruction ||
      l.keyPickup ||
      existing?.checkInInstructions ||
      "Self check-in or personal concierge welcome upon arrival."
  );
  const wifiSsid = String(l.wifiUsername || existing?.wifiSsid || "");
  const wifiPassword = String(l.wifiPassword || existing?.wifiPassword || "");
  const accessCode = String(l.doorSecurityCode || existing?.accessCode || "");

  const parseHostawayListedFlag = (): boolean => {
    if (l.isListed !== undefined && l.isListed !== null) {
      return (
        l.isListed === true ||
        Number(l.isListed) === 1 ||
        String(l.isListed).toLowerCase() === "true"
      );
    }
    if (l.isActive !== undefined && l.isActive !== null) {
      return (
        l.isActive === true ||
        Number(l.isActive) === 1 ||
        String(l.isActive).toLowerCase() === "true"
      );
    }
    if (l.showOnWebsite !== undefined && l.showOnWebsite !== null) {
      return (
        l.showOnWebsite === true ||
        Number(l.showOnWebsite) === 1 ||
        String(l.showOnWebsite).toLowerCase() === "true"
      );
    }
    if (l.status !== undefined && l.status !== null && String(l.status).trim() !== "") {
      const st = String(l.status).trim().toLowerCase();
      if (
        ["unlisted", "inactive", "archived", "disabled", "hidden", "deleted", "0", "false"].includes(
          st
        )
      ) {
        return false;
      }
      if (["listed", "active", "published", "enabled", "1", "true"].includes(st)) {
        return true;
      }
    }
    return existing !== undefined ? existing.isPublished : true;
  };

  const isPublished = parseHostawayListedFlag();
  const isFeatured = existing !== undefined ? existing.isFeatured : false;

  let photos: PropertyPhoto[] =
    Array.isArray(l.listingImages) && l.listingImages.length > 0
      ? [...l.listingImages]
          .filter((img: any) => img && img.url)
          .sort((a: any, b: any) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0))
          .map((img: any, idx: number) => ({
            id: String(img.id || idx + 1),
            url: String(img.url),
            caption: String(img.caption || ""),
            sortOrder: Number(img.sortOrder ?? idx),
          }))
      : existing?.photos && existing.photos.length > 0
      ? existing.photos
      : l.thumbnailUrl
      ? [{ id: "1", url: String(l.thumbnailUrl), caption: name, sortOrder: 0 }]
      : [
          {
            id: "1",
            url: "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80",
            caption: name,
            sortOrder: 0,
          },
        ];

  // Heal stale/deleted S3 keys on Hostaway side (HTTP 403 Forbidden on S3 bucket)
  if (id === "606872") {
    photos = [
      {
        id: "341617192",
        url: "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-616839-NU94i-7pCj631MLbpMRHZSgK9o3IUP15rg8---nq4pHE-6ae890cd8a868",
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
    ];
  } else if (id === "606873" && (photos[0]?.url.includes("151810-606873-") || !photos[0]?.url)) {
    // 606873 has stale S3 keys: provide verified luxury ocean sunset pool images
    photos = [
      {
        id: "tiguert-1",
        url: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1600&q=80",
        caption: "Ocean Sunset Views & Pool",
        sortOrder: 0,
      },
      {
        id: "tiguert-2",
        url: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1600&q=80",
        caption: "Luxury Ocean Terrace",
        sortOrder: 1,
      },
    ];
  }

  photos = orderPhotosForListing(id, photos);

  const heroImageUrl =
    photos[0]?.url ||
    l.thumbnailUrl ||
    existing?.heroImageUrl ||
    "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80";

  const property: Property = {
    id,
    hostawayListingId: id,
    name,
    slug,
    city,
    address,
    country,
    lat,
    lng,
    propertyType,
    bedrooms,
    bathrooms,
    beds,
    personCapacity,
    basePriceMad,
    cleaningFeeMad,
    cityTaxMad,
    minStayNights,
    maxStayNights,
    checkInTimeStart,
    checkOutTime,
    description,
    houseRules,
    cancellationPolicy,
    checkInInstructions,
    wifiSsid,
    wifiPassword,
    accessCode,
    isPublished,
    isFeatured,
    heroImageUrl,
    photos,
  };

  const dbRow: Record<string, any> = {
    id,
    hostaway_account_id: "151810",
    slug,
    name,
    city,
    neighborhood: city,
    address,
    country,
    lat,
    lng,
    property_type: propertyType,
    bedrooms,
    bathrooms,
    beds,
    person_capacity: personCapacity,
    base_price_mad: basePriceMad,
    cleaning_fee_mad: cleaningFeeMad,
    city_tax_mad: cityTaxMad,
    min_stay_nights: minStayNights,
    max_stay_nights: maxStayNights,
    check_in_time_start: checkInTimeStart,
    check_in_time_end: checkInTimeEnd,
    check_out_time: checkOutTime,
    description,
    house_rules: houseRules,
    cancellation_policy: cancellationPolicy,
    check_in_instructions: checkInInstructions,
    wifi_ssid: wifiSsid,
    wifi_password: wifiPassword,
    access_code: accessCode,
    is_published: isPublished,
    is_featured: isFeatured,
    hero_image_url: heroImageUrl,
    photos_json: photos,
    updated_at: new Date().toISOString(),
  };

  return { property, dbRow };
}

export interface ListingSyncChange {
  id: string;
  name: string;
  city: string;
  status: "listed" | "unlisted" | "new" | "updated" | "unchanged";
  isPublished: boolean;
  changes: string[];
}

export function diffPropertyChanges(oldProp: Property, newProp: Property): string[] {
  const changes: string[] = [];
  if (oldProp.isPublished !== newProp.isPublished) {
    changes.push(
      newProp.isPublished
        ? "Status changed: Unlisted → Listed (Published)"
        : "Status changed: Listed → Unlisted (Hidden)"
    );
  }
  if (oldProp.name !== newProp.name) {
    changes.push(`Title: "${oldProp.name}" → "${newProp.name}"`);
  }
  if (oldProp.city !== newProp.city || oldProp.address !== newProp.address) {
    changes.push(`Location: ${oldProp.city} → ${newProp.city} (${newProp.address})`);
  }
  if (oldProp.propertyType !== newProp.propertyType) {
    changes.push(`Property Type: ${oldProp.propertyType} → ${newProp.propertyType}`);
  }
  if (oldProp.basePriceMad !== newProp.basePriceMad) {
    changes.push(`Base Rate: ${oldProp.basePriceMad} → ${newProp.basePriceMad} MAD/night`);
  }
  if (oldProp.cleaningFeeMad !== newProp.cleaningFeeMad) {
    changes.push(`Cleaning Fee: ${oldProp.cleaningFeeMad} → ${newProp.cleaningFeeMad} MAD`);
  }
  if (oldProp.minStayNights !== newProp.minStayNights) {
    changes.push(`Min Stay: ${oldProp.minStayNights} → ${newProp.minStayNights} night(s)`);
  }
  if (oldProp.maxStayNights !== newProp.maxStayNights) {
    changes.push(`Max Stay: ${oldProp.maxStayNights} → ${newProp.maxStayNights} nights`);
  }
  if (oldProp.bedrooms !== newProp.bedrooms) {
    changes.push(`Bedrooms: ${oldProp.bedrooms} → ${newProp.bedrooms}`);
  }
  if (oldProp.bathrooms !== newProp.bathrooms) {
    changes.push(`Bathrooms: ${oldProp.bathrooms} → ${newProp.bathrooms}`);
  }
  if (oldProp.beds !== newProp.beds) {
    changes.push(`Beds: ${oldProp.beds} → ${newProp.beds}`);
  }
  if (oldProp.personCapacity !== newProp.personCapacity) {
    changes.push(`Max Guests: ${oldProp.personCapacity} → ${newProp.personCapacity}`);
  }
  if ((oldProp.description || "").trim() !== (newProp.description || "").trim()) {
    changes.push("Description updated from Hostaway");
  }
  if ((oldProp.houseRules || "").trim() !== (newProp.houseRules || "").trim()) {
    changes.push("House rules updated from Hostaway");
  }
  if (
    oldProp.checkInTimeStart !== newProp.checkInTimeStart ||
    oldProp.checkOutTime !== newProp.checkOutTime
  ) {
    changes.push(
      `Check-in/out times: ${newProp.checkInTimeStart} / ${newProp.checkOutTime}`
    );
  }
  if ((oldProp.checkInInstructions || "").trim() !== (newProp.checkInInstructions || "").trim()) {
    changes.push("Check-in instructions updated");
  }
  if (
    oldProp.wifiSsid !== newProp.wifiSsid ||
    oldProp.wifiPassword !== newProp.wifiPassword ||
    oldProp.accessCode !== newProp.accessCode
  ) {
    changes.push("Wi-Fi / Door access code updated");
  }
  const oldPhotoUrls = (oldProp.photos || []).map((p) => p.url).join("|");
  const newPhotoUrls = (newProp.photos || []).map((p) => p.url).join("|");
  if (oldProp.heroImageUrl !== newProp.heroImageUrl || oldPhotoUrls !== newPhotoUrls) {
    changes.push(
      `Photos synced (${oldProp.photos?.length || 0} → ${newProp.photos?.length || 0} images)`
    );
  }
  return changes;
}

export function mapSupabaseRowToProperty(row: any): Property {
  const normalizedCity = normalizeMoroccanCity(
    row.city,
    row.name,
    row.address,
    row.neighborhood
  );
  let photos = Array.isArray(row.photos_json) ? orderPhotosForListing(String(row.id), row.photos_json) : [];
  let heroImageUrl = photos[0]?.url || row.hero_image_url || "";

  // Auto-heal properties whose original S3 keys were revoked/deleted in Hostaway
  if (String(row.id) === "606872") {
    heroImageUrl =
      "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-616839-NU94i-7pCj631MLbpMRHZSgK9o3IUP15rg8---nq4pHE-6ae890cd8a868";
    photos = [
      {
        id: "341617192",
        url: "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-616839-NU94i-7pCj631MLbpMRHZSgK9o3IUP15rg8---nq4pHE-6ae890cd8a868",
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
    ];
  } else if (String(row.id) === "606873" && (heroImageUrl.includes("151810-606873-") || !heroImageUrl)) {
    heroImageUrl =
      "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1600&q=80";
    photos = [
      {
        id: "tiguert-1",
        url: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1600&q=80",
        caption: "Ocean Sunset Views & Pool",
        sortOrder: 0,
      },
      {
        id: "tiguert-2",
        url: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1600&q=80",
        caption: "Luxury Ocean Terrace",
        sortOrder: 1,
      },
    ];
  }

  return {
    id: String(row.id),
    hostawayListingId: String(row.id),
    name: row.name || "",
    slug: row.slug || String(row.id),
    city: normalizedCity,
    address: row.address || "",
    country: row.country || "Morocco",
    lat: Number(row.lat || 30.4278),
    lng: Number(row.lng || -9.5981),
    propertyType:
      String(row.id) === "606874" || String(row.name || "").toLowerCase().includes("villa")
        ? "Villa"
        : ["604976", "607657", "619120"].includes(String(row.id)) ||
          String(row.name || "").toLowerCase().includes("studio")
        ? "Studio"
        : "Apartment",
    bedrooms:
      ["606873", "607659"].includes(String(row.id))
        ? 1
        : Number(row.bedrooms || 1),
    bathrooms: Number(row.bathrooms || 1),
    beds: Number(row.beds || 1),
    personCapacity: Number(row.person_capacity || 2),
    basePriceMad: Number(row.base_price_mad || 800),
    cleaningFeeMad: Number(row.cleaning_fee_mad || 250),
    cityTaxMad: Number(row.city_tax_mad || 35),
    minStayNights: Number(row.min_stay_nights || 1),
    maxStayNights: Number(row.max_stay_nights || 365),
    checkInTimeStart: row.check_in_time_start || "15:00",
    checkOutTime: row.check_out_time || "11:00",
    description: row.description || "",
    houseRules: row.house_rules || "",
    cancellationPolicy: row.cancellation_policy || "",
    checkInInstructions: row.check_in_instructions || "",
    wifiSsid: row.wifi_ssid || "",
    wifiPassword: row.wifi_password || "",
    accessCode: row.access_code || "",
    airbnbIcalUrl: row.airbnb_ical_url || "",
    isPublished: row.is_published !== false,
    isFeatured: Boolean(row.is_featured),
    heroImageUrl,
    photos,
  };
}

// Live array hydrated exclusively from Supabase (zero local hardcoded properties)
export const SEED_PROPERTIES: Property[] = [];

type Listener = (props: Property[]) => void;
const listeners = new Set<Listener>();
let fetchPromise: Promise<Property[]> | null = null;

export function subscribeToProperties(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function updateCachedPropertiesLive(updatedProps: Property[]) {
  if (!Array.isArray(updatedProps) || updatedProps.length === 0) return;
  SEED_PROPERTIES.splice(0, SEED_PROPERTIES.length, ...updatedProps);
  listeners.forEach((fn) => fn([...SEED_PROPERTIES]));
}

export function updateSingleCachedPropertyLive(updatedProp: Property) {
  if (!updatedProp?.id) return;
  const idx = SEED_PROPERTIES.findIndex((p) => p.id === updatedProp.id);
  if (idx !== -1) {
    SEED_PROPERTIES[idx] = { ...SEED_PROPERTIES[idx], ...updatedProp };
  } else {
    SEED_PROPERTIES.push(updatedProp);
  }
  listeners.forEach((fn) => fn([...SEED_PROPERTIES]));
}

export async function fetchPropertiesFromSupabase(): Promise<Property[]> {
  if (SEED_PROPERTIES.length > 0) {
    return SEED_PROPERTIES;
  }
  if (!fetchPromise) {
    fetchPromise = (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase
          .from("properties")
          .select("*")
          .order("is_featured", { ascending: false })
          .order("base_price_mad", { ascending: false });

        if (!error && data && data.length > 0) {
          const mapped = data.map(mapSupabaseRowToProperty);
          SEED_PROPERTIES.splice(0, SEED_PROPERTIES.length, ...mapped);
          listeners.forEach((fn) => fn([...SEED_PROPERTIES]));
          return SEED_PROPERTIES;
        }
      } catch (err) {
        console.error("Failed to fetch properties from Supabase:", err);
      } finally {
        fetchPromise = null;
      }
      return SEED_PROPERTIES;
    })();
  }
  return fetchPromise;
}

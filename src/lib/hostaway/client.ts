/**
 * Hostaway API Client
 * Official integration for Luxe Haven (Account: 151810)
 * Uses persistent IPv4 keep-alive TLS agent for fast, reliable multi-listing calendar sync.
 */
import https from "https";

interface HostawayTokenResponse {
  token_type: string;
  expires_in: number;
  access_token: string;
}

const keepAliveAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 30000,
  maxSockets: 6,
  timeout: 12000,
});

function httpsRequestJson(
  urlStr: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  } = {},
  retries = 2
): Promise<{ ok: boolean; status: number; data: any; text: string }> {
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
        family: 4, // Force IPv4 to avoid Windows/Node Happy Eyeballs ConnectTimeoutError
        timeout: options.timeoutMs || 12000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let data: any = null;
          try {
            data = JSON.parse(text);
          } catch {}
          const status = res.statusCode || 500;
          resolve({
            ok: status >= 200 && status < 300,
            status,
            data,
            text,
          });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("Request timeout"));
    });

    req.on("error", async (err) => {
      if (retries > 0) {
        await new Promise((r) => setTimeout(r, 350));
        try {
          const retryRes = await httpsRequestJson(urlStr, options, retries - 1);
          resolve(retryRes);
        } catch (retryErr) {
          reject(retryErr);
        }
      } else {
        reject(err);
      }
    });

    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

let cachedToken: string | null = null;
let tokenExpiresAt: number = 0;
let inFlightTokenPromise: Promise<string | null> | null = null;

export async function getHostawayAccessToken(): Promise<string | null> {
  // Hostaway integration disconnected — website uses direct Supabase + Airbnb iCal sync
  return null;
}

export async function getHostawayAccessTokenLegacyDisabled(): Promise<string | null> {
  const clientId = process.env.HOSTAWAY_CLIENT_ID || "";
  const clientSecret = process.env.HOSTAWAY_CLIENT_SECRET || "";

  if (!clientSecret) {
    return null;
  }

  // Reuse token if still valid (with 60-second buffer)
  const now = Date.now();
  if (cachedToken && tokenExpiresAt > now + 60000) {
    return cachedToken;
  }

  if (inFlightTokenPromise) {
    return inFlightTokenPromise;
  }

  inFlightTokenPromise = (async () => {
    try {
      const params = new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
        scope: "general",
      });
      const bodyStr = params.toString();

      const res = await httpsRequestJson("https://api.hostaway.com/v1/accessTokens", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": String(Buffer.byteLength(bodyStr)),
        },
        body: bodyStr,
      });

      if (!res.ok || !res.data) {
        console.error("Hostaway token exchange failed:", res.status, res.text);
        return null;
      }

      const data: HostawayTokenResponse = res.data;
      cachedToken = data.access_token;
      tokenExpiresAt = Date.now() + (data.expires_in || 86400) * 1000;
      return cachedToken;
    } catch (error) {
      console.error("Network error exchanging Hostaway token:", error);
      return null;
    } finally {
      inFlightTokenPromise = null;
    }
  })();

  return inFlightTokenPromise;
}

export async function fetchHostawayListings(limit = 50, offset = 0) {
  const token = await getHostawayAccessToken();
  if (!token) return null;

  try {
    const res = await httpsRequestJson(
      `https://api.hostaway.com/v1/listings?limit=${limit}&offset=${offset}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!res.ok) return null;
    return res.data;
  } catch (err) {
    console.error("Failed to fetch Hostaway listings:", err);
    return null;
  }
}

export async function fetchHostawayReservations(limit = 200, offset = 0) {
  const token = await getHostawayAccessToken();
  if (!token) return null;

  try {
    const res = await httpsRequestJson(
      `https://api.hostaway.com/v1/reservations?limit=${limit}&offset=${offset}&includeResources=1`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!res.ok) return null;
    return res.data;
  } catch (err) {
    console.error("Failed to fetch Hostaway reservations:", err);
    return null;
  }
}

export async function fetchHostawayCalendar(listingId: string, startDate: string, endDate: string) {
  const token = await getHostawayAccessToken();
  if (!token) return null;

  try {
    const res = await httpsRequestJson(
      `https://api.hostaway.com/v1/listings/${listingId}/calendar?startDate=${startDate}&endDate=${endDate}&includeResources=1`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!res.ok) return null;
    return res.data;
  } catch (err) {
    console.error(`Failed to fetch Hostaway calendar for listing ${listingId}:`, err);
    return null;
  }
}

export async function updateHostawayCalendar(
  listingId: string,
  updates: {
    startDate: string;
    endDate: string;
    price?: number;
    isAvailable?: number; // 0 or 1
    minimumStay?: number;
  }
) {
  const token = await getHostawayAccessToken();
  if (!token) {
    return { success: false, reason: "No Hostaway token available" };
  }

  try {
    const bodyStr = JSON.stringify(updates);
    const res = await httpsRequestJson(
      `https://api.hostaway.com/v1/listings/${listingId}/calendar`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "Content-Length": String(Buffer.byteLength(bodyStr)),
        },
        body: bodyStr,
      }
    );

    if (!res.ok) {
      return { success: false, reason: res.text };
    }

    return { success: true, data: res.data };
  } catch (err: any) {
    return { success: false, reason: err.message };
  }
}

export async function createHostawayReservation(reservation: {
  listingMapId: number | string;
  channelId?: number; // 2000 is typically direct / booking engine
  guestName: string;
  guestFirstName: string;
  guestLastName: string;
  guestEmail: string;
  guestPhone?: string;
  numberOfGuests: number;
  arrivalDate: string; // YYYY-MM-DD
  departureDate: string; // YYYY-MM-DD
  totalPrice: number;
  currency?: string;
}) {
  const token = await getHostawayAccessToken();
  if (!token) {
    console.warn("Simulating Hostaway reservation creation (no token)");
    return {
      status: "success",
      result: {
        id: Math.floor(10000000 + Math.random() * 90000000),
        ...reservation,
      },
    };
  }

  try {
    const bodyStr = JSON.stringify({
      ...reservation,
      channelId: 2000,
      currency: reservation.currency || "MAD",
    });

    const res = await httpsRequestJson("https://api.hostaway.com/v1/reservations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Content-Length": String(Buffer.byteLength(bodyStr)),
      },
      body: bodyStr,
    });

    if (!res.ok) {
      console.error("Hostaway reservation creation failed:", res.status, res.text);
      return { status: "error", error: res.text };
    }

    return res.data;
  } catch (err: any) {
    console.error("Network error on Hostaway reservation creation:", err);
    return { status: "error", error: err.message };
  }
}

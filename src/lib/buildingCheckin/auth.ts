export const GUARD_CHALLENGE_COOKIE = "lh_guard_challenge";
export const GUARD_SESSION_COOKIE = "lh_guard_session";

const GUARD_CHALLENGE_TTL_SEC = 15 * 60; // 15 minutes to complete verification
const GUARD_SESSION_TTL_SEC = 30 * 60;   // 30 minutes building-scoped shift session

const encoder = new TextEncoder();

function getGuardSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    "luxe-haven-dev-guard-session-secret-32b"
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function importHmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(getGuardSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export interface GuardChallengeClaims {
  kind: "challenge";
  buildingId: string;
  linkId: string;
  exp: number;
}

export interface GuardSessionClaims {
  kind: "session";
  buildingId: string;
  linkId: string;
  verifiedBy: string;
  exp: number;
}

export async function signGuardClaims(
  claims:
    | Omit<GuardChallengeClaims, "exp">
    | Omit<GuardSessionClaims, "exp">
): Promise<string> {
  const ttl = claims.kind === "challenge" ? GUARD_CHALLENGE_TTL_SEC : GUARD_SESSION_TTL_SEC;
  const payload = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + ttl,
  };
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey();
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyGuardClaims<T extends GuardChallengeClaims | GuardSessionClaims>(
  token: string | undefined | null,
  expectedKind: T["kind"]
): Promise<T | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  try {
    const key = await importHmacKey();
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(sigB64) as unknown as BufferSource,
      encoder.encode(payloadB64)
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    if (payload?.kind !== expectedKind) return null;
    if (typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload as T;
  } catch {
    return null;
  }
}

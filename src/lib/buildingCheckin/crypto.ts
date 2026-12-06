import crypto from "crypto";

function getEncryptionKey(): Buffer {
  const secret =
    process.env.BUILDING_CHECKIN_ENC_KEY ||
    process.env.ADMIN_SESSION_SECRET ||
    "luxe-haven-dev-only-fallback-key-32b";
  return crypto.createHash("sha256").update(secret).digest();
}

/** Generates at least 32 cryptographically random bytes encoded as URL-safe base64url. */
export function generateGuardToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/** Stores only SHA-256 hex hash of the guard token. */
export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(String(rawToken || "")).digest("hex");
}

export function hashPasscode(passcode: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(passcode.trim(), salt, 32, (err, key) => {
      if (err) return reject(err);
      resolve(`scrypt$${salt.toString("hex")}$${key.toString("hex")}`);
    });
  });
}

export function verifyPasscode(passcode: string, stored: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const parts = stored.split("$");
      if (parts.length !== 3 || parts[0] !== "scrypt") return resolve(false);
      const salt = Buffer.from(parts[1], "hex");
      const expected = Buffer.from(parts[2], "hex");
      crypto.scrypt(passcode.trim(), salt, expected.length, (err, derived) => {
        if (err) return resolve(false);
        resolve(crypto.timingSafeEqual(derived, expected));
      });
    } catch {
      resolve(false);
    }
  });
}

export function maskDocumentNumber(docNum: string): string {
  const clean = String(docNum || "").replace(/\s+/g, "").toUpperCase();
  if (clean.length <= 4) return "••••";
  const visible = clean.slice(-4);
  return `${"•".repeat(Math.max(4, clean.length - 4))}${visible}`;
}

export function encryptDocumentNumber(docNum: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(docNum.trim().toUpperCase(), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptDocumentNumber(payload: string): string {
  const parts = String(payload || "").split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted payload");
  const key = getEncryptionKey();
  const iv = Buffer.from(parts[0], "base64url");
  const tag = Buffer.from(parts[1], "base64url");
  const data = Buffer.from(parts[2], "base64url");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

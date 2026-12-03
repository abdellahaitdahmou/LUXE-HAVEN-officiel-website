import crypto from "crypto";

export interface CmiPaymentRequest {
  orderId: string;
  amountMad: number;
  guestEmail: string;
  guestName: string;
  guestPhone: string;
  billToCity: string;
  reservationId: string;
  callbackUrl?: string;
  okUrl?: string;
  failUrl?: string;
}

export interface CmiFormParams {
  clientid: string;
  amount: string;
  currency: string;
  oid: string;
  okUrl: string;
  failUrl: string;
  callbackUrl: string;
  shopurl: string;
  rnd: string;
  storetype: string;
  hashAlgorithm: string;
  HASHPARAMS: string;
  HASHPARAMSVAL: string;
  HASH: string;
  email: string;
  BillToName: string;
  tel: string;
  BillToCity: string;
  gatewayUrl: string;
}

export function generateCmiPaymentParams(req: CmiPaymentRequest): CmiFormParams {
  const clientId = process.env.CMI_CLIENT_ID || "600001234";
  const storeKey = process.env.CMI_STORE_KEY || "luxe_haven_cmi_store_key_test_2026";
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const gatewayUrl = process.env.NEXT_PUBLIC_CMI_GATEWAY_URL || "/payment/simulator";

  const amount = Number(req.amountMad).toFixed(2);
  const currency = process.env.CMI_CURRENCY_CODE || "504"; // 504 is MAD in ISO 4217 numeric
  const oid = req.orderId;
  const rnd = Date.now().toString();
  const storetype = "3D_PAY_HOSTING";
  const hashAlgorithm = "ver3"; // SHA-512

  const okUrl = req.okUrl || `${baseUrl}/payment/return?oid=${encodeURIComponent(oid)}&status=success`;
  const failUrl = req.failUrl || `${baseUrl}/payment/return?oid=${encodeURIComponent(oid)}&status=failure`;
  const callbackUrl = req.callbackUrl || `${baseUrl}/api/cmi/callback`;
  const shopurl = baseUrl;

  // CMI ver3 hashing specification:
  // Sort parameter keys case-insensitively, concatenate values escaped + storeKey, and compute SHA-512 base64
  const paramsToHash: Record<string, string> = {
    clientid: clientId,
    amount: amount,
    okUrl: okUrl,
    failUrl: failUrl,
    callbackUrl: callbackUrl,
    shopurl: shopurl,
    rnd: rnd,
    storetype: storetype,
    hashAlgorithm: hashAlgorithm,
    currency: currency,
    oid: oid,
  };

  const sortedKeys = Object.keys(paramsToHash).sort((a, b) =>
    a.toLowerCase().localeCompare(b.toLowerCase())
  );

  const hashParamsStr = sortedKeys.join("|");
  const hashValStr = sortedKeys
    .map((k) => paramsToHash[k].trim().replace(/\\/g, "\\\\").replace(/\|/g, "\\|"))
    .join("|");

  const digestString = hashValStr + "|" + storeKey;
  const hash = crypto.createHash("sha512").update(digestString, "utf8").digest("base64");

  return {
    clientid: clientId,
    amount,
    currency,
    oid,
    okUrl,
    failUrl,
    callbackUrl,
    shopurl,
    rnd,
    storetype,
    hashAlgorithm,
    HASHPARAMS: hashParamsStr,
    HASHPARAMSVAL: hashValStr,
    HASH: hash,
    email: req.guestEmail,
    BillToName: req.guestName,
    tel: req.guestPhone,
    BillToCity: req.billToCity || "Morocco",
    gatewayUrl,
  };
}

export function verifyCmiCallbackHash(payload: Record<string, string>): {
  isValid: boolean;
  isSuccess: boolean;
  orderId: string;
  authCode: string;
  transId: string;
  response: string;
} {
  const storeKey = process.env.CMI_STORE_KEY || "luxe_haven_cmi_store_key_test_2026";
  const receivedHash = payload.HASH || payload.hash || "";
  const hashParams = payload.HASHPARAMS || "";
  const orderId = payload.oid || "";
  const procReturnCode = payload.ProcReturnCode || payload.procReturnCode || "";
  const response = payload.Response || payload.response || "";
  const authCode = payload.AuthCode || payload.authCode || "";
  const transId = payload.TransId || payload.transId || "";

  // Only allow explicit simulator mode in non-production when no HASH is supplied
  if (payload.isSimulator === "true" && process.env.NODE_ENV !== "production" && !receivedHash) {
    const isSuccess = procReturnCode === "00" || response === "Approved";
    return {
      isValid: true,
      isSuccess,
      orderId,
      authCode: authCode || "SIM-" + Math.floor(100000 + Math.random() * 900000),
      transId: transId || "TX-" + Date.now(),
      response,
    };
  }

  if (!hashParams || !receivedHash) {
    return { isValid: false, isSuccess: false, orderId, authCode, transId, response };
  }

  const keys = hashParams.split("|");
  const hashValStr = keys
    .map((k) => (payload[k] || "").trim().replace(/\\/g, "\\\\").replace(/\|/g, "\\|"))
    .join("|");

  const digestString = hashValStr + "|" + storeKey;
  const calculatedHash = crypto.createHash("sha512").update(digestString, "utf8").digest("base64");

  const calcBuf = Buffer.from(calculatedHash, "utf8");
  const recvBuf = Buffer.from(receivedHash, "utf8");
  const isValid =
    calcBuf.length === recvBuf.length && crypto.timingSafeEqual(calcBuf, recvBuf);
  const isSuccess = isValid && (procReturnCode === "00" || response === "Approved");

  return {
    isValid,
    isSuccess,
    orderId,
    authCode,
    transId,
    response,
  };
}

import { createHash, createHmac, sign, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

// DOKU SNAP menyediakan access token di /authorization/v1/access-token/b2b
// (path /snap-adapter/b2b/v1.0/access-token/b2b ditolak 400 oleh sandbox).
export const TOKEN_PATH = "/authorization/v1/access-token/b2b";
export const QRIS_PATH = "/snap-adapter/b2b/v1.0/qr/qr-mpm-generate";

// Timestamp ISO-8601 dengan zona waktu WIB (UTC+7, tanpa DST).
export function createTimestamp(date = new Date()) {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return `${wib.toISOString().slice(0, 19)}+07:00`;
}

export function hashBody(body) {
  return createHash("sha256").update(body).digest("hex");
}

export function buildQrisStringToSign({ accessToken, body, timestamp, path: requestPath = QRIS_PATH }) {
  return `POST:${requestPath}:${accessToken}:${hashBody(body)}:${timestamp}`;
}

// Signature asimetris untuk Get Token B2B: `clientId|timestamp` ditandatangani RSA-SHA256.
export function signAsymmetric({ privateKey, clientId, timestamp }) {
  return sign("RSA-SHA256", Buffer.from(`${clientId}|${timestamp}`), privateKey).toString("base64");
}

// Signature simetris untuk Generate QRIS: HMAC-SHA512 atas stringToSign, encode Base64.
export function signSymmetric({ secretKey, accessToken, body, timestamp, path: requestPath = QRIS_PATH }) {
  const stringToSign = buildQrisStringToSign({ accessToken, body, timestamp, path: requestPath });
  return createHmac("sha512", secretKey).update(stringToSign).digest("base64");
}

function getConfig() {
  const baseUrl = (process.env.DOKU_BASE_URL || "https://api-sandbox.doku.com").replace(/\/+$/, "");
  const clientId = process.env.DOKU_CLIENT_ID;
  const secretKey = process.env.DOKU_SECRET_KEY;
  const privateKeyPath = process.env.DOKU_PRIVATE_KEY_PATH;
  const missing = [];
  if (!clientId) missing.push("DOKU_CLIENT_ID");
  if (!secretKey) missing.push("DOKU_SECRET_KEY");
  if (!privateKeyPath) missing.push("DOKU_PRIVATE_KEY_PATH");
  if (missing.length) throw new Error(`Konfigurasi DOKU belum lengkap: ${missing.join(", ")}.`);
  return { baseUrl, clientId, secretKey, privateKeyPath };
}

function readPrivateKey(privateKeyPath) {
  const resolved = path.isAbsolute(privateKeyPath) ? privateKeyPath : path.resolve(process.cwd(), privateKeyPath);
  return readFileSync(resolved, "utf8");
}

function pick(data, keys) {
  for (const key of keys) {
    const value = key.split(".").reduce((current, part) => current?.[part], data);
    if (value !== undefined && value !== null && String(value).trim()) return String(value);
  }
  return null;
}

async function postJson(url, headers, body) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, { method: "POST", headers, body, signal: controller.signal });
    const data = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } finally {
    clearTimeout(timeout);
  }
}

async function getAccessToken(config) {
  const timestamp = createTimestamp();
  const signature = signAsymmetric({
    privateKey: readPrivateKey(config.privateKeyPath),
    clientId: config.clientId,
    timestamp,
  });
  const { ok, status, data } = await postJson(`${config.baseUrl}${TOKEN_PATH}`, {
    "Content-Type": "application/json",
    "X-CLIENT-KEY": config.clientId,
    "X-TIMESTAMP": timestamp,
    "X-SIGNATURE": signature,
  }, JSON.stringify({ grantType: "client_credentials" }));

  if (!ok || !data?.accessToken) {
    console.error("[DOKU] access-token gagal:", status, JSON.stringify(data));
    throw new Error(data?.responseMessage || data?.message || data?.error || "Gagal mendapatkan access token DOKU.");
  }
  return data.accessToken;
}

export async function generateQris({ orderId, amount }) {
  const config = getConfig();
  // DOKU mewajibkan merchantId = "Merchant ID registered in DOKU" (bukan Brand/Client ID BRN-...).
  const merchantId = process.env.DOKU_MERCHANT_ID;
  if (!merchantId) {
    throw new Error("DOKU_MERCHANT_ID belum diisi. Ambil Merchant ID QRIS dari DOKU Dashboard (bukan Brand ID BRN-...).");
  }
  const accessToken = await getAccessToken(config);
  const timestamp = createTimestamp();
  const externalId = `${Date.now()}${String(Math.floor(Math.random() * 900000) + 100000)}`;
  const request = {
    partnerReferenceNo: String(orderId),
    amount: { value: Number(amount).toFixed(2), currency: "IDR" },
    merchantId,
  };
  const body = JSON.stringify(request);
  const signature = signSymmetric({ secretKey: config.secretKey, accessToken, body, timestamp });

  const { ok, status, data } = await postJson(`${config.baseUrl}${QRIS_PATH}`, {
    "Content-Type": "application/json",
    Authorization: `Bearer ${accessToken}`,
    "X-PARTNER-ID": config.clientId,
    "X-EXTERNAL-ID": externalId,
    "X-TIMESTAMP": timestamp,
    "CHANNEL-ID": "H2H",
    "X-SIGNATURE": signature,
  }, body);

  if (!ok || !data || (data.responseCode && !String(data.responseCode).startsWith("200"))) {
    const raw = data ?? { responseCode: String(status), responseMessage: "Respons DOKU kosong" };
    console.error("[DOKU] qr-mpm-generate gagal:", status, JSON.stringify(raw));
    const message = raw.responseMessage || raw.message || "DOKU menolak pembuatan QRIS.";
    const code = raw.responseCode ? ` (${raw.responseCode})` : "";
    const error = new Error(`${message}${code}`);
    error.doku = raw;
    throw error;
  }

  const qrContent = pick(data, ["qrContent", "qrString", "qr_string", "qrCode", "qr_code", "data.qrContent", "data.qrString"]);
  const referenceNo = pick(data, ["referenceNo", "reference_number", "data.referenceNo"]);
  if (!qrContent || !referenceNo) {
    throw new Error(data.responseMessage || "DOKU tidak mengembalikan konten QRIS atau referenceNo.");
  }

  return {
    qrContent,
    referenceNo,
    partnerReferenceNo: request.partnerReferenceNo,
    payload: data,
    // Spec body tidak menyertakan validityPeriod, jadi pakai masa berlaku standar 15 menit.
    expiresAt: new Date(Date.now() + 15 * 60000),
  };
}

function safeEqual(expected, provided) {
  if (!provided) return false;
  const expectedBuffer = Buffer.from(String(expected));
  const providedBuffer = Buffer.from(String(provided));
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer);
}

// Verifikasi notifikasi DOKU: header `Signature` = HMACSHA256 atas
// Client-Id/Request-Id/Request-Timestamp/Request-Target/Digest.
export function verifyNotificationSignature(request, rawBody) {
  const secretKey = process.env.DOKU_SECRET_KEY;
  if (!secretKey) return false;

  const signature = request.headers.get("signature");
  if (!signature) return false;
  const headerClientId = request.headers.get("client-id");
  const requestId = request.headers.get("request-id");
  const requestTimestamp = request.headers.get("request-timestamp");
  if (!requestId || !requestTimestamp) return false;
  if (process.env.DOKU_CLIENT_ID && headerClientId && headerClientId !== process.env.DOKU_CLIENT_ID) return false;

  const digest = createHash("sha256").update(rawBody).digest("base64");
  const stringToSign = [
    `Client-Id:${headerClientId}`,
    `Request-Id:${requestId}`,
    `Request-Timestamp:${requestTimestamp}`,
    `Request-Target:${new URL(request.url).pathname}`,
    `Digest:${digest}`,
  ].join("\n");
  const expected = `HMACSHA256=${createHmac("sha256", secretKey).update(stringToSign).digest("base64")}`;
  return safeEqual(expected, signature);
}


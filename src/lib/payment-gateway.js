import { createHash, createHmac, randomInt, randomUUID, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

const dokuTokenPath = "/authorization/v1/access-token/b2b";
const dokuQrisPath = "/snap-adapter/b2b/v1.0/qr/qr-mpm-generate";
let cachedDokuToken = null;
let cachedDokuTokenExpiresAt = 0;

function pick(data, paths) {
  for (const path of paths) {
    const value = path.split(".").reduce((current, key) => current?.[key], data);
    if (value !== undefined && value !== null && String(value).trim()) return String(value);
  }
  return null;
}

function getDokuConfig() {
  const environment = process.env.DOKU_ENV || "SANDBOX";
  if (!["SANDBOX", "PRODUCTION"].includes(environment)) {
    throw new Error("DOKU_ENV harus bernilai SANDBOX atau PRODUCTION.");
  }

  const config = {
    baseUrl: environment === "PRODUCTION" ? "https://api.doku.com" : "https://api-sandbox.doku.com",
    clientId: process.env.DOKU_CLIENT_ID,
    secretKey: process.env.DOKU_SECRET_KEY,
    merchantId: process.env.DOKU_MERCHANT_ID,
    terminalId: process.env.DOKU_TERMINAL_ID,
    postalCode: process.env.DOKU_POSTAL_CODE,
    privateKeyPath: process.env.DOKU_PRIVATE_KEY_PATH,
    privateKey: process.env.DOKU_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    privateKeyPassphrase: process.env.DOKU_PRIVATE_KEY_PASSPHRASE,
  };
  const missing = Object.entries(config)
    .filter(([key, value]) => key !== "privateKeyPath" && key !== "privateKey" && key !== "privateKeyPassphrase" && !value)
    .map(([key]) => key);
  if (!config.privateKeyPath && !config.privateKey) missing.push("DOKU_PRIVATE_KEY_PATH atau DOKU_PRIVATE_KEY");
  if (missing.length) throw new Error(`Konfigurasi DOKU belum lengkap: ${missing.join(", ")}.`);
  if (!/^\d{5}$/.test(config.postalCode)) throw new Error("DOKU_POSTAL_CODE harus terdiri dari 5 angka.");

  return config;
}

function getPrivateKeyOptions(config) {
  const key = config.privateKeyPath
    ? readFileSync(path.resolve(config.privateKeyPath), "utf8")
    : config.privateKey;
  return {
    key,
    ...(config.privateKeyPassphrase ? { passphrase: config.privateKeyPassphrase } : {}),
  };
}

async function readDokuResponse(response, fallbackMessage) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || typeof data !== "object") {
    throw new Error(data?.responseMessage || data?.message || data?.error || fallbackMessage);
  }
  return data;
}

async function dokuFetch(url, options, fallbackMessage) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return await readDokuResponse(response, fallbackMessage);
  } finally {
    clearTimeout(timeout);
  }
}

async function getDokuAccessToken(config) {
  if (cachedDokuToken && Date.now() < cachedDokuTokenExpiresAt) return cachedDokuToken;

  const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const signature = sign(
    "RSA-SHA256",
    Buffer.from(`${config.clientId}|${timestamp}`),
    getPrivateKeyOptions(config),
  ).toString("base64");
  const body = JSON.stringify({ grantType: "client_credentials" });
  const result = await dokuFetch(`${config.baseUrl}${dokuTokenPath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CLIENT-KEY": config.clientId,
      "X-TIMESTAMP": timestamp,
      "X-SIGNATURE": signature,
    },
    body,
  }, "Gagal mendapatkan access token DOKU.");

  if (!result.accessToken) throw new Error(result.responseMessage || "DOKU tidak mengembalikan access token.");
  cachedDokuToken = result.accessToken;
  cachedDokuTokenExpiresAt = Date.now() + Math.max(Number(result.expiresIn || 900) - 60, 0) * 1000;
  return cachedDokuToken;
}

async function createDokuQrisTransaction({ amount, orderNumber, expiresAt }) {
  const config = getDokuConfig();
  const accessToken = await getDokuAccessToken(config);
  const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const externalId = `${Date.now()}${randomInt(100000, 1000000)}`;
  const request = {
    partnerReferenceNo: orderNumber,
    amount: { value: `${amount}.00`, currency: "IDR" },
    merchantId: config.merchantId,
    terminalId: config.terminalId,
    validityPeriod: expiresAt.toISOString(),
    additionalInfo: {
      postalCode: config.postalCode,
      feeType: 1,
    },
  };
  const body = JSON.stringify(request);
  const bodyHash = createHash("sha256").update(body).digest("hex");
  const stringToSign = `POST:${dokuQrisPath}:${accessToken}:${bodyHash}:${timestamp}`;
  const signature = createHmac("sha512", config.secretKey).update(stringToSign).digest("base64");
  const result = await dokuFetch(`${config.baseUrl}${dokuQrisPath}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-PARTNER-ID": config.clientId,
      "X-EXTERNAL-ID": externalId,
      "X-TIMESTAMP": timestamp,
      "X-SIGNATURE": signature,
      "CHANNEL-ID": "H2H",
    },
    body,
  }, "DOKU gagal membuat QRIS.");

  if (result.responseCode && !result.responseCode.startsWith("200")) {
    throw new Error(result.responseMessage || "DOKU menolak pembuatan QRIS.");
  }
  if (!result.referenceNo || !result.qrContent) {
    throw new Error(result.responseMessage || "DOKU tidak mengembalikan referensi transaksi atau QRIS.");
  }

  return {
    gatewayId: result.referenceNo,
    qrContent: result.qrContent,
    status: "MENUNGGU",
    expiresAt: result.additionalInfo?.validityPeriod
      ? new Date(result.additionalInfo.validityPeriod)
      : expiresAt,
    payload: result,
  };
}

export async function createDynamicQrisTransaction({ amount, orderNumber, expiresAt }) {
  if (process.env.PAYMENT_GATEWAY_MODE === "BETA") {
    const gatewayId = `BETA-${orderNumber}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const qrContent = `SIPENYET|QRIS|BETA|${gatewayId}|${amount}|${expiresAt.toISOString()}|${orderNumber}`;
    return {
      gatewayId,
      qrContent,
      status: "MENUNGGU",
      expiresAt,
      payload: {
        mode: "BETA",
        id: gatewayId,
        reference: orderNumber,
        qr_string: qrContent,
        status: "MENUNGGU",
        amount,
        expiresAt: expiresAt.toISOString(),
      },
    };
  }
  if (process.env.PAYMENT_GATEWAY_MODE === "DOKU") {
    return createDokuQrisTransaction({ amount, orderNumber, expiresAt });
  }
  const baseUrl = process.env.PAYMENT_GATEWAY_BASE_URL;
  if (!baseUrl || !process.env.PAYMENT_GATEWAY_API_KEY) {
    throw new Error("Konfigurasi payment gateway QRIS belum lengkap");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/v1/transactions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.PAYMENT_GATEWAY_API_KEY}`,
      },
      body: JSON.stringify({
        amount,
        currency: "IDR",
        method: "QRIS",
        reference: orderNumber,
        expiresAt: expiresAt.toISOString(),
      }),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.message || body?.error || "Payment gateway menolak transaksi");

    const gatewayId = pick(body, ["id", "transaction_id", "transactionId", "reference", "data.id", "data.transaction_id", "data.reference"]);
    const qrContent = pick(body, ["qr_string", "qrContent", "qr_code", "qrCode", "data.qr_string", "data.qrContent", "data.qr_code", "data.qrCode"]);
    if (!gatewayId || !qrContent) throw new Error("Gateway tidak mengembalikan identitas transaksi atau konten QRIS");

    return {
      gatewayId,
      qrContent,
      status: pick(body, ["status", "data.status"]) || "MENUNGGU",
      expiresAt: pick(body, ["expires_at", "expiresAt", "data.expires_at", "data.expiresAt"])
        ? new Date(pick(body, ["expires_at", "expiresAt", "data.expires_at", "data.expiresAt"]))
        : expiresAt,
      payload: body,
    };
  } finally {
    clearTimeout(timeout);
  }
}

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";

const CHECKOUT_PATH = "/checkout/v1/payment";

function getConfig() {
  const baseUrl = (process.env.DOKU_BASE_URL || "https://api-sandbox.doku.com").replace(/\/+$/, "");
  const clientId = process.env.DOKU_CLIENT_ID;
  const secretKey = process.env.DOKU_SECRET_KEY;
  const missing = [];
  if (!clientId) missing.push("DOKU_CLIENT_ID");
  if (!secretKey) missing.push("DOKU_SECRET_KEY");
  if (missing.length) throw new Error(`Konfigurasi DOKU belum lengkap: ${missing.join(", ")}.`);
  return { baseUrl, clientId, secretKey };
}

export function checkoutSignature({ clientId, secretKey, requestId, requestTimestamp, rawBody, target = CHECKOUT_PATH }) {
  const digest = createHash("sha256").update(rawBody).digest("base64");
  const stringToSign = [
    `Client-Id:${clientId}`,
    `Request-Id:${requestId}`,
    `Request-Timestamp:${requestTimestamp}`,
    `Request-Target:${target}`,
    `Digest:${digest}`,
  ].join("\n");
  return `HMACSHA256=${createHmac("sha256", secretKey).update(stringToSign).digest("base64")}`;
}

function utcTimestamp(date = new Date()) {
  return `${date.toISOString().slice(0, 19)}Z`;
}

function getPaymentMethods() {
  const raw = process.env.DOKU_CHECKOUT_METHODS;
  if (!raw || raw === "ALL") return [];
  return raw.split(",").map((item) => item.trim()).filter(Boolean);
}

export async function createCheckoutPayment({ orderNumber, trackingToken, amount }) {
  const config = getConfig();
  const callbackBase = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
  const invoiceNumber = String(orderNumber);

  async function send(methods) {
    const requestId = randomUUID();
    const requestTimestamp = utcTimestamp();
    const body = {
      order: {
        amount: Math.round(Number(amount)),
        invoice_number: invoiceNumber,
        currency: "IDR",
        callback_url: `${callbackBase}/pesanan/${encodeURIComponent(orderNumber)}?token=${encodeURIComponent(trackingToken || "")}`,
        auto_redirect: true,
      },
      payment: {
        payment_due_date: 60,
        ...(methods.length ? { payment_method_types: methods } : {}),
      },
    };
    const rawBody = JSON.stringify(body);
    const signature = checkoutSignature({ ...config, requestId, requestTimestamp, rawBody });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let response;
    let data;
    try {
      response = await fetch(`${config.baseUrl}${CHECKOUT_PATH}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Client-Id": config.clientId,
          "Request-Id": requestId,
          "Request-Timestamp": requestTimestamp,
          "Signature": signature,
        },
        body: rawBody,
        signal: controller.signal,
      });
      data = await response.json().catch(() => null);
    } finally {
      clearTimeout(timeout);
    }
    return { response, data };
  }

  const methods = getPaymentMethods();
  let { response, data } = await send(methods);
  let paymentUrl = data?.response?.payment?.url || data?.payment?.url || null;

  // Jika channel yang difilter inactive (mis. QRIS), ulangi tanpa filter agar halaman DOKU tetap tampil.
  const channelInactive = JSON.stringify(data || {}).toUpperCase().includes("PAYMENT CHANNEL IS INACTIVE");
  if ((!response.ok || !paymentUrl) && methods.length && channelInactive) {
    console.warn("[DOKU][checkout] channel inactive, ulangi tanpa filter:", methods.join(","));
    ({ response, data } = await send([]));
    paymentUrl = data?.response?.payment?.url || data?.payment?.url || null;
  }

  if (!response.ok || !paymentUrl) {
    console.error("[DOKU][checkout] gagal:", response?.status, JSON.stringify(data));
    const rawMessage = Array.isArray(data?.message) ? data.message.join(", ") : data?.message || data?.error?.message;
    const error = new Error(rawMessage || "DOKU Checkout gagal membuat pembayaran.");
    error.doku = data;
    throw error;
  }

  return {
    paymentUrl,
    invoiceNumber,
    referenceNo: data?.response?.order?.invoice_number || invoiceNumber,
    payload: data,
    expiresAt: new Date(Date.now() + 60 * 60000),
  };
}

export async function checkCheckoutStatus(invoiceNumber) {
  const config = getConfig();
  const requestId = randomUUID();
  const requestTimestamp = utcTimestamp();
  const target = `/orders/v1/status/${encodeURIComponent(invoiceNumber)}`;
  const stringToSign = [
    `Client-Id:${config.clientId}`,
    `Request-Id:${requestId}`,
    `Request-Timestamp:${requestTimestamp}`,
    `Request-Target:${target}`,
  ].join("\n");
  const signature = `HMACSHA256=${createHmac("sha256", config.secretKey).update(stringToSign).digest("base64")}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${config.baseUrl}${target}`, {
      method: "GET",
      headers: {
        "Client-Id": config.clientId,
        "Request-Id": requestId,
        "Request-Timestamp": requestTimestamp,
        "Signature": signature,
      },
      signal: controller.signal,
    });
    const data = await response.json().catch(() => null);
    const status = String(data?.transaction?.status ?? data?.order?.status ?? "").toUpperCase();
    if (!response.ok && !status) {
      console.error("[DOKU][check-status] gagal:", response.status, JSON.stringify(data));
    }
    return { status, data };
  } finally {
    clearTimeout(timeout);
  }
}

export function verifyCheckoutSignature(request, rawBody) {
  const secretKey = process.env.DOKU_SECRET_KEY;
  if (!secretKey) return false;
  const signature = request.headers.get("signature");
  const clientId = request.headers.get("client-id");
  const requestId = request.headers.get("request-id");
  const requestTimestamp = request.headers.get("request-timestamp");
  if (!signature || !requestId || !requestTimestamp) return false;
  if (process.env.DOKU_CLIENT_ID && clientId && clientId !== process.env.DOKU_CLIENT_ID) return false;

  const expected = checkoutSignature({
    clientId: clientId || process.env.DOKU_CLIENT_ID,
    secretKey,
    requestId,
    requestTimestamp,
    rawBody,
    target: new URL(request.url).pathname,
  });
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(signature);
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer);
}

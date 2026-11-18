import { randomUUID } from "crypto";

function pick(data, paths) {
  for (const path of paths) {
    const value = path.split(".").reduce((current, key) => current?.[key], data);
    if (value !== undefined && value !== null && String(value).trim()) return String(value);
  }
  return null;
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

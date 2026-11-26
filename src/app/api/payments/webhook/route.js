import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { updateGatewayPaymentStatus } from "@/lib/store";
import { pool } from "@/lib/db";

function matchesSignature(expected, provided) {
  if (!provided) return false;
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  return expectedBuffer.length === providedBuffer.length
    && timingSafeEqual(expectedBuffer, providedBuffer);
}

function verifyDokuNotification(request, rawBody) {
  const clientId = process.env.DOKU_CLIENT_ID;
  const secretKey = process.env.DOKU_SECRET_KEY;
  if (!clientId || !secretKey) return false;

  const requestUrl = new URL(request.url);
  const requestTarget = requestUrl.pathname;
  const standardSignature = request.headers.get("signature");
  if (standardSignature) {
    const headerClientId = request.headers.get("client-id");
    const requestId = request.headers.get("request-id");
    const requestTimestamp = request.headers.get("request-timestamp");
    if (headerClientId !== clientId || !requestId || !requestTimestamp) return false;
    const digest = createHash("sha256").update(rawBody).digest("base64");
    const stringToSign = [
      `Client-Id:${headerClientId}`,
      `Request-Id:${requestId}`,
      `Request-Timestamp:${requestTimestamp}`,
      `Request-Target:${requestTarget}`,
      `Digest:${digest}`,
    ].join("\n");
    const expected = `HMACSHA256=${createHmac("sha256", secretKey).update(stringToSign).digest("base64")}`;
    return matchesSignature(expected, standardSignature);
  }

  const snapSignature = request.headers.get("x-signature");
  const timestamp = request.headers.get("x-timestamp");
  const partnerId = request.headers.get("x-partner-id");
  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!snapSignature || !timestamp || partnerId !== clientId || !accessToken) return false;
  const bodyHash = createHash("sha256").update(rawBody).digest("hex");
  const stringToSign = `POST:${requestTarget}:${accessToken}:${bodyHash}:${timestamp}`;
  const expected = createHmac("sha512", secretKey).update(stringToSign).digest("base64");
  return matchesSignature(expected, snapSignature);
}

function getDokuPaymentStatus(body) {
  const value = String(
    body.latestTransactionStatus
      ?? body.transaction?.status
      ?? body.status
      ?? "",
  ).toLowerCase();
  const statusMap = {
    "00": ["DIBAYAR", "paid"],
    success: ["DIBAYAR", "paid"],
    paid: ["DIBAYAR", "paid"],
    "03": ["MENUNGGU", "pending"],
    pending: ["MENUNGGU", "pending"],
    "04": ["DIKEMBALIKAN", "refunded"],
    refunded: ["DIKEMBALIKAN", "refunded"],
    "05": ["GAGAL", "cancelled"],
    cancelled: ["GAGAL", "cancelled"],
    canceled: ["GAGAL", "cancelled"],
    "06": ["GAGAL", "failed"],
    failed: ["GAGAL", "failed"],
    failure: ["GAGAL", "failed"],
    expired: ["KEDALUWARSA", "expired"],
  };
  return statusMap[value] || null;
}

export async function POST(request) {
  const rawBody = await request.text();
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Payload webhook tidak valid" }, { status: 400 });
  }

  const dokuMode = process.env.PAYMENT_GATEWAY_MODE === "DOKU";
  if (dokuMode) {
    if (!verifyDokuNotification(request, rawBody)) {
      return Response.json({ error: "Signature notifikasi DOKU tidak valid" }, { status: 401 });
    }
  } else {
    const secret = process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET;
    if (secret) {
      const providedSecret = request.headers.get("x-webhook-secret");
      if (providedSecret !== secret) {
        const signature = request.headers.get("x-signature") || request.headers.get("x-webhook-signature");
        const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
        const provided = signature?.replace(/^sha256=/, "");
        if (!matchesSignature(expected, provided)) {
          return Response.json({ error: "Webhook tidak tervalidasi" }, { status: 401 });
        }
      }
    }
  }

  const dokuPartnerReference = body.originalPartnerReferenceNo || body.order?.invoice_number;
  const dokuTransactionReference = body.originalReferenceNo || body.referenceNo;
  const transactionId = body.transactionId
    || body.transaction_id
    || body.reference
    || body.id
    || body.data?.transactionId
    || body.data?.transaction_id
    || body.data?.reference
    || body.data?.id;
  const partnerReference = dokuMode ? dokuPartnerReference : null;
  const gatewayReference = dokuMode ? dokuTransactionReference || transactionId : transactionId;
  if (!partnerReference && !gatewayReference) {
    return Response.json({ error: "Referensi transaksi tidak ditemukan" }, { status: 400 });
  }

  const transactionResult = await pool.query(`
    SELECT o."id", o."number", p."amount", pt."gatewayId"
    FROM "PaymentTransaction" pt
    JOIN "Payment" p ON p."id"=pt."paymentId"
    JOIN "Order" o ON o."id"=p."orderId"
    WHERE ($1 <> '' AND o."number"=$1) OR ($2 <> '' AND pt."gatewayId"=$2)
    LIMIT 1
  `, [partnerReference || "", gatewayReference || ""]);
  const order = transactionResult.rows[0];
  if (!order) return Response.json({ error: "Transaksi tidak ditemukan" }, { status: 404 });
  if (dokuMode && (
    (partnerReference && order.number !== partnerReference)
    || (gatewayReference && order.gatewayId !== gatewayReference)
  )) {
    return Response.json({ error: "Referensi transaksi tidak cocok" }, { status: 400 });
  }

  let paymentStatus;
  let transactionStatus;
  if (dokuMode) {
    const paymentStatusResult = getDokuPaymentStatus(body);
    if (!paymentStatusResult) {
      return Response.json({ error: "Status transaksi DOKU tidak didukung" }, { status: 400 });
    }
    [paymentStatus, transactionStatus] = paymentStatusResult;
    const amountValue = body.amount?.value ?? body.order?.amount;
    const notifiedAmount = Number(amountValue);
    if (!Number.isFinite(notifiedAmount) || notifiedAmount !== Number(order.amount)) {
      return Response.json({ error: "Nominal notifikasi tidak cocok dengan pesanan" }, { status: 400 });
    }
  } else {
    const statusName = String(body.status || body.data?.status || "").toLowerCase();
    const statusMap = {
      paid: ["DIBAYAR", "paid"],
      success: ["DIBAYAR", "paid"],
      succeeded: ["DIBAYAR", "paid"],
      dibayar: ["DIBAYAR", "paid"],
      failed: ["GAGAL", "failed"],
      failure: ["GAGAL", "failed"],
      gagal: ["GAGAL", "failed"],
      expired: ["KEDALUWARSA", "expired"],
      kedaluwarsa: ["KEDALUWARSA", "expired"],
    };
    const statusResult = statusMap[statusName];
    if (!statusResult) return Response.json({ error: "Status transaksi tidak didukung" }, { status: 400 });
    [paymentStatus, transactionStatus] = statusResult;
  }

  const updatedOrder = await updateGatewayPaymentStatus(
    order.id,
    order.gatewayId,
    paymentStatus,
    transactionStatus,
  );
  return Response.json({ success: true, order: updatedOrder });
}

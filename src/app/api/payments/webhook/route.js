import { getOrders } from "@/lib/store";
import { pool } from "@/lib/db";
import crypto from "crypto";

export async function POST(request) {
  const rawBody = await request.text();
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Payload webhook tidak valid" }, { status: 400 });
  }
  const secret = request.headers.get("x-webhook-secret");
  if (process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET && secret !== process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET) {
    const signature = request.headers.get("x-signature") || request.headers.get("x-webhook-signature");
    const expected = crypto.createHmac("sha256", process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET).update(rawBody).digest("hex");
    const provided = signature?.replace(/^sha256=/, "");
    if (!provided || provided.length !== expected.length) {
      return Response.json({ error: "Webhook tidak tervalidasi" }, { status: 401 });
    }
    if (!crypto.timingSafeEqual(Buffer.from(provided, "hex"), Buffer.from(expected, "hex"))) {
      return Response.json({ error: "Webhook tidak tervalidasi" }, { status: 401 });
    }
  }
  const transactionId = body.transactionId || body.transaction_id || body.reference || body.id || body.data?.transactionId || body.data?.transaction_id || body.data?.reference || body.data?.id;
  const transactionResult = await pool.query(`
    SELECT o."id", o."number"
    FROM "PaymentTransaction" pt
    JOIN "Payment" p ON p."id"=pt."paymentId"
    JOIN "Order" o ON o."id"=p."orderId"
    WHERE pt."gatewayId"=$1
  `, [transactionId]);
  const order = transactionResult.rows[0];
  if (!order) return Response.json({ error: "Transaksi tidak ditemukan" }, { status: 404 });
  const statusName = String(body.status || body.data?.status || "").toLowerCase();
  const statusMap = { paid: "paid", success: "paid", succeeded: "paid", dibayar: "paid", failed: "failed", failure: "failed", gagal: "failed", expired: "expired", kedaluwarsa: "expired" };
  const normalizedStatus = statusMap[statusName];
  if (!normalizedStatus) {
    return Response.json({ error: "Status transaksi tidak didukung" }, { status: 400 });
  }
  const statuses = { paid: "DIBAYAR", failed: "GAGAL", expired: "KEDALUWARSA" };
  await pool.query(`
    UPDATE "Payment" p SET "status"=$1
    FROM "Order" o
    WHERE p."orderId"=o."id" AND o."id"=$2
  `, [statuses[normalizedStatus], order.id]);
  await pool.query(`
    UPDATE "PaymentTransaction" SET "status"=$1,"updatedAt"=$2
    WHERE "gatewayId"=$3
  `, [normalizedStatus, new Date(), transactionId]);
  return Response.json({ success: true, order: await getOrders().then((orders) => orders.find((item) => item.id === order.id)) });
}

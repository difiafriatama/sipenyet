import { pool } from "@/lib/db";
import { getOrders } from "@/lib/store";

export async function POST(request) {
  if (process.env.PAYMENT_GATEWAY_MODE !== "BETA") {
    return Response.json({ error: "Simulasi pembayaran hanya tersedia dalam mode beta" }, { status: 403 });
  }
  const body = await request.json();
  const transactionId = body.transactionId;
  const statusMap = { paid: "DIBAYAR", failed: "GAGAL", expired: "KEDALUWARSA" };
  if (!transactionId || !statusMap[body.status]) {
    return Response.json({ error: "transactionId dan status valid diperlukan" }, { status: 400 });
  }
  const result = await pool.query(`
    SELECT o."id"
    FROM "PaymentTransaction" pt
    JOIN "Payment" p ON p."id"=pt."paymentId"
    JOIN "Order" o ON o."id"=p."orderId"
    WHERE pt."gatewayId"=$1
  `, [transactionId]);
  if (!result.rowCount) return Response.json({ error: "Transaksi tidak ditemukan" }, { status: 404 });
  const orderId = result.rows[0].id;
  await pool.query(`
    UPDATE "Payment" p SET "status"=$1
    FROM "Order" o
    WHERE p."orderId"=o."id" AND o."id"=$2
  `, [statusMap[body.status], orderId]);
  await pool.query(`
    UPDATE "PaymentTransaction"
    SET "status"=$1,"updatedAt"=$2
    WHERE "gatewayId"=$3
  `, [body.status, new Date(), transactionId]);
  const order = (await getOrders()).find((item) => item.id === orderId);
  return Response.json({ order });
}

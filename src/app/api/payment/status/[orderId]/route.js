import { pool } from "@/lib/db";
import { syncDokuPaymentStatus } from "@/lib/doku-sync";

const STATUS_MAP = {
  MENUNGGU: "PENDING",
  BELUM_DIBAYAR: "PENDING",
  DIBAYAR: "PAID",
  KEDALUWARSA: "EXPIRED",
  GAGAL: "EXPIRED",
  DIKEMBALIKAN: "REFUNDED",
};

export async function GET(request, { params }) {
  try {
    const { orderId } = await params;
    const result = await pool.query(`
      SELECT o."id", o."number", p."status" AS "paymentStatus", pt."gatewayId"
      FROM "Order" o
      LEFT JOIN "Payment" p ON p."orderId" = o."id"
      LEFT JOIN "PaymentTransaction" pt ON pt."paymentId" = p."id"
      WHERE o."id" = $1 OR o."number" = $1
      LIMIT 1
    `, [String(orderId)]);
    const row = result.rows[0];
    if (!row) return Response.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });

    let paymentStatus = row.paymentStatus;
    const synced = await syncDokuPaymentStatus({
      id: row.id,
      number: row.number,
      gatewayId: row.gatewayId,
      paymentStatus,
    });
    if (synced) paymentStatus = synced;

    return Response.json({
      orderId: row.id,
      orderNumber: row.number,
      status: STATUS_MAP[paymentStatus] || "PENDING",
      paymentStatus,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}



import { randomUUID } from "node:crypto";
import { pool } from "@/lib/db";
import { createCheckoutPayment } from "@/lib/doku-checkout";
import { createDynamicQrisTransaction } from "@/lib/payment-gateway";

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const orderId = String(body.orderId || "").trim();
    const amount = Number(body.amount);
    if (!orderId || !Number.isFinite(amount) || amount <= 0) {
      return Response.json({ error: "orderId dan amount valid diperlukan" }, { status: 400 });
    }

    const orderResult = await pool.query(`
      SELECT o."id", o."number", o."trackingToken", p."id" AS "paymentId", p."amount"
      FROM "Order" o
      JOIN "Payment" p ON p."orderId" = o."id"
      WHERE o."id" = $1 OR o."number" = $1
      LIMIT 1
    `, [orderId]);
    const order = orderResult.rows[0];
    if (!order) return Response.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
    if (Number(order.amount) !== amount) {
      return Response.json({ error: "Nominal tidak cocok dengan pesanan" }, { status: 400 });
    }

    // BETA: QR lokal untuk pengujian; selain itu panggil DOKU Checkout.
    let result;
    const isBeta = process.env.PAYMENT_GATEWAY_MODE === "BETA";
    if (isBeta) {
      const beta = await createDynamicQrisTransaction({
        amount: Number(order.amount),
        orderNumber: order.number,
        expiresAt: new Date(Date.now() + 15 * 60000),
      });
      result = {
        qrContent: beta.qrContent,
        referenceNo: beta.gatewayId,
        partnerReferenceNo: order.id,
        payload: beta.payload,
        expiresAt: beta.expiresAt,
      };
    } else {
      const checkout = await createCheckoutPayment({
        orderNumber: order.number,
        trackingToken: order.trackingToken,
        amount: Number(order.amount),
      });
      result = {
        paymentUrl: checkout.paymentUrl,
        invoiceNumber: checkout.invoiceNumber,
        referenceNo: checkout.invoiceNumber,
        partnerReferenceNo: order.id,
        payload: checkout.payload,
        expiresAt: checkout.expiresAt,
      };
    }
    const now = new Date();
    await pool.query(`
      INSERT INTO "PaymentTransaction" ("id","paymentId","gatewayId","status","payload","expiresAt","createdAt","updatedAt")
      VALUES ($1,$2,$3,'MENUNGGU',$4,$5,$6,$6)
      ON CONFLICT ("paymentId") DO UPDATE
        SET "gatewayId"=EXCLUDED."gatewayId","status"='MENUNGGU',"payload"=EXCLUDED."payload",
            "expiresAt"=EXCLUDED."expiresAt","updatedAt"=EXCLUDED."updatedAt"
    `, [randomUUID(), order.paymentId, result.referenceNo, result.payload, result.expiresAt, now]);
    await pool.query(`
      UPDATE "Payment" SET "status"='MENUNGGU'
      WHERE "id"=$1 AND "status" IN ('BELUM_DIBAYAR','MENUNGGU')
    `, [order.paymentId]);

    return Response.json({
      qrContent: result.qrContent ?? null,
      paymentUrl: result.paymentUrl ?? null,
      invoiceNumber: result.invoiceNumber ?? null,
      partnerReferenceNo: result.partnerReferenceNo,
      referenceNo: result.referenceNo,
      amount: Number(order.amount),
      mode: isBeta ? "BETA" : "DOKU",
    });
  } catch (error) {
    console.error("[DOKU] /api/payment/qris gagal:", error.message);
    return Response.json({ error: error.message, doku: error.doku ?? null }, { status: 502 });
  }
}

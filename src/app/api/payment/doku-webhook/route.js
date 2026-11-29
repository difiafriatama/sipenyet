import { pool } from "@/lib/db";
import { verifyCheckoutSignature } from "@/lib/doku-checkout";
import { updateGatewayPaymentStatus } from "@/lib/store";

const SUCCESS_RESPONSE = { responseCode: "2005200", responseMessage: "Successful" };

export async function POST(request) {
  const rawBody = await request.text();
  if (!verifyCheckoutSignature(request, rawBody)) {
    return Response.json({ responseCode: "4010000", responseMessage: "Unauthorized" }, { status: 401 });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ responseCode: "4000000", responseMessage: "Invalid payload" }, { status: 400 });
  }

  const invoiceNumber = String(payload?.order?.invoice_number ?? "").trim();
  const transactionStatus = String(payload?.transaction?.status ?? "").toUpperCase();

  if (invoiceNumber && transactionStatus === "SUCCESS") {
    const orderResult = await pool.query(`
      SELECT o."id", pt."gatewayId"
      FROM "Order" o
      JOIN "Payment" p ON p."orderId" = o."id"
      LEFT JOIN "PaymentTransaction" pt ON pt."paymentId" = p."id"
      WHERE o."number" = $1 OR pt."gatewayId" = $1
      LIMIT 1
    `, [invoiceNumber]);
    const order = orderResult.rows[0];

    if (order) {
      try {
        await updateGatewayPaymentStatus(order.id, order.gatewayId || invoiceNumber, "DIBAYAR", "paid");
      } catch (error) {
        console.error("Gagal memperbarui pembayaran DOKU Checkout:", error.message);
        return Response.json({ responseCode: "5005200", responseMessage: "Failed" }, { status: 500 });
      }
    }
  }

  return Response.json(SUCCESS_RESPONSE, { status: 200 });
}


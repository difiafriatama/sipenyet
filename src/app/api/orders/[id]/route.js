import { getOrderByNumber } from "@/lib/store";
import { syncDokuPaymentStatus } from "@/lib/doku-sync";

export async function GET(request, { params }) {
  const { id } = await params;
  let order = await getOrderByNumber(id);
  if (!order) return Response.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  const token = new URL(request.url).searchParams.get("token");
  if (!token || token !== order.trackingToken) {
    return Response.json({ error: "Token pelacakan tidak valid" }, { status: 403 });
  }

  const synced = await syncDokuPaymentStatus({
    id: order.id,
    number: order.number,
    gatewayId: order.payment?.transactionId,
    paymentStatus: order.payment?.status,
  });
  if (synced) {
    const refreshed = await getOrderByNumber(id);
    if (refreshed) order = refreshed;
  }

  return Response.json({ order });
}

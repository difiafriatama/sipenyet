import { getOrderByNumber } from "@/lib/store";

export async function GET(request, { params }) {
  const { id } = await params;
  const order = await getOrderByNumber(id);
  if (!order) return Response.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  const token = new URL(request.url).searchParams.get("token");
  if (!token || token !== order.trackingToken) {
    return Response.json({ error: "Token pelacakan tidak valid" }, { status: 403 });
  }
  return Response.json({ order });
}

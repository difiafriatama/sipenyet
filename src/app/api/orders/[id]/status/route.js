import { updateOrderStatus } from "@/lib/store";
import { getSession } from "@/lib/auth";
import { getCancellationReasonError } from "@/lib/order-presentation";

export async function PATCH(request, { params }) {
  const session = await getSession(request);
  if (!session || !["ADMIN", "DAPUR"].includes(session.role)) {
    return Response.json({ error: "Akses ditolak" }, { status: 403 });
  }
  try {
    const { id } = await params;
    const { status, reason } = await request.json();
    if (!["DIPROSES", "SELESAI", "DIBATALKAN"].includes(status)) {
      return Response.json({ error: "Status tidak valid" }, { status: 400 });
    }
    if (status === "DIBATALKAN" && session.role !== "ADMIN") {
      return Response.json({ error: "Hanya Admin yang dapat membatalkan pesanan" }, { status: 403 });
    }
    const cancellationReason = typeof reason === "string" ? reason.trim() : "";
    if (status === "DIBATALKAN") {
      const reasonError = getCancellationReasonError(cancellationReason);
      if (reasonError) return Response.json({ error: reasonError }, { status: 400 });
    }
    const order = await updateOrderStatus(id, status, status === "DIBATALKAN" ? cancellationReason : reason, session.name);
    return Response.json({ order });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}

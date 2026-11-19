import { confirmPayment } from "@/lib/store";
import { getSession } from "@/lib/auth";

export async function POST(request, { params }) {
  const session = await getSession(request);
  if (!session || session.role !== "ADMIN") return Response.json({ error: "Akses ditolak" }, { status: 403 });
  try {
    const { id } = await params;
    const order = await confirmPayment(id);
    return Response.json({ order });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}

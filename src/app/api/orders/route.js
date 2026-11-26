import { z } from "zod";
import { createOrder, getOrders } from "@/lib/store";
import { getSession } from "@/lib/auth";

const checkoutSchema = z.object({
  items: z.array(z.object({ menuId: z.string(), quantity: z.number().int().positive() })).min(1),
  serviceType: z.enum(["DINE_IN", "TAKEAWAY"]),
  tableNumber: z.string().optional(),
  note: z.string().optional(),
  paymentMethod: z.enum(["Tunai", "QRIS"]),
});

export async function GET(request) {
  const session = await getSession(request);
  if (!session || !["ADMIN", "DAPUR"].includes(session.role)) {
    return Response.json({ error: "Akses ditolak" }, { status: 403 });
  }
  return Response.json({ orders: await getOrders() });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const data = checkoutSchema.parse(body);
    if (data.serviceType === "DINE_IN" && !String(data.tableNumber || "").trim()) {
      return Response.json({ error: "Nomor meja wajib diisi untuk dine-in" }, { status: 400 });
    }
    const idempotencyKey = request.headers.get("x-idempotency-key");
    const order = await createOrder({ ...data, idempotencyKey });
    return Response.json({ order }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Data pesanan tidak valid", details: error.flatten() }, { status: 400 });
    }
    if (error?.code === "42P01" || error?.code === "42703") {
      return Response.json({ error: "Database belum diperbarui untuk fitur persediaan. Jalankan migration-v3.sql setelah membuat backup." }, { status: 503 });
    }
    return Response.json({ error: error.message }, { status: 400 });
  }
}

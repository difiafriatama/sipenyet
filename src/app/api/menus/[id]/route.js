import { deleteMenu, updateMenu } from "@/lib/store";
import { getSession } from "@/lib/auth";
import { pool } from "@/lib/db";
import { updateMenuSchema } from "@/lib/menu-schema";

export async function GET(_request, { params }) {
  const { id } = await params;
  const result = await pool.query(`
    SELECT m."id",m."name",m."description",m."price",m."image",m."available",c."name" AS "category"
    FROM "Menu" m JOIN "Category" c ON c."id"=m."categoryId"
    WHERE m."id"=$1
  `, [id]);
  if (!result.rowCount) return Response.json({ error: "Menu tidak ditemukan" }, { status: 404 });
  return Response.json({ menu: { ...result.rows[0], emoji: "🍽️" } });
}

export async function PATCH(request, { params }) {
  const session = await getSession(request);
  if (!session || session.role !== "ADMIN") return Response.json({ error: "Akses ditolak" }, { status: 403 });
  try {
    const { id } = await params;
    const parsed = updateMenuSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Data menu tidak valid" }, { status: 400 });
    const changes = parsed.data;
    return Response.json({ menu: await updateMenu(id, changes) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}

export async function DELETE(request, { params }) {
  const session = await getSession(request);
  if (!session || session.role !== "ADMIN") return Response.json({ error: "Akses ditolak" }, { status: 403 });
  try {
    const { id } = await params;
    return Response.json(await deleteMenu(id));
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}

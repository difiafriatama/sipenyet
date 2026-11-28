import { addMenu } from "@/lib/store";
import { getSession } from "@/lib/auth";
import { pool } from "@/lib/db";
import { createMenuSchema } from "@/lib/menu-schema";

const retiredSeedMenuIds = [
  "menu-ayam-original",
  "menu-1",
  "menu-2",
  "menu-3",
  "menu-4",
  "menu-5",
  "menu-6",
  "menu-7",
  "menu-8",
];

export async function GET() {
  const result = await pool.query(`
    SELECT m."id",m."name",m."description",m."price",m."image",m."available",c."name" AS "category"
    FROM "Menu" m JOIN "Category" c ON c."id"=m."categoryId"
    WHERE m."id" <> ALL($1::text[])
    ORDER BY m."name"
  `, [retiredSeedMenuIds]);
  return Response.json({ menus: result.rows.map((menu) => ({ ...menu, emoji: "🍽️" })) });
}

export async function POST(request) {
  const session = await getSession(request);
  if (!session || session.role !== "ADMIN") return Response.json({ error: "Akses ditolak" }, { status: 403 });
  const parsed = createMenuSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Data menu tidak valid" }, { status: 400 });
  return Response.json({ menu: await addMenu(parsed.data) }, { status: 201 });
}

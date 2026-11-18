import { z } from "zod";
import { addMenu, getMenus, updateMenu } from "@/lib/store";
import { getSession } from "@/lib/auth";
import { pool } from "@/lib/db";

export async function GET() {
  const result = await pool.query(`
    SELECT m."id",m."name",m."description",m."price",m."image",m."available",c."name" AS "category"
    FROM "Menu" m JOIN "Category" c ON c."id"=m."categoryId"
    ORDER BY m."name"
  `);
  return Response.json({ menus: result.rows.map((menu) => ({ ...menu, emoji: "🍽️" })) });
}

export async function POST(request) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") return Response.json({ error: "Akses ditolak" }, { status: 403 });
  const schema = z.object({ name: z.string().min(2), category: z.string().min(2), price: z.number().int().positive(), description: z.string().optional(), available: z.boolean().optional() });
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Data menu tidak valid" }, { status: 400 });
  return Response.json({ menu: await addMenu(parsed.data) }, { status: 201 });
}

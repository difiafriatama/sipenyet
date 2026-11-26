import { getSession } from "@/lib/auth";
import { expireUnpaidQrisOrders } from "@/lib/store";
import {
  createInventoryIngredient,
  getInventoryDashboard,
  recordInventoryMovement,
  saveMenuRecipe,
  updateInventoryMinimum,
} from "@/lib/inventory";

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function jakartaDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function needsInventoryMigration(error) {
  return error?.code === "42P01" || error?.code === "42703";
}

export async function GET(request) {
  const session = await getSession(request);
  if (!session || session.role !== "ADMIN") return Response.json({ error: "Akses ditolak" }, { status: 403 });
  const date = new URL(request.url).searchParams.get("date") || jakartaDate();
  if (!isValidDate(date)) return Response.json({ error: "Tanggal tidak valid" }, { status: 400 });
  try {
    return Response.json(await getInventoryDashboard(date));
  } catch (error) {
    if (needsInventoryMigration(error)) {
      return Response.json({ error: "Database persediaan belum diperbarui. Backup database, lalu jalankan migration-v3.sql." }, { status: 503 });
    }
    return Response.json({ error: error.message || "Data persediaan gagal dimuat." }, { status: 500 });
  }
}

export async function POST(request) {
  const session = await getSession(request);
  if (!session || session.role !== "ADMIN") return Response.json({ error: "Akses ditolak" }, { status: 403 });
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return Response.json({ error: "Data persediaan tidak valid." }, { status: 400 });
    }
    let result;
    if (body.action === "release-expired") {
      result = { released: await expireUnpaidQrisOrders() };
    } else if (body.action === "create-ingredient") {
      result = await createInventoryIngredient(body, session.name);
    } else if (body.action === "set-minimum") {
      result = await updateInventoryMinimum(body, session.name);
    } else if (body.action === "movement") {
      result = await recordInventoryMovement(body, session.name);
    } else if (body.action === "save-recipe") {
      result = await saveMenuRecipe(body, session.name);
    } else {
      return Response.json({ error: "Aksi persediaan tidak valid." }, { status: 400 });
    }
    return Response.json({ data: result });
  } catch (error) {
    if (needsInventoryMigration(error)) {
      return Response.json({ error: "Database persediaan belum diperbarui. Backup database, lalu jalankan migration-v3.sql." }, { status: 503 });
    }
    return Response.json({ error: error.message || "Perubahan persediaan gagal disimpan." }, { status: 400 });
  }
}

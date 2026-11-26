import { getSession } from "@/lib/auth";
import { getFinancialReport } from "@/lib/store";

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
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

function addDays(date, amount) {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day));
  value.setUTCDate(value.getUTCDate() + amount);
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
}

function getDateRange(searchParams) {
  const period = searchParams.get("period") || "today";
  const today = jakartaDate();
  if (period === "today") return { startDate: today, endDate: today };
  if (period === "week") {
    const weekday = new Date(`${today}T00:00:00.000Z`).getUTCDay();
    const mondayOffset = (weekday + 6) % 7;
    const startDate = addDays(today, -mondayOffset);
    return { startDate, endDate: addDays(startDate, 6) };
  }
  if (period === "month") {
    const startDate = `${today.slice(0, 7)}-01`;
    const [year, month] = today.split("-").map(Number);
    const finalDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return { startDate, endDate: `${today.slice(0, 7)}-${String(finalDay).padStart(2, "0")}` };
  }
  if (period === "custom") {
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    if (!isValidDate(startDate) || !isValidDate(endDate) || startDate > endDate) {
      throw new Error("Rentang tanggal tidak valid.");
    }
    return { startDate, endDate };
  }
  throw new Error("Periode laporan tidak valid.");
}

export async function GET(request) {
  const session = await getSession(request);
  if (!session || session.role !== "ADMIN") return Response.json({ error: "Akses ditolak" }, { status: 403 });
  try {
    const { startDate, endDate } = getDateRange(new URL(request.url).searchParams);
    const report = await getFinancialReport(startDate, endDate);
    return Response.json(report, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error.message === "Periode laporan tidak valid." || error.message === "Rentang tanggal tidak valid." ? 400 : 500;
    return Response.json({ error: error.message || "Laporan keuangan gagal dimuat." }, { status });
  }
}

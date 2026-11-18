import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { logAudit } from "@/lib/store";

export async function POST() {
  const session = await getSession();
  if (session) await logAudit("LOGOUT", `Pengguna ${session.name || session.sub} keluar dari sistem`);
  const response = NextResponse.json({ success: true });
  response.cookies.delete("sipenyet_session");
  return response;
}

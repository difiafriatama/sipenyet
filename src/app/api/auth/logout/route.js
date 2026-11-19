import { getSession } from "@/lib/auth";
import { logAudit } from "@/lib/store";

export async function POST(request) {
  const session = await getSession(request);
  if (session) await logAudit("LOGOUT", `Pengguna ${session.name || session.sub} keluar dari sistem`);
  return Response.json({ success: true });
}

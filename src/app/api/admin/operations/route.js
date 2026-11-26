import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { deleteOperation, getOperations, saveOperation } from "@/lib/store";

function authorized(request) {
  return getSession(request);
}

export async function GET(request) {
  try {
    const session = await authorized(request);
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
    }
    const type = new URL(request.url).searchParams.get("type");
    return NextResponse.json({ data: await getOperations(type) });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Data operasi gagal dimuat." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const session = await authorized(request);
  if (!session || session.role !== "ADMIN") return Response.json({ error: "Akses ditolak" }, { status: 403 });
  try {
    const body = await request.json();
    if (!body.type) return Response.json({ error: "Jenis data wajib diisi" }, { status: 400 });
    return Response.json({ data: await saveOperation(body.type, body.data || {}) }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}

export async function DELETE(request) {
  const session = await authorized(request);
  if (!session || session.role !== "ADMIN") return Response.json({ error: "Akses ditolak" }, { status: 403 });
  const url = new URL(request.url);
  try {
    return Response.json(await deleteOperation(url.searchParams.get("type"), url.searchParams.get("id")));
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}

import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

export async function proxy(request) {
  const token = request.cookies.get("sipenyet_session")?.value;
  if (!token) return NextResponse.redirect(new URL("/login", request.url));
  try {
    const secret = new TextEncoder().encode(process.env.AUTH_SECRET || "sipenyet-development-secret");
    const { payload } = await jwtVerify(token, secret);
    const path = request.nextUrl.pathname;
    if (path.startsWith("/admin") && payload.role !== "ADMIN") {
      return NextResponse.redirect(new URL("/dapur", request.url));
    }
    if (path.startsWith("/dapur") && payload.role !== "DAPUR") {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL("/login", request.url));
  }
}

export const config = { matcher: ["/admin/:path*", "/dapur/:path*"] };

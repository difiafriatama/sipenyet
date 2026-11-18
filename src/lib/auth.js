import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const secret = new TextEncoder().encode(process.env.AUTH_SECRET || "sipenyet-development-secret");

export const users = [
  { id: "u-admin", name: "Admin Warung", email: "admin@sipenyet.id", password: "$2b$12$HJ4Tbrz.1wbE44XCaAPfBOZ6xbvT1m99R0lTiBMEtM3mEwZbMKzdq", role: "ADMIN" },
  { id: "u-dapur", name: "Staf Dapur", email: "dapur@sipenyet.id", password: "$2b$12$s/TB4ZrjtECAuHLnfin.GetZFHOEpOv2U9DQObt/bWk0lsjoS1igK", role: "DAPUR" },
];

export async function createSession(user) {
  return new SignJWT({ sub: user.id, name: user.name, role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret);
}

export async function getSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get("sipenyet_session")?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload;
  } catch {
    return null;
  }
}

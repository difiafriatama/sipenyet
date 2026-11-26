const TOKEN_KEY = "sipenyet_session";
const ROLE_KEY = "sipenyet_role";

export async function authFetch(input, init = {}) {
  const headers = new Headers(init.headers || {});
  const token = typeof window === "undefined" ? null : window.sessionStorage.getItem(TOKEN_KEY);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const method = (init.method || "GET").toUpperCase();
  return fetch(input, {
    ...init,
    ...(method === "GET" ? { cache: "no-store" } : {}),
    headers,
  });
}

export function getTabRole() {
  return typeof window === "undefined" ? null : window.sessionStorage.getItem(ROLE_KEY);
}

export function clearTabSession() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(TOKEN_KEY);
  window.sessionStorage.removeItem(ROLE_KEY);
}

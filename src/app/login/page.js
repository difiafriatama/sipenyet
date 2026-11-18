"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UtensilsCrossed, Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function login(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      router.push(data.user.role === "ADMIN" ? "/admin" : "/dapur");
    } catch (error) { setError(error.message); }
    finally { setLoading(false); }
  }

  return (
    <main className="login-page">
      <section className="login-brand">
        <div className="brand-mark large"><UtensilsCrossed size={34} /></div>
        <h1>SIPENYET</h1>
        <p>Sistem Informasi Pemesanan Ayam Penyet Barokah Bude Yani</p>
      </section>
      <section className="login-form-wrap">
        <form className="login-form" onSubmit={login}>
          <span className="eyebrow">Portal Internal</span>
          <h2>Masuk ke akun</h2>
          <p>Kelola pesanan dan operasional warung</p>
          <label>Email<input name="email" type="email" defaultValue="admin@sipenyet.id" required /></label>
          <label>Password<div className="password-input"><input name="password" type={showPassword ? "text" : "password"} defaultValue="admin123" required /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
          {error && <p className="form-error">{error}</p>}
          <button className="primary-button" disabled={loading}>{loading ? "Memproses..." : "Masuk"}</button>
          <div className="demo-accounts"><b>Akun demo:</b><span>Admin: admin@sipenyet.id / admin123</span><span>Dapur: dapur@sipenyet.id / dapur123</span></div>
        </form>
      </section>
    </main>
  );
}

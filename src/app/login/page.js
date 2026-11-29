"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";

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
      if (!data.token) throw new Error("Sesi login tidak berhasil dibuat.");
      sessionStorage.setItem("sipenyet_session", data.token);
      sessionStorage.setItem("sipenyet_role", data.user.role);
      router.push(data.user.role === "ADMIN" ? "/admin" : "/dapur");
    } catch (error) { setError(error.message); }
    finally { setLoading(false); }
  }

  return (
    <main className="login-page">
      <section className="login-brand">
        <div className="brand-mark large"><img src="/sipenyet-logo.webp" alt="Logo SIPENYET" /></div>
        <h1>SIPENYET</h1>
        <p>Sistem Informasi Pemesanan dan Pengelolaan Pesanan<br />Ayam Penyet Barokah Bude Yani</p>
      </section>
      <section className="login-form-wrap">
        <form className="login-form" onSubmit={login}>
          <span className="eyebrow">Portal Internal</span>
          <h2>Masuk ke akun</h2>
          <p>Kelola pesanan dan operasional warung</p>
          <label>Email<input name="email" type="email" placeholder="Masukkan email" required /></label>
          <label>Password<div className="password-input"><input name="password" type={showPassword ? "text" : "password"} placeholder="Masukkan password" required /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
          {error && <p className="form-error">{error}</p>}
          <button className="primary-button" disabled={loading}>{loading ? "Memproses..." : "Masuk"}</button>
          <button type="button" className="customer-link" onClick={() => router.push("/customers")}>Halaman Pemesanan Pelanggan</button>
        </form>
      </section>
    </main>
  );
}

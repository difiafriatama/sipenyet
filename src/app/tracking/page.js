"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, ArrowLeft } from "lucide-react";

export default function TrackingPage() {
  const router = useRouter();
  const [number, setNumber] = useState("");
  const [token, setToken] = useState("");

  function track(event) {
    event.preventDefault();
    if (number.trim() && token.trim()) router.push(`/pesanan/${encodeURIComponent(number.trim())}?token=${encodeURIComponent(token.trim())}`);
  }

  return (
    <main className="login-page">
      <section className="login-brand"><div className="brand-mark large"><img src="/sipenyet-logo.webp" alt="Logo SIPENYET" /></div><h1>SIPENYET</h1><p>Pelacakan pesanan pelanggan</p></section>
      <section className="login-form-wrap">
        <form className="login-form" onSubmit={track}>
          <span className="eyebrow">Lacak Pesanan</span>
          <h2>Masukkan nomor pesanan</h2>
          <p>Contoh: SP-2601</p>
          <label>Nomor Pesanan<input value={number} onChange={(event) => setNumber(event.target.value)} placeholder="SP-..." required /></label>
          <label>Token Pelacakan<input value={token} onChange={(event) => setToken(event.target.value)} placeholder="Kode unik dari informasi pesanan" required /></label>
          <button className="primary-button"><Search size={18} /> Lacak Pesanan</button>
          <button type="button" className="primary-button" style={{ background: "white", color: "#241c1a", border: "1px solid #ece5df", marginTop: 8 }} onClick={() => router.push("/customers")}><ArrowLeft size={18} /> Kembali ke Menu</button>
        </form>
      </section>
    </main>
  );
}

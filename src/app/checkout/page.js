"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Minus, Plus, Trash2, Banknote, QrCode, CheckCircle2 } from "lucide-react";

export default function CheckoutPage() {
  const router = useRouter();
  const [cart, setCart] = useState(() => {
    if (typeof window === "undefined") return {};
    try { return JSON.parse(localStorage.getItem("sipenyet_cart") || "{}"); } catch { return {}; }
  });
  const [service, setService] = useState("DINE_IN");
  const [table, setTable] = useState("");
  const [note, setNote] = useState("");
  const [payment, setPayment] = useState("Tunai");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");


  const items = Object.values(cart).filter((item) => item.quantity > 0);
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  function updateQuantity(id, delta) {
    setCart((current) => {
      const next = { ...current };
      const quantity = (next[id]?.quantity || 0) + delta;
      if (quantity <= 0) delete next[id];
      else next[id] = { ...next[id], quantity };
      localStorage.setItem("sipenyet_cart", JSON.stringify(next));
      return next;
    });
  }

  async function submitOrder() {
    setError("");
    if (service === "DINE_IN" && !table.trim()) return setError("Nomor meja wajib diisi.");
    if (!items.length) return setError("Keranjang masih kosong.");
    setLoading(true);
    try {
      const idempotencyKey = JSON.stringify({ items: items.map((item) => [item.id, item.quantity]), service, table, note, payment });
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Idempotency-Key": idempotencyKey },
        body: JSON.stringify({
          items: items.map((item) => ({ menuId: item.id, quantity: item.quantity })),
          serviceType: service,
          tableNumber: table,
          note,
          paymentMethod: payment,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      localStorage.removeItem("sipenyet_cart");
      router.push(`/pesanan/${data.order.number}?token=${encodeURIComponent(data.order.trackingToken)}`);
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="checkout-shell">
      <header className="simple-header"><button onClick={() => router.push("/")}><ArrowLeft size={20} /></button><h1>Checkout</h1><span /></header>
      <div className="checkout-layout">
        <section className="checkout-main">
          <div className="form-section">
            <div className="section-heading"><span>1</span><h2>Jenis pesanan</h2></div>
            <div className="service-options">
              <button className={service === "DINE_IN" ? "selected" : ""} onClick={() => setService("DINE_IN")}><span>🍽️</span><div><strong>Dine-in</strong><small>Makan di tempat</small></div>{service === "DINE_IN" && <CheckCircle2 size={18} />}</button>
              <button className={service === "TAKEAWAY" ? "selected" : ""} onClick={() => setService("TAKEAWAY")}><span>🥡</span><div><strong>Takeaway</strong><small>Bawa pulang</small></div>{service === "TAKEAWAY" && <CheckCircle2 size={18} />}</button>
            </div>
            {service === "DINE_IN" && <label className="field-label">Nomor meja<input value={table} onChange={(event) => setTable(event.target.value)} placeholder="Contoh: 12" /></label>}
          </div>

          <div className="form-section">
            <div className="section-heading"><span>2</span><h2>Pesanan Anda</h2></div>
            {items.length ? items.map((item) => (
              <div className="checkout-item" key={item.id}>
                <div className="item-emoji">{item.emoji}</div>
                <div className="item-detail"><strong>{item.name}</strong><small>Rp{item.price.toLocaleString("id-ID")}</small></div>
                <div className="quantity-control">
                  <button onClick={() => updateQuantity(item.id, -1)}>{item.quantity === 1 ? <Trash2 size={14} /> : <Minus size={14} />}</button>
                  <span>{item.quantity}</span>
                  <button onClick={() => updateQuantity(item.id, 1)}><Plus size={14} /></button>
                </div>
              </div>
            )) : <div className="empty-state">Keranjang masih kosong.</div>}
          </div>

          <div className="form-section">
            <div className="section-heading"><span>3</span><h2>Catatan pesanan</h2></div>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Contoh: tidak pedas, sambal dipisah..." />
          </div>

          <div className="form-section">
            <div className="section-heading"><span>4</span><h2>Metode pembayaran</h2></div>
            <div className="payment-options">
              <button className={payment === "Tunai" ? "selected" : ""} onClick={() => setPayment("Tunai")}><Banknote size={22} /><div><strong>Tunai</strong><small>Bayar di kasir</small></div>{payment === "Tunai" && <CheckCircle2 size={18} />}</button>
              <button className={payment === "QRIS" ? "selected" : ""} onClick={() => setPayment("QRIS")}><QrCode size={22} /><div><strong>QRIS</strong><small>Scan dengan aplikasi bank</small></div>{payment === "QRIS" && <CheckCircle2 size={18} />}</button>
            </div>
          </div>
        </section>

        <aside className="order-summary">
          <h2>Ringkasan Pesanan</h2>
          <div className="summary-lines">{items.map((item) => <div key={item.id}><span>{item.quantity}x {item.name}</span><strong>Rp{(item.quantity * item.price).toLocaleString("id-ID")}</strong></div>)}</div>
          <div className="summary-total"><span>Total</span><strong>Rp{total.toLocaleString("id-ID")}</strong></div>
          {error && <p className="form-error">{error}</p>}
          <button className="primary-button" onClick={submitOrder} disabled={loading}>{loading ? "Memproses..." : "Buat Pesanan"}</button>
        </aside>
      </div>
    </main>
  );
}

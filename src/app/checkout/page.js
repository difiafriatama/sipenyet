"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Minus, Plus, Trash2, Banknote, QrCode, CheckCircle2, Info, Clock3, CircleX, X } from "lucide-react";
import { useCart } from "@/lib/cart-store";

export default function CheckoutPage() {
  const router = useRouter();
  const [cart, setCart] = useCart();
  const [service, setService] = useState("DINE_IN");
  const [table, setTable] = useState("");
  const [note, setNote] = useState("");
  const [payment, setPayment] = useState("Tunai");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [qris, setQris] = useState(null);
  const idempotencyKeyRef = useRef(null);
  const pendingOrderRef = useRef(null);

  const items = Object.values(cart).filter((item) => item.quantity > 0);
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  function updateQuantity(id, delta) {
    const next = { ...cart };
    const quantity = (next[id]?.quantity || 0) + delta;
    if (quantity <= 0) delete next[id];
    else next[id] = { ...next[id], quantity };
    setCart(next);
  }

  function returnToMenu() {
    router.push("/customers");
  }

  function reorderAfterPaymentFailure() {
    if (qris?.items) {
      setCart(Object.fromEntries(qris.items.map((item) => [item.id, item])));
    }
    pendingOrderRef.current = null;
    idempotencyKeyRef.current = null;
    setPayment("QRIS");
    setQris(null);
  }

  async function submitOrder() {
    setError("");
    if (service === "DINE_IN" && !table.trim()) return setError("Nomor meja wajib diisi.");
    if (!items.length && !pendingOrderRef.current) return setError("Keranjang masih kosong.");
    setLoading(true);
    try {
      let order = pendingOrderRef.current;
      if (!order) {
        if (!idempotencyKeyRef.current) idempotencyKeyRef.current = window.crypto.randomUUID();
        const response = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Idempotency-Key": idempotencyKeyRef.current },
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
        idempotencyKeyRef.current = null;
        order = {
          id: data.order.id,
          number: data.order.number,
          token: data.order.trackingToken,
          amount: data.order.payment.amount,
          paymentMethod: payment,
          table: service === "DINE_IN" ? table.trim() : "",
        };
      }
      if (order.paymentMethod && order.paymentMethod !== payment) {
        throw new Error("Metode pembayaran pesanan yang sudah dibuat tidak dapat diubah. Selesaikan QRIS atau gunakan tombol coba lagi.");
      }

      if (payment !== "QRIS") {
        setCart({});
        router.push(`/pesanan/${order.number}?token=${encodeURIComponent(order.token)}`);
        return;
      }

      pendingOrderRef.current = order;
      let qrisResponse = null;
      try {
        qrisResponse = await fetch("/api/payment/qris", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Tracking-Token": order.token },
          body: JSON.stringify({ orderId: order.id, amount: order.amount }),
        });
      } catch {
        qrisResponse = null;
      }
      const qrisData = qrisResponse ? await qrisResponse.json().catch(() => ({})) : {};
      if (!qrisResponse || !qrisResponse.ok) {
        console.error("[QRIS] gagal membuat pembayaran:", qrisData);
        setQris({
          status: "ERROR",
          error: qrisData.error || "Gagal menghubungi server pembayaran",
          number: order.number,
          token: order.token,
          table: order.table,
          items,
        });
        return;
      }
      setCart({});
      pendingOrderRef.current = null;
      setQris({ ...qrisData, number: order.number, token: order.token, table: order.table, items, status: "PENDING" });
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!qris || qris.status !== "PENDING") return;
    const timer = setInterval(async () => {
      try {
        const response = await fetch(`/api/payment/status/${encodeURIComponent(qris.partnerReferenceNo)}?token=${encodeURIComponent(qris.token)}`, { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (["PAID", "FAILED", "EXPIRED", "REFUNDED"].includes(data.status)) {
          setQris((current) => (current ? { ...current, status: data.status } : current));
        }
      } catch {
        // kegagalan polling sementara diabaikan; interval berikutnya mencoba lagi
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [qris]);

  async function simulateQrisPaid() {
    if (!qris) return;
    try {
      const response = await fetch("/api/payments/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId: qris.referenceNo, status: "paid" }),
      });
      const data = await response.json();
      if (!response.ok) return setError(data.error);
      setQris((current) => (current ? { ...current, status: "PAID" } : current));
    } catch (error) {
      setError(error.message || "Gagal memperbarui status pembayaran.");
    }
  }

  const isTerminalQris = ["FAILED", "EXPIRED", "REFUNDED"].includes(qris?.status);

  return (
    <main className="checkout-shell">
      <header className="simple-header"><button onClick={returnToMenu}><ArrowLeft size={20} /></button><h1>Checkout</h1><span /></header>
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
                <div className="item-emoji">
                  <span aria-hidden="true">{item.emoji || "🍽️"}</span>
                  {item.image && (
                    <img
                      src={item.image}
                      alt={item.name}
                      loading="lazy"
                      decoding="async"
                      onError={(event) => { event.currentTarget.hidden = true; }}
                    />
                  )}
                </div>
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
            {payment === "Tunai" && (
              <div className="cash-payment-notice" role="status" aria-live="polite">
                <span><Info size={14} /></span>
                <div>
                  <strong>Pemberitahuan Pembayaran Tunai</strong>
                  <p>Setelah menekan <b>Buat Pesanan</b>, silakan langsung menuju kasir dan tunjukkan nomor pesanan Anda. <b>Pesanan akan diproses oleh dapur setelah pembayaran dikonfirmasi oleh kasir.</b></p>
                </div>
              </div>
            )}
          </div>
        </section>

        <aside className="order-summary">
          <h2>Ringkasan Pesanan</h2>
          <div className="summary-lines">{items.map((item) => <div key={item.id}><span>{item.quantity}x {item.name}</span><strong>Rp{(item.quantity * item.price).toLocaleString("id-ID")}</strong></div>)}</div>
          <div className="summary-total"><span>Total</span><strong>Rp{total.toLocaleString("id-ID")}</strong></div>
          {error && <p className="form-error">{error}</p>}
          <button className="primary-button" onClick={submitOrder} disabled={loading}>{loading ? "Memproses..." : payment === "QRIS" ? "Bayar dengan QRIS" : "Buat Pesanan"}</button>
        </aside>
      </div>

      {qris && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className={`qris-payment-card${isTerminalQris ? " terminal" : ""}`}>
            <div className="qris-card-heading">
              <div className="qris-brand"><QrCode size={16} /> QRIS</div>
              <button className="qris-dismiss" type="button" aria-label="Tutup" onClick={() => setQris(null)}><X size={16} /></button>
            </div>
            <h2 className={isTerminalQris ? "qris-terminal-title" : ""}>{qris.status === "PAID" ? "Pembayaran Berhasil" : qris.status === "ERROR" || qris.status === "FAILED" ? "Pembayaran Gagal" : qris.status === "EXPIRED" ? "QRIS Kedaluwarsa" : qris.status === "REFUNDED" ? "Pembayaran Dikembalikan" : qris.paymentUrl ? "Pembayaran QRIS DOKU" : "Scan QRIS untuk Membayar"}</h2>
            <p className="qris-sub">Pesanan #{qris.number}{qris.table ? ` · Meja ${qris.table}` : ""}</p>

            {qris.status === "PENDING" && (
              <>
                <div className="qris-amount">Rp{Number(qris.amount).toLocaleString("id-ID")}</div>
                <div className="qris-qr-box">
                  <QRCodeSVG value={qris.paymentUrl || qris.qrContent} size={240} level="M" />
                </div>
                <p className="qris-meta">
                  {qris.paymentUrl
                    ? "Scan QR untuk membuka halaman pembayaran DOKU (VA / e-Wallet)"
                    : qris.mode === "BETA"
                      ? "QR uji coba (bukan DOKU), tidak bisa discan vendor"
                      : "Scan dengan aplikasi bank atau e-wallet apa pun"}
                </p>
                {qris.expiresAt && (
                  <p className="qris-expiry">
                    Batas pembayaran {new Date(qris.expiresAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })} WIB
                  </p>
                )}
                {qris.mode === "BETA" && (
                  <div className="beta-actions" style={{ justifyContent: "center" }}>
                    <button type="button" onClick={simulateQrisPaid}>Simulasi Dibayar</button>
                  </div>
                )}
                {qris.paymentUrl && (
                  <a className="qris-fallback" href={qris.paymentUrl} target="_blank" rel="noopener noreferrer">Buka Halaman Pembayaran DOKU</a>
                )}
                <div className="qris-status">Menunggu Pembayaran</div>
              </>
            )}
            {qris.status === "ERROR" && (
              <>
                <p className="form-error" style={{ margin: "14px 0", textAlign: "left" }}>{qris.error}</p>
                <button className="primary-button" onClick={submitOrder} disabled={loading}>{loading ? "Memproses..." : "Coba Lagi"}</button>
              </>
            )}
            {qris.status === "PAID" && (
              <div className="qris-status paid">Pembayaran diterima. Terima kasih!</div>
            )}
            {isTerminalQris && (
              <>
                <div className="qris-outcome-icon">
                  {qris.status === "EXPIRED" ? <Clock3 size={28} /> : <CircleX size={28} />}
                </div>
                <div className="qris-alert" role="alert">
                  {qris.status === "EXPIRED"
                    ? "Waktu pembayaran telah habis. Pesanan dibatalkan dan stok dikembalikan."
                    : qris.status === "REFUNDED"
                      ? "Pembayaran telah dikembalikan. Buat pesanan baru bila masih ingin memesan."
                      : "Pembayaran gagal. Pesanan dibatalkan dan stok dikembalikan."}
                </div>
                <button className="qris-retry" onClick={reorderAfterPaymentFailure}>Coba Lagi</button>
                <button className="qris-close" onClick={() => setQris(null)}>Tutup</button>
              </>
            )}

            {!isTerminalQris && (
              <button className="qris-close" onClick={() => {
                if (qris.status === "PAID") router.push(`/pesanan/${qris.number}?token=${encodeURIComponent(qris.token)}`);
                else setQris(null);
              }}>
                {qris.status === "PAID" ? "Lihat Status Pesanan" : "Tutup"}
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

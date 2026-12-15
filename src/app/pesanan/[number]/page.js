"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Clock3, ChefHat, CreditCard, Utensils } from "lucide-react";

function OrderStatusContent() {
  const { number } = useParams();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const router = useRouter();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  async function simulatePayment(status) {
    if (!order?.payment?.transactionId) return;
    try {
      const response = await fetch("/api/payments/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId: order.payment.transactionId, status }),
      });
      const data = await response.json();
      if (!response.ok) return setError(data.error);
      setOrder(data.order);
    } catch (error) {
      setError(error.message || "Gagal memperbarui status pembayaran.");
    }
  }

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/orders/${number}?token=${encodeURIComponent(token || "")}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setOrder(data.order);
      setError("");
    } catch (error) { setError(error.message); }
  }, [number, token]);

  useEffect(() => {
    const timerLoad = window.setTimeout(load, 0);
    const timer = setInterval(load, 5000);
    return () => { window.clearTimeout(timerLoad); clearInterval(timer); };
  }, [load]);

  if (error) return <main className="status-page"><div className="empty-state">{error}</div></main>;
  if (!order) return <main className="status-page"><div className="loading">Memuat pesanan...</div></main>;

  const awaitingCashConfirmation = order.payment.method === "Tunai"
    && order.payment.status !== "DIBAYAR"
    && order.status === "DITERIMA";
  const statusIndex = awaitingCashConfirmation ? -1 : ["DITERIMA", "DIPROSES", "SELESAI"].indexOf(order.status);
  const total = order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const statusLabel = awaitingCashConfirmation
    ? "Menunggu Konfirmasi Tunai"
    : { DITERIMA: "Pesanan Diterima", DIPROSES: "Sedang Dimasak", SELESAI: "Pesanan Selesai", DIBATALKAN: "Pesanan Dibatalkan" }[order.status] || "Status Pesanan";

  return (
    <main className="status-page">
      <header className="simple-header"><button onClick={() => router.push("/customers")}><ArrowLeft size={20} /></button><h1>Status Pesanan</h1><span /></header>
      <div className="status-card">
        <div className={`status-icon ${order.status.toLowerCase()}`}>{order.status === "SELESAI" ? <Check /> : order.status === "DIPROSES" ? <ChefHat /> : <Clock3 />}</div>
        <span className="order-number">Pesanan #{order.number}</span>
        <h2>{statusLabel}</h2>
        <p>{awaitingCashConfirmation
          ? "Pesanan akan diteruskan ke dapur setelah pembayaran tunai dikonfirmasi."
          : order.status === "SELESAI"
          ? "Pesanan sudah siap. Silakan ambil atau nikmati di meja."
          : order.status === "DIBATALKAN"
            ? order.cancellationReason || "Pesanan dibatalkan."
            : order.payment.status === "GAGAL"
              ? "Pembayaran gagal. Pesanan dibatalkan dan stok dikembalikan."
              : order.payment.status === "KEDALUWARSA"
                ? "Waktu pembayaran habis. Pesanan dibatalkan dan stok dikembalikan."
                : "Pembaruan status ditampilkan otomatis."}</p>

        {order.status !== "DIBATALKAN" && (
          <div className="status-timeline">
            {[["Diterima", "DITERIMA"], ["Diproses", "DIPROSES"], ["Selesai", "SELESAI"]].map(([label, value], index) => (
              <div className={index <= statusIndex ? "done" : ""} key={value}>
                <span>{index <= statusIndex ? <Check size={14} /> : index + 1}</span>
                <small>{label}</small>
              </div>
            ))}
          </div>
        )}

        <div className="status-details">
          <div><span><Utensils size={16} /> Jenis layanan</span><strong>{order.serviceType === "DINE_IN" ? `Dine-in · Meja ${order.tableNumber}` : "Takeaway"}</strong></div>
          <div><span><CreditCard size={16} /> Pembayaran</span><strong>{order.payment.method} · {order.payment.status.replaceAll("_", " ")}</strong></div>
        </div>

        {order.payment.method === "QRIS" && order.payment.status === "MENUNGGU" && (
          <div className="qris-panel">
            <div>
              <strong>Menunggu pembayaran</strong>
              <p>Status diperbarui otomatis setelah DOKU mengonfirmasi pembayaran.</p>
            </div>
            {order.payment.paymentUrl ? (
              <a className="qris-fallback" style={{ maxWidth: 240 }} href={order.payment.paymentUrl} target="_blank" rel="noopener noreferrer">Buka Halaman Pembayaran DOKU</a>
            ) : order.payment.mode === "BETA" ? (
              <div className="beta-actions">
                <button type="button" onClick={() => simulatePayment("paid")}>Simulasi Dibayar</button>
                <button type="button" onClick={() => simulatePayment("failed")}>Simulasi Gagal</button>
              </div>
            ) : (
              <p>Pautan pembayaran tidak tersedia. Silakan hubungi kasir sebelum melakukan pembayaran.</p>
            )}
          </div>
        )}

        <div className="status-items">
          {order.items.map((item) => <div key={item.menuId}><span>{item.quantity}x {item.name}</span><strong>Rp{(item.quantity * item.unitPrice).toLocaleString("id-ID")}</strong></div>)}
          <div className="status-total"><span>Total</span><strong>Rp{total.toLocaleString("id-ID")}</strong></div>
        </div>
        {order.note && <div className="order-note"><span>Catatan</span><p>{order.note}</p></div>}
        {order.payment.status === "DIBAYAR" && (
          <button
            className="receipt-link"
            type="button"
            onClick={() => router.push(`/struk/${order.number}?token=${encodeURIComponent(token || "")}`)}
          >
            Lihat Struk Digital
          </button>
        )}
      </div>
    </main>
  );
}

export default function OrderStatusPage() {
  return (
    <Suspense fallback={<main className="status-page"><div className="loading">Memuat pesanan...</div></main>}>
      <OrderStatusContent />
    </Suspense>
  );
}

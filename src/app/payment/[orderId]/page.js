"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, CreditCard } from "lucide-react";

function PaymentContent() {
  const { orderId } = useParams();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const router = useRouter();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/orders/${orderId}?token=${encodeURIComponent(token || "")}`, { cache: "no-store" })
      .then(async (response) => response.ok ? setOrder((await response.json()).order) : null);
  }, [orderId, token]);

  if (!order) return <main className="status-page"><div className="loading">Memuat pembayaran...</div></main>;

  async function simulatePayment(status) {
    const response = await fetch("/api/payments/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transactionId: order.payment.transactionId, status }),
    });
    const data = await response.json();
    if (!response.ok) return setError(data.error);
    setOrder(data.order);
  }

  return (
    <main className="status-page">
      <header className="simple-header"><button onClick={() => router.push(`/pesanan/${order.number}?token=${encodeURIComponent(token || "")}`)}><ArrowLeft size={20} /></button><h1>Pembayaran</h1><span /></header>
      <section className="status-card">
        <CreditCard size={34} />
        <h2>{order.number}</h2>
        {order.payment.method === "QRIS" ? (
          <div className="qris-panel">
            <QRCodeSVG value={order.payment.qrContent || `sipenyet://qris/${order.number}`} size={180} />
            <div><strong>Pembayaran QRIS</strong><p>Status: {order.payment.status.replaceAll("_", " ")}</p><small>QR ini menunggu verifikasi webhook payment gateway.</small></div>
            {order.payment.status === "MENUNGGU" && (
              <div className="beta-actions">
                <button type="button" onClick={() => simulatePayment("paid")}>Simulasi Dibayar</button>
                <button type="button" onClick={() => simulatePayment("failed")}>Simulasi Gagal</button>
              </div>
            )}
          </div>
        ) : (
          <div className="status-details"><div><span>Metode</span><strong>Tunai</strong></div><div><span>Status</span><strong>{order.payment.status.replaceAll("_", " ")}</strong></div></div>
        )}
        <div className="summary-total"><span>Total</span><strong>Rp{order.payment.amount.toLocaleString("id-ID")}</strong></div>
        {error && <p className="form-error">{error}</p>}
      </section>
    </main>
  );
}

export default function PaymentPage() {
  return <Suspense fallback={<main className="status-page"><div className="loading">Memuat pembayaran...</div></main>}><PaymentContent /></Suspense>;
}

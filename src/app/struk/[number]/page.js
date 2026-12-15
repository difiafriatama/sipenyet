"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { ArrowLeft, BadgeCheck } from "lucide-react";

function formatReceiptDate(value, options) {
  return new Intl.DateTimeFormat("id-ID", { ...options, timeZone: "Asia/Jakarta" }).format(new Date(value));
}

function makeInvoiceNumber(order) {
  const date = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "Asia/Jakarta",
    }).formatToParts(new Date(order.createdAt)).map(({ type, value }) => [type, value]),
  );
  return `INV-${date.year}${date.month}${date.day}-${String(order.number).split("-").pop()}`;
}

function ReceiptContent() {
  const { number } = useParams();
  const token = useSearchParams().get("token");
  const router = useRouter();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/orders/${encodeURIComponent(number)}?token=${encodeURIComponent(token || "")}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Struk tidak dapat dimuat.");
        if (active) setOrder(data.order);
      })
      .catch((fetchError) => {
        if (active) setError(fetchError.message);
      });
    return () => { active = false; };
  }, [number, token]);

  if (error) return <main className="status-page"><div className="empty-state">{error}</div></main>;
  if (!order) return <main className="status-page"><div className="loading">Memuat struk...</div></main>;

  const paid = order.payment.status === "DIBAYAR";
  const subtotal = order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const total = Number(order.payment.amount);
  const serviceFee = Math.max(0, total - subtotal);
  const service = order.serviceType === "DINE_IN" ? `Dine-in · Meja ${order.tableNumber}` : "Takeaway";
  const paymentMethod = order.payment.method === "QRIS"
    ? `QRIS (${order.payment.mode === "BETA" ? "Simulasi" : "DOKU"})`
    : "Tunai";
  const paidAt = order.payment.transactionUpdatedAt;
  const orderUrl = `/pesanan/${order.number}?token=${encodeURIComponent(token || "")}`;

  return (
    <main className="receipt-page">
      <header className="simple-header receipt-header">
        <button type="button" aria-label="Kembali ke status pesanan" onClick={() => router.push(orderUrl)}><ArrowLeft size={20} /></button>
        <h1>Struk Digital</h1>
        <span />
      </header>
      <div className="receipt-shell">
        {!paid ? (
          <section className="receipt-unavailable">
            <h2>Struk belum tersedia</h2>
            <p>Struk digital akan tersedia setelah pembayaran dikonfirmasi.</p>
            <button type="button" className="receipt-primary" onClick={() => router.push(orderUrl)}>Lihat Status Pesanan</button>
          </section>
        ) : (
          <>
            <article className="receipt-card">
              <div className="receipt-brand">
                <Image src="/sipenyet-logo.webp" alt="Logo Sipenyet" width={42} height={42} />
                <div>
                  <strong>SIPENYET</strong>
                  <span>Ayam Penyet Barokah</span>
                  <span>{service}</span>
                </div>
                <span className="receipt-paid"><BadgeCheck size={14} /> LUNAS</span>
              </div>

              <div className="receipt-details">
                <div><span>No. Struk</span><strong>{makeInvoiceNumber(order)}</strong></div>
                <div><span>No. Pesanan</span><strong className="receipt-order-number">#{order.number}</strong></div>
                <div><span>Tanggal Dibuat</span><strong>{formatReceiptDate(order.createdAt, { weekday: "long", day: "2-digit", month: "short", year: "numeric" })}</strong></div>
                <div><span>Jam Pemesanan</span><strong>{formatReceiptDate(order.createdAt, { hour: "2-digit", minute: "2-digit", second: "2-digit" })} WIB</strong></div>
                <div><span>Jenis Layanan</span><strong>{service}</strong></div>
                <div><span>Metode Bayar</span><strong>{paymentMethod}</strong></div>
              </div>

              <section className="receipt-items">
                <h2>Rincian Pesanan</h2>
                {order.items.map((item) => (
                  <div className="receipt-item" key={item.menuId}>
                    <div><strong>{item.name}</strong><span>{item.quantity} x Rp{item.unitPrice.toLocaleString("id-ID")}</span></div>
                    <strong>Rp{(item.quantity * item.unitPrice).toLocaleString("id-ID")}</strong>
                  </div>
                ))}
              </section>

              <div className="receipt-totals">
                <div><span>Subtotal ({order.items.reduce((sum, item) => sum + item.quantity, 0)} item)</span><strong>Rp{subtotal.toLocaleString("id-ID")}</strong></div>
                <div><span>Biaya Layanan</span><strong>Rp{serviceFee.toLocaleString("id-ID")}</strong></div>
                <div className="receipt-total"><span>Total Bayar</span><strong>Rp{total.toLocaleString("id-ID")}</strong></div>
              </div>

              <div className="receipt-verification">
                <span><BadgeCheck size={15} /> Pembayaran terverifikasi</span>
                <strong>
                  {paidAt
                    ? `${formatReceiptDate(paidAt, { hour: "2-digit", minute: "2-digit", second: "2-digit" })} WIB`
                    : "Dikonfirmasi oleh kasir"}
                </strong>
              </div>
              <footer className="receipt-thanks">
                <strong>Terima kasih telah memesan di Sipenyet!</strong>
                <span>Struk digital ini sah sebagai bukti pembayaran resmi.</span>
              </footer>
            </article>
            <div className="receipt-actions">
              <button type="button" onClick={() => router.push(orderUrl)}>Lihat Status Pesanan</button>
              <button type="button" className="receipt-primary" onClick={() => router.push("/customers")}>Pesan Lagi</button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

export default function ReceiptPage() {
  return (
    <Suspense fallback={<main className="status-page"><div className="loading">Memuat struk...</div></main>}>
      <ReceiptContent />
    </Suspense>
  );
}

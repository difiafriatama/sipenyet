"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Minus, Plus, ShoppingBag } from "lucide-react";

function MenuDetailContent() {
  const { id } = useParams();
  const router = useRouter();
  const [menu, setMenu] = useState(null);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    fetch(`/api/menus/${id}`, { cache: "no-store" }).then(async (response) => {
      const data = await response.json();
      if (response.ok) setMenu(data.menu);
    });
  }, [id]);

  function addToCart() {
    if (!menu?.available) return;
    let cart = {};
    try { cart = JSON.parse(localStorage.getItem("sipenyet_cart") || "{}"); } catch {}
    cart[menu.id] = { ...menu, quantity: (cart[menu.id]?.quantity || 0) + quantity };
    localStorage.setItem("sipenyet_cart", JSON.stringify(cart));
    router.push("/cart");
  }

  if (!menu) return <main className="status-page"><div className="loading">Memuat menu...</div></main>;

  return (
    <main className="status-page">
      <header className="simple-header"><button onClick={() => router.push("/menu")}><ArrowLeft size={20} /></button><h1>Detail Menu</h1><span /></header>
      <section className="status-card menu-detail-card">
        <div className="menu-detail-emoji">{menu.image ? <img src={menu.image} alt={menu.name} /> : menu.emoji}</div>
        <span className="order-number">{menu.category}</span>
        <h2>{menu.name}</h2>
        <p>{menu.description}</p>
        <strong className="detail-price">Rp{menu.price.toLocaleString("id-ID")}</strong>
        {menu.available ? (
          <>
            <div className="quantity-control detail-quantity"><button onClick={() => setQuantity((value) => Math.max(1, value - 1))}><Minus size={16} /></button><span>{quantity}</span><button onClick={() => setQuantity((value) => value + 1)}><Plus size={16} /></button></div>
            <button className="primary-button" onClick={addToCart}><ShoppingBag size={18} /> Tambah ke Keranjang</button>
          </>
        ) : <p className="form-error">Menu sedang tidak tersedia.</p>}
      </section>
    </main>
  );
}

export default function MenuDetailPage() {
  return <Suspense fallback={<main className="status-page"><div className="loading">Memuat menu...</div></main>}><MenuDetailContent /></Suspense>;
}

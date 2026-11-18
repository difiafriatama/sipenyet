"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, ShoppingBag, Plus, Minus, ChevronRight, UtensilsCrossed } from "lucide-react";
export default function Home() {
  const router = useRouter();
  const [menus, setMenus] = useState([]);
  const [activeCategory, setActiveCategory] = useState("Semua");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState(() => {
    if (typeof window === "undefined") return {};
    try { return JSON.parse(localStorage.getItem("sipenyet_cart") || "{}"); } catch { return {}; }
  });

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/menus", { cache: "no-store" });
        const data = await response.json();
        setMenus((data.menus || []).map((menu) => ({ ...menu, emoji: "🍽️" })));
      } catch {}
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    localStorage.setItem("sipenyet_cart", JSON.stringify(cart));
  }, [cart]);

  const categories = ["Semua", ...new Set(menus.map((menu) => menu.category))];
  const filtered = menus.filter((menu) =>
    (activeCategory === "Semua" || menu.category === activeCategory) &&
    menu.name.toLowerCase().includes(search.toLowerCase())
  );
  const cartItems = Object.values(cart).filter((item) => item.quantity > 0);
  const total = useMemo(() => cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0), [cartItems]);

  function changeQuantity(menu, delta) {
    setCart((current) => {
      const quantity = (current[menu.id]?.quantity || 0) + delta;
      if (quantity <= 0) {
        const next = { ...current };
        delete next[menu.id];
        return next;
      }
      return { ...current, [menu.id]: { ...menu, quantity } };
    });
  }

  return (
    <main className="customer-shell">
      <header className="customer-header">
        <div className="brand">
          <div className="brand-mark"><UtensilsCrossed size={22} /></div>
          <div><strong>SIPENYET</strong><span>Ayam Penyet Barokah</span></div>
        </div>
        <button className="icon-button" aria-label="Keranjang" onClick={() => router.push("/checkout")}>
          <ShoppingBag size={21} /><span>{cartItems.reduce((sum, item) => sum + item.quantity, 0)}</span>
        </button>
      </header>

      <section className="menu-hero">
        <div>
          <span className="eyebrow">Pesan langsung dari meja Anda</span>
          <h1>Pilih menu favoritmu</h1>
          <p>Rasa bintang lima, harga tetap bersahabat.</p>
        </div>
        <div className="hero-art" aria-hidden="true">🍗</div>
      </section>

      <div className="search-row">
        <div className="search-box"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari menu..." /></div>
      </div>

      <nav className="category-tabs" aria-label="Kategori menu">
        {categories.map((category) => (
          <button key={category} className={activeCategory === category ? "active" : ""} onClick={() => setActiveCategory(category)}>{category}</button>
        ))}
      </nav>

      <section className="menu-grid">
        {filtered.map((menu) => (
          <article className={`menu-card ${!menu.available ? "unavailable" : ""}`} key={menu.id}>
            <div className="menu-image"><span>{menu.emoji}</span>{!menu.available && <b>Habis</b>}</div>
            <div className="menu-info">
              <span className="menu-category">{menu.category}</span>
              <h2>{menu.name}</h2>
              <p>{menu.description}</p>
              <div className="menu-bottom">
                <strong>Rp{menu.price.toLocaleString("id-ID")}</strong>
                {menu.available && (
                  cart[menu.id]?.quantity ? (
                    <div className="quantity-control">
                      <button onClick={() => changeQuantity(menu, -1)} aria-label={`Kurangi ${menu.name}`}><Minus size={15} /></button>
                      <span>{cart[menu.id].quantity}</span>
                      <button onClick={() => changeQuantity(menu, 1)} aria-label={`Tambah ${menu.name}`}><Plus size={15} /></button>
                    </div>
                  ) : (
                    <button className="add-button" onClick={() => changeQuantity(menu, 1)} aria-label={`Tambah ${menu.name}`}><Plus size={18} /></button>
                  )
                )}
              </div>
            </div>
          </article>
        ))}
      </section>

      {cartItems.length > 0 && (
        <button className="cart-bar" onClick={() => router.push("/checkout")}>
          <div><span>{cartItems.reduce((sum, item) => sum + item.quantity, 0)} item</span><strong>Rp{total.toLocaleString("id-ID")}</strong></div>
          <div>Lihat Keranjang <ChevronRight size={18} /></div>
        </button>
      )}
    </main>
  );
}

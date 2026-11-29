"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, ShoppingBag, Plus, Minus, ChevronRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useCart } from "@/lib/cart-store";

gsap.registerPlugin(ScrollTrigger);

export default function Home() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [menus, setMenus] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null);
  const [menuError, setMenuError] = useState("");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useCart();

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/menus", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Menu gagal dimuat.");
        const nextMenus = (data.menus || []).map((menu) => ({ ...menu, emoji: "🍽️" }));
        const savedCategory = window.sessionStorage.getItem("sipenyet_customer_active_category");
        const nextCategory = savedCategory === "Semua" || nextMenus.some((menu) => menu.category === savedCategory)
          ? savedCategory || "Semua"
          : "Semua";
        setMenus(nextMenus);
        setActiveCategory(nextCategory);
        window.sessionStorage.setItem("sipenyet_customer_active_category", nextCategory);
        setMenuError("");
      } catch (error) {
        setMenuError(error.message || "Menu gagal dimuat.");
        setActiveCategory("Semua");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function selectCategory(category) {
    setActiveCategory(category);
    window.sessionStorage.setItem("sipenyet_customer_active_category", category);
  }

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const hero = document.querySelector(".menu-hero");
    const heroArt = hero?.querySelector(".hero-art");
    if (!heroArt) return;

    const parallax = gsap.to(heroArt, {
      y: -32,
      rotation: 3,
      ease: "none",
      scrollTrigger: {
        trigger: hero,
        start: "top top",
        end: "bottom top",
        scrub: true,
      },
    });

    return () => {
      parallax.scrollTrigger?.kill();
      parallax.kill();
    };
  }, []);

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
      let next;
      if (quantity <= 0) {
        next = { ...current };
        delete next[menu.id];
      } else {
        next = { ...current, [menu.id]: { ...menu, quantity } };
      }
      return next;
    });
  }

  function openCheckout() {
    router.push("/checkout");
  }

  return (
    <main className="customer-shell">
      <header className="customer-header">
        <div className="brand">
          <div className="brand-mark"><img src="/sipenyet-logo.webp" alt="Logo SIPENYET" /></div>
          <div><strong>SIPENYET</strong><span>Ayam Penyet Barokah</span></div>
        </div>
        <button className="icon-button" aria-label="Keranjang" onClick={openCheckout}>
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

      {activeCategory === null ? (
        <section className="menu-grid" role="status">Memuat menu...</section>
      ) : (
        <>
          <nav className="category-tabs" aria-label="Kategori menu">
            {categories.map((category) => (
              <button key={category} className={activeCategory === category ? "active" : ""} onClick={() => selectCategory(category)}>{category}</button>
            ))}
          </nav>

          <section className="menu-grid">
            {filtered.map((menu, index) => (
          <motion.article
            className={`menu-card ${!menu.available ? "unavailable" : ""}`}
            key={menu.id}
            layout
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: menu.available ? 1 : 0.72, y: 0 }}
            whileHover={reduceMotion ? undefined : {
              y: -5,
              scale: 1.02,
              boxShadow: "0 14px 30px rgba(70,48,40,.09)",
            }}
            transition={{ duration: 0.35, delay: Math.min(index * 0.06, 0.3), ease: "easeOut" }}
          >
            <div className="menu-image">{menu.image ? <img src={menu.image} alt={menu.name} loading="lazy" decoding="async" /> : <span>{menu.emoji}</span>}{!menu.available && <b>Habis</b>}</div>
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
          </motion.article>
            ))}
          </section>
        </>
      )}
      {menuError && <p role="alert">{menuError}</p>}

      {cartItems.length > 0 && (
        <button className="cart-bar" onClick={openCheckout}>
          <div><span>{cartItems.reduce((sum, item) => sum + item.quantity, 0)} item</span><strong>Rp{total.toLocaleString("id-ID")}</strong></div>
          <div>Lihat Keranjang <ChevronRight size={18} /></div>
        </button>
      )}
    </main>
  );
}

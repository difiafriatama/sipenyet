"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authFetch, clearTabSession, getTabRole } from "@/lib/client-auth";
import "./menu-dialog.css";
import {
  LayoutDashboard, ReceiptText, ChefHat, CreditCard, History, UtensilsCrossed,
  Package, WalletCards, BarChart3, CalendarCheck, ScrollText, Users,
  Settings, LogOut, Search, Bell, Plus, MoreHorizontal, Download, Printer,
  TrendingUp, ShoppingBag, CircleDollarSign, Clock3
} from "lucide-react";

const navItems = [
  ["Dashboard", LayoutDashboard], ["Pesanan", ReceiptText], ["Monitoring Dapur", ChefHat],
  ["Pembayaran", CreditCard], ["Riwayat Transaksi", History], ["Kelola Menu", UtensilsCrossed],
  ["Persediaan", Package], ["Biaya Operasional", WalletCards],
  ["Rekap Penjualan", BarChart3], ["Closing Harian", CalendarCheck], ["Audit Log", ScrollText],
  ["Kelola Pengguna", Users], ["Pengaturan Sistem", Settings],
];

const emptyMenuForm = {
  name: "",
  category: "",
  price: "",
  description: "",
  image: "",
  available: true,
};

export default function AdminPage() {
  const router = useRouter();
  const [orders, setOrders] = useState([]);
  const [menus, setMenus] = useState([]);
  const [operations, setOperations] = useState({});
  const [active, setActive] = useState("Dashboard");
  const [search, setSearch] = useState("");
  const [dropdown, setDropdown] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [menuDialog, setMenuDialog] = useState(null);
  const [menuForm, setMenuForm] = useState(emptyMenuForm);
  const [operationDialog, setOperationDialog] = useState(null);
  const [operationForm, setOperationForm] = useState({});
  const [savingOperation, setSavingOperation] = useState(false);
  const [notice, setNotice] = useState("");

  async function load() {
    const [orderRes, menuRes, operationRes] = await Promise.all([
      authFetch("/api/orders", { cache: "no-store" }),
      authFetch("/api/menus", { cache: "no-store" }),
      authFetch("/api/admin/operations", { cache: "no-store" }),
    ]);
    setOrders((await orderRes.json()).orders || []);
    setMenus((await menuRes.json()).menus || []);
    setOperations((await operationRes.json()).data || {});
  }

  useEffect(() => {
    if (getTabRole() !== "ADMIN") {
      router.replace("/login");
      return;
    }
    const start = window.setTimeout(load, 0);
    const timer = setInterval(load, 8000);
    return () => { window.clearTimeout(start); clearInterval(timer); };
  }, [router]);

  useEffect(() => {
    function close(event) {
      if (!event.target.closest(".row-menu")) setDropdown(null);
    }
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  useEffect(() => {
    if (!menuDialog && !operationDialog && !confirm) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event) {
      if (event.key === "Escape" && !savingOperation) {
        setMenuDialog(null);
        setOperationDialog(null);
        setConfirm(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuDialog, operationDialog, confirm, savingOperation]);

  async function logout() {
    await authFetch("/api/auth/logout", { method: "POST" });
    clearTabSession();
    router.replace("/login");
  }

  async function confirmPayment(order) {
    const response = await authFetch(`/api/payments/${order.id}/confirm`, { method: "POST" });
    if (response.ok) setNotice(`Pembayaran ${order.number} dikonfirmasi`);
    else setNotice("Pembayaran gagal dikonfirmasi");
    setConfirm(null);
    load();
  }

  async function toggleMenu(menu) {
    try {
      const response = await authFetch(`/api/menus/${menu.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ available: !menu.available }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Status menu gagal diperbarui.");
      setNotice(`Status menu ${menu.name} diperbarui`);
      load();
    } catch (error) {
      setNotice(error.message);
    }
  }

  function openMenuDialog(mode, menu = null) {
    setMenuForm(menu ? {
      name: menu.name,
      category: menu.category,
      price: String(menu.price),
      description: menu.description || "",
      image: menu.image || "",
      available: menu.available,
    } : { ...emptyMenuForm });
    setMenuDialog({ mode, menu });
  }

  function updateMenuPhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setNotice("Foto menu harus berformat PNG, JPEG, atau WebP.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setNotice("Ukuran foto maksimal 2 MB.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setMenuForm((current) => ({ ...current, image: reader.result }));
      }
    };
    reader.onerror = () => setNotice("Foto menu gagal dibaca.");
    reader.readAsDataURL(file);
  }

  async function saveMenu(event) {
    event.preventDefault();
    const editing = menuDialog.mode === "edit";
    const payload = {
      name: menuForm.name.trim(),
      category: menuForm.category.trim(),
      price: Number(menuForm.price),
      description: menuForm.description.trim(),
      image: menuForm.image,
      available: menuForm.available,
    };
    try {
      const response = await authFetch(editing ? `/api/menus/${menuDialog.menu.id}` : "/api/menus", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Menu gagal disimpan.");
      setNotice(editing ? "Menu berhasil diperbarui." : "Menu berhasil ditambahkan.");
      setMenuDialog(null);
      load();
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function deleteMenu(menu) {
    try {
      const response = await authFetch(`/api/menus/${menu.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Menu gagal dihapus.");
      setNotice(`Menu ${menu.name} dihapus`);
      setConfirm(null);
      load();
    } catch (error) {
      setNotice(error.message);
    }
  }

  function openOperationDialog(type, defaults = {}) {
    const today = new Date().toISOString().slice(0, 10);
    setDropdown(null);
    setOperationDialog({ type, item: defaults.id ? defaults : null, order: defaults.order || null });

    if (type === "inventory") {
      setOperationForm({
        name: defaults.name || "",
        quantity: String(defaults.quantity ?? 0),
        unit: defaults.unit || "kg",
        minimum: String(defaults.minimum ?? 5),
        note: "",
      });
    } else if (type === "expenses") {
      setOperationForm({
        category: defaults.category || "Bahan Baku",
        name: defaults.name || "",
        amount: String(defaults.amount ?? ""),
        date: defaults.date ? String(defaults.date).slice(0, 10) : today,
        description: defaults.description || "",
      });
    } else if (type === "users") {
      setOperationForm({
        name: defaults.name || "",
        email: defaults.email || "",
        role: defaults.role || "DAPUR",
        password: "",
        active: defaults.active !== false,
      });
    } else if (type === "closings") {
      setOperationForm({ date: today, note: "" });
    } else if (type === "cancel") {
      setOperationForm({ reason: "Dibatalkan oleh Admin" });
    }
  }

  async function saveOperation(type, data) {
    try {
      const response = await authFetch("/api/admin/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, data }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Data gagal disimpan.");
      setNotice("Data berhasil disimpan.");
      setOperationDialog(null);
      load();
    } catch (error) {
      setNotice(error.message || "Data gagal disimpan.");
    }
  }

  async function submitOperationDialog(event) {
    event.preventDefault();
    if (!operationDialog || savingOperation) return;

    const { type, item, order } = operationDialog;
    const form = operationForm;
    setSavingOperation(true);
    try {
      if (type === "cancel") {
        const response = await authFetch(`/api/orders/${order.id}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "DIBATALKAN", reason: form.reason.trim() }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Pesanan gagal dibatalkan.");
        setNotice(`Pesanan ${order.number} dibatalkan.`);
        setOperationDialog(null);
        load();
        return;
      }

      let data;
      if (type === "inventory") {
        data = {
          ...(item ? { id: item.id } : {}),
          name: form.name.trim(),
          quantity: Number(form.quantity),
          unit: form.unit.trim(),
          minimum: Number(form.minimum),
          note: form.note.trim(),
        };
      } else if (type === "expenses") {
        data = {
          ...(item ? { id: item.id } : {}),
          category: form.category.trim(),
          name: form.name.trim(),
          amount: Number(form.amount),
          date: form.date,
          description: form.description.trim(),
        };
      } else if (type === "users") {
        data = {
          name: form.name.trim(),
          email: form.email.trim(),
          role: form.role,
          active: true,
          ...(form.password ? { password: form.password } : {}),
        };
      } else {
        data = { date: form.date, note: form.note.trim() };
      }

      await saveOperation(type, data);
    } catch (error) {
      setNotice(error.message || "Data gagal disimpan.");
    } finally {
      setSavingOperation(false);
    }
  }

  async function deleteOperation(type, id) {
    try {
      const response = await authFetch(`/api/admin/operations?type=${type}&id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Data gagal dihapus.");
      setNotice("Data berhasil dihapus.");
      setConfirm(null);
      load();
    } catch (error) {
      setNotice(error.message || "Data gagal dihapus.");
    }
  }

  async function saveSettings(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form.entries());
    await authFetch("/api/admin/operations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "settings", data }) });
    setNotice("Pengaturan sistem berhasil disimpan");
    load();
  }

  function exportReport() {
    const rows = [["Nomor", "Waktu", "Jenis", "Pembayaran", "Status", "Total"]];
    orders.forEach((order) => rows.push([order.number, order.createdAt, order.serviceType, order.payment.status, order.status, order.payment.amount]));
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "laporan-sipenyet.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const paid = orders.filter((order) => order.payment.status === "DIBAYAR").reduce((sum, order) => sum + order.payment.amount, 0);
  const activeOrders = orders.filter((order) => ["DITERIMA", "DIPROSES"].includes(order.status)).length;
  const filteredOrders = orders.filter((order) => order.number.toLowerCase().includes(search.toLowerCase()) || order.items.some((item) => item.name.toLowerCase().includes(search.toLowerCase())));
  const menuCategories = [...new Set(menus.map((menu) => menu.category))].sort((a, b) => a.localeCompare(b, "id"));
  const settings = operations.settings || {};
  const operationTitle = operationDialog ? {
    inventory: operationDialog.item ? "Penyesuaian Stok" : "Tambah Bahan",
    expenses: operationDialog.item ? "Edit Biaya Operasional" : "Tambah Biaya Operasional",
    users: "Tambah Pengguna",
    closings: "Buat Closing Harian",
    cancel: "Batalkan Pesanan",
  }[operationDialog.type] : "";
  const confirmTitle = confirm?.kind === "payment" ? "Konfirmasi Pembayaran" : "Konfirmasi Tindakan";
  const confirmMessage = confirm?.kind === "payment"
    ? `Tandai pembayaran tunai pesanan ${confirm.order.number} sebagai lunas?`
    : confirm?.kind === "menu-delete"
      ? `Menu "${confirm.menu.name}" akan dihapus permanen.`
      : confirm?.kind === "inventory-delete"
        ? "Bahan ini akan dihapus dari persediaan."
        : "Data biaya ini akan dihapus permanen.";
  const confirmAction = confirm?.kind === "payment" ? "Ya, Konfirmasi" : "Ya, Hapus";

  return (
    <main className="dashboard-shell" onClick={() => dropdown && setDropdown(null)}>
      <aside className="sidebar">
        <div className="brand dashboard-brand"><div className="brand-mark"><img src="/sipenyet-logo.webp" alt="Logo SIPENYET" /></div><div><strong>SIPENYET</strong><span>Admin</span></div></div>
        <nav>
          {navItems.map(([label, Icon]) => <button key={label} className={active === label ? "active" : ""} onClick={() => setActive(label)}><Icon size={18} />{label}</button>)}
        </nav>
        <button className="logout" onClick={logout}><LogOut size={19} />Keluar</button>
      </aside>

      <section className="dashboard-main">
        <header className="dashboard-header">
          <div><span>Selamat datang kembali</span><h1>{active}</h1></div>
          <div className="header-actions"><button aria-label="Notifikasi"><Bell size={19} /><b /></button><div className="avatar">AW</div></div>
        </header>
        {notice && <div className="admin-notice">{notice}<button onClick={() => setNotice("")}>×</button></div>}

        {["Dashboard", "Pesanan", "Monitoring Dapur"].includes(active) && (
          <>
            {active === "Dashboard" && (
              <div className="stat-grid">
                <article><div className="stat-icon red"><ShoppingBag size={20} /></div><div><span>Pesanan Aktif</span><strong>{activeOrders}</strong><small><TrendingUp size={13} /> Perlu dipantau</small></div></article>
                <article><div className="stat-icon green"><CircleDollarSign size={20} /></div><div><span>Pendapatan Dibayar</span><strong>Rp{paid.toLocaleString("id-ID")}</strong><small>Hari ini</small></div></article>
                <article><div className="stat-icon amber"><Clock3 size={20} /></div><div><span>Pesanan Baru</span><strong>{orders.filter((order) => order.status === "DITERIMA").length}</strong></div></article>
                <article><div className="stat-icon blue"><ReceiptText size={20} /></div><div><span>Total Pesanan</span><strong>{orders.length}</strong></div></article>
              </div>
            )}
            <section className="table-card">
              <div className="table-toolbar"><h2>{active === "Monitoring Dapur" ? "Monitoring Dapur" : "Daftar Pesanan"}</h2><div className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari pesanan..." /></div></div>
              <div className="table-wrap"><table><thead><tr><th>Nomor</th><th>Layanan</th><th>Rincian</th><th>Pembayaran</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
                {filteredOrders.map((order) => (
                  <tr key={order.id}>
                    <td><strong>{order.number}</strong><small>{new Date(order.createdAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</small></td>
                    <td>{order.serviceType === "DINE_IN" ? `Meja ${order.tableNumber}` : "Takeaway"}</td>
                    <td>{order.items.map((item) => `${item.quantity}x ${item.name}`).join(", ")}</td>
                    <td><span className={`pill ${order.payment.status === "DIBAYAR" ? "paid" : "pending"}`}>{order.payment.status.replaceAll("_", " ")}</span>{order.payment.method === "Tunai" && order.payment.status !== "DIBAYAR" && <button className="text-action" onClick={() => setConfirm({ kind: "payment", order })}>Konfirmasi</button>}</td>
                    <td><span className={`pill status-${order.status.toLowerCase()}`}>{order.status}</span></td>
                    <td className="row-menu">
                      <button className="icon-button small" aria-label={`Tindakan ${order.number}`} onClick={(event) => { event.stopPropagation(); setDropdown(dropdown === order.id ? null : order.id); }}><MoreHorizontal size={17} /></button>
                      {dropdown === order.id && <div className="action-menu"><button onClick={() => { setNotice(`Detail ${order.number}: ${order.items.map((item) => item.name).join(", ")}`); setDropdown(null); }}>Lihat Detail</button><button onClick={() => window.print()}>Cetak Pesanan</button>{order.status === "DITERIMA" && <button onClick={() => openOperationDialog("cancel", { order })}>Batalkan Pesanan</button>}</div>}
                    </td>
                  </tr>
                ))}
              </tbody></table></div>
            </section>
          </>
        )}

        {active === "Pembayaran" && (
          <section className="table-card"><div className="table-toolbar"><h2>Daftar Pembayaran</h2></div><div className="table-wrap"><table><thead><tr><th>Nomor</th><th>Metode</th><th>Status</th><th>Nominal</th><th>Aksi</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td><strong>{order.number}</strong></td><td>{order.payment.method}</td><td><span className={`pill ${order.payment.status === "DIBAYAR" ? "paid" : "pending"}`}>{order.payment.status.replaceAll("_", " ")}</span></td><td>Rp{order.payment.amount.toLocaleString("id-ID")}</td><td>{order.payment.method === "Tunai" && order.payment.status !== "DIBAYAR" ? <button className="text-action" onClick={() => setConfirm({ kind: "payment", order })}>Konfirmasi</button> : "—"}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Riwayat Transaksi" && (
          <section className="table-card"><div className="table-toolbar"><h2>Riwayat Transaksi</h2><button className="primary-button compact" onClick={exportReport}><Download size={16} /> Ekspor</button></div><div className="table-wrap"><table><thead><tr><th>Nomor</th><th>Tanggal</th><th>Status Pesanan</th><th>Pembayaran</th><th>Total</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td><strong>{order.number}</strong></td><td>{new Date(order.createdAt).toLocaleString("id-ID")}</td><td>{order.status}</td><td>{order.payment.status.replaceAll("_", " ")}</td><td>Rp{order.payment.amount.toLocaleString("id-ID")}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Kelola Menu" && (
          <section className="table-card">
            <div className="table-toolbar">
              <h2>Manajemen Menu</h2>
              <button className="primary-button compact" onClick={() => openMenuDialog("create")}><Plus size={17} /> Tambah Menu</button>
            </div>
            <div className="menu-admin-grid">
              {menus.map((menu) => (
                <article key={menu.id}>
                  <div className="menu-image">
                    {menu.image ? <img src={menu.image} alt={menu.name} /> : <span>{menu.emoji}</span>}
                  </div>
                  <div>
                    <span>{menu.category} · {menu.available ? "Tersedia" : "Habis"}</span>
                    <h3>{menu.name}</h3>
                    <strong>Rp{menu.price.toLocaleString("id-ID")}</strong>
                  </div>
                  <div className="menu-admin-actions">
                    <button onClick={() => openMenuDialog("detail", menu)}>Detail</button>
                    <button onClick={() => openMenuDialog("edit", menu)}>Edit</button>
                    <button onClick={() => toggleMenu(menu)}>{menu.available ? "Tandai Habis" : "Tersedia"}</button>
                    <button onClick={() => setConfirm({ kind: "menu-delete", menu })}>Hapus</button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {active === "Persediaan" && (
          <section className="table-card"><div className="table-toolbar"><h2>Persediaan</h2><button className="primary-button compact" onClick={() => openOperationDialog("inventory")}><Plus size={16} /> Tambah Bahan</button></div><div className="table-wrap"><table><thead><tr><th>Bahan</th><th>Stok</th><th>Minimum</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{(operations.inventory || []).map((item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.quantity} {item.unit}</td><td>{item.minimum} {item.unit}</td><td><span className={`pill ${item.quantity <= item.minimum ? "pending" : "paid"}`}>{item.quantity <= item.minimum ? "Hampir Habis" : "Cukup"}</span></td><td className="row-menu"><button className="icon-button small" onClick={(event) => { event.stopPropagation(); setDropdown(dropdown === item.id ? null : item.id); }}><MoreHorizontal size={17} /></button>{dropdown === item.id && <div className="action-menu"><button onClick={() => openOperationDialog("inventory", item)}>Penyesuaian Stok</button><button onClick={() => setConfirm({ kind: "inventory-delete", id: item.id })}>Hapus</button></div>}</td></tr>)}</tbody></table></div><h3>Riwayat Perubahan Stok</h3><div className="table-wrap"><table><thead><tr><th>Waktu</th><th>Bahan</th><th>Perubahan</th><th>Catatan</th></tr></thead><tbody>{(operations.inventoryHistory || []).map((item) => <tr key={item.id}><td>{new Date(item.createdAt).toLocaleString("id-ID")}</td><td>{item.name}</td><td>{item.quantity}</td><td>{item.note}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Biaya Operasional" && (
          <section className="table-card"><div className="table-toolbar"><h2>Biaya Operasional</h2><button className="primary-button compact" onClick={() => openOperationDialog("expenses")}><Plus size={16} /> Tambah Biaya</button></div><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Kategori</th><th>Nama</th><th>Nominal</th><th>Aksi</th></tr></thead><tbody>{(operations.expenses || []).map((item) => <tr key={item.id}><td>{item.date}</td><td>{item.category}</td><td>{item.name}</td><td>Rp{item.amount.toLocaleString("id-ID")}</td><td className="row-menu"><button className="icon-button small" onClick={(event) => { event.stopPropagation(); setDropdown(dropdown === item.id ? null : item.id); }}><MoreHorizontal size={17} /></button>{dropdown === item.id && <div className="action-menu"><button onClick={() => openOperationDialog("expenses", item)}>Edit Data</button><button onClick={() => setConfirm({ kind: "expense-delete", id: item.id })}>Hapus Data</button></div>}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Rekap Penjualan" && (
          <section className="table-card"><div className="table-toolbar"><h2>Rekap Penjualan</h2><div><button className="primary-button compact" onClick={exportReport}><Download size={16} /> Ekspor CSV</button><button className="primary-button compact" onClick={() => window.print()}><Printer size={16} /> Cetak</button></div></div><div className="stat-grid"><article><div className="stat-icon green"><CircleDollarSign size={20} /></div><div><span>Total Dibayar</span><strong>Rp{paid.toLocaleString("id-ID")}</strong></div></article><article><div className="stat-icon blue"><ReceiptText size={20} /></div><div><span>Pesanan Selesai</span><strong>{orders.filter((order) => order.status === "SELESAI").length}</strong></div></article></div><div className="table-wrap"><table><thead><tr><th>Nomor</th><th>Waktu</th><th>Pembayaran</th><th>Total</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td><strong>{order.number}</strong></td><td>{new Date(order.createdAt).toLocaleString("id-ID")}</td><td>{order.payment.status.replaceAll("_", " ")}</td><td>Rp{order.payment.amount.toLocaleString("id-ID")}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Closing Harian" && (
          <section className="table-card"><div className="table-toolbar"><h2>Closing Harian</h2><button className="primary-button compact" onClick={() => openOperationDialog("closings")}>Buat Closing</button></div><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Penjualan</th><th>Pengeluaran</th><th>Bersih</th><th>Catatan</th></tr></thead><tbody>{(operations.closings || []).map((item) => <tr key={item.id}><td>{item.date}</td><td>Rp{item.sales.toLocaleString("id-ID")}</td><td>Rp{item.expenses.toLocaleString("id-ID")}</td><td>Rp{item.net.toLocaleString("id-ID")}</td><td>{item.note || "-"}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Audit Log" && (
          <section className="table-card"><div className="table-toolbar"><h2>Audit Log</h2></div><div className="table-wrap"><table><thead><tr><th>Waktu</th><th>Tindakan</th><th>Detail</th></tr></thead><tbody>{(operations.audit || []).map((item) => <tr key={item.id}><td>{new Date(item.createdAt).toLocaleString("id-ID")}</td><td><span className="pill">{item.action}</span></td><td>{item.detail}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Kelola Pengguna" && (
          <section className="table-card"><div className="table-toolbar"><h2>Pengguna Internal</h2><button className="primary-button compact" onClick={() => openOperationDialog("users")}><Plus size={16} /> Tambah Pengguna</button></div><div className="table-wrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{(operations.users || []).map((item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.email}</td><td>{item.role}</td><td><span className={`pill ${item.active ? "paid" : "pending"}`}>{item.active ? "Aktif" : "Nonaktif"}</span></td><td><button className="text-action" onClick={() => saveOperation("users", { ...item, active: !item.active })}>{item.active ? "Nonaktifkan" : "Aktifkan"}</button></td></tr>)}</tbody></table></div></section>
        )}

        {active === "Pengaturan Sistem" && (
          <section className="table-card"><form className="settings-form" onSubmit={saveSettings}><label>Nama Warung<input name="name" defaultValue={settings.name || ""} required /></label><label>Alamat<textarea name="address" defaultValue={settings.address || ""} /></label><div className="form-grid"><label>Jam Buka<input name="openTime" type="time" defaultValue={settings.openTime || "08:00"} /></label><label>Jam Tutup<input name="closeTime" type="time" defaultValue={settings.closeTime || "21:00"} /></label></div><button className="primary-button" type="submit">Simpan Pengaturan</button></form></section>
        )}
      </section>

      {menuDialog && (
        <div className="modal-backdrop menu-dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setMenuDialog(null)}>
          <section className="menu-dialog" role="dialog" aria-modal="true" aria-labelledby="menu-dialog-title">
            <header className="menu-dialog-header">
              <h2 id="menu-dialog-title">{menuDialog.mode === "detail" ? "Detail Menu" : menuDialog.mode === "edit" ? "Edit Menu" : "Tambah Menu"}</h2>
              <button type="button" aria-label="Tutup" onClick={() => setMenuDialog(null)}>×</button>
            </header>
            {menuDialog.mode === "detail" ? (
              <>
                <div className="menu-dialog-photo">
                  {menuDialog.menu.image ? <img src={menuDialog.menu.image} alt={menuDialog.menu.name} /> : <span>{menuDialog.menu.emoji}</span>}
                </div>
                <div className="menu-dialog-details">
                  <span>{menuDialog.menu.category} · {menuDialog.menu.available ? "Tersedia" : "Habis"}</span>
                  <h3>{menuDialog.menu.name}</h3>
                  <strong>Rp{menuDialog.menu.price.toLocaleString("id-ID")}</strong>
                  <p>{menuDialog.menu.description || "Belum ada deskripsi menu."}</p>
                </div>
                <footer className="menu-dialog-footer"><button type="button" onClick={() => setMenuDialog(null)}>Tutup</button><button type="button" className="primary-button compact" onClick={() => openMenuDialog("edit", menuDialog.menu)}>Edit Menu</button></footer>
              </>
            ) : (
              <form className="menu-editor" onSubmit={saveMenu}>
                <label>Nama menu<input value={menuForm.name} onChange={(event) => setMenuForm({ ...menuForm, name: event.target.value })} minLength={2} maxLength={100} required /></label>
                <label>Kategori<input list="menu-categories" value={menuForm.category} onChange={(event) => setMenuForm({ ...menuForm, category: event.target.value })} minLength={2} maxLength={60} placeholder="Pilih atau ketik kategori baru" required /><datalist id="menu-categories">{menuCategories.map((category) => <option key={category} value={category} />)}</datalist><small>Pilih kategori yang ada atau ketik nama kategori baru.</small></label>
                <label>Harga (Rp)<input type="number" value={menuForm.price} onChange={(event) => setMenuForm({ ...menuForm, price: event.target.value })} min="1" step="1" required /></label>
                <label>Deskripsi<textarea value={menuForm.description} onChange={(event) => setMenuForm({ ...menuForm, description: event.target.value })} maxLength={1000} rows={3} /></label>
                <label>Foto menu<input type="file" accept="image/png,image/jpeg,image/webp" onChange={updateMenuPhoto} /><small>PNG, JPEG, atau WebP. Maksimal 2 MB.</small></label>
                <div className="menu-dialog-photo">
                  {menuForm.image ? <img src={menuForm.image} alt="Pratinjau foto menu" /> : <span>🍽️</span>}
                </div>
                {menuForm.image && <button className="menu-clear-photo" type="button" onClick={() => setMenuForm({ ...menuForm, image: "" })}>Hapus foto</button>}
                <label className="menu-availability"><input type="checkbox" checked={menuForm.available} onChange={(event) => setMenuForm({ ...menuForm, available: event.target.checked })} /> Tersedia untuk dipesan</label>
                <footer className="menu-dialog-footer"><button type="button" onClick={() => setMenuDialog(null)}>Batal</button><button className="primary-button compact" type="submit">Simpan Menu</button></footer>
              </form>
            )}
          </section>
        </div>
      )}

      {operationDialog && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !savingOperation && setOperationDialog(null)}>
          <section className="menu-dialog admin-operation-dialog" role="dialog" aria-modal="true" aria-labelledby="operation-dialog-title">
            <header className="menu-dialog-header">
              <div>
                <span className="admin-dialog-eyebrow">SIPENYET · ADMIN</span>
                <h2 id="operation-dialog-title">{operationTitle}</h2>
              </div>
              <button type="button" aria-label="Tutup" onClick={() => setOperationDialog(null)} disabled={savingOperation}>×</button>
            </header>
            <form className="menu-editor admin-operation-form" onSubmit={submitOperationDialog}>
              {operationDialog.type === "inventory" && (
                <>
                  <p className="admin-dialog-description">{operationDialog.item ? "Perbarui stok dan batas minimum bahan ini." : "Masukkan informasi bahan yang akan dicatat di persediaan."}</p>
                  <label>Nama bahan<input value={operationForm.name} onChange={(event) => setOperationForm({ ...operationForm, name: event.target.value })} maxLength={100} required /></label>
                  <div className="admin-form-grid">
                    <label>{operationDialog.item ? "Jumlah stok terbaru" : "Jumlah stok"}<input type="number" value={operationForm.quantity} onChange={(event) => setOperationForm({ ...operationForm, quantity: event.target.value })} min="0" step="1" required /></label>
                    <label>Satuan<input list="inventory-units" value={operationForm.unit} onChange={(event) => setOperationForm({ ...operationForm, unit: event.target.value })} maxLength={20} required /><datalist id="inventory-units"><option value="kg" /><option value="gram" /><option value="liter" /><option value="ml" /><option value="pcs" /><option value="pack" /></datalist></label>
                    <label>Batas minimum<input type="number" value={operationForm.minimum} onChange={(event) => setOperationForm({ ...operationForm, minimum: event.target.value })} min="0" step="1" required /></label>
                  </div>
                  {operationDialog.item && <label>Catatan penyesuaian<input value={operationForm.note} onChange={(event) => setOperationForm({ ...operationForm, note: event.target.value })} maxLength={200} placeholder="Contoh: stok masuk dari pemasok" /></label>}
                </>
              )}

              {operationDialog.type === "expenses" && (
                <>
                  <p className="admin-dialog-description">{operationDialog.item ? "Perbarui rincian biaya operasional." : "Catat pengeluaran agar tercakup dalam laporan dan closing."}</p>
                  <div className="admin-form-grid">
                    <label>Tanggal<input type="date" value={operationForm.date} onChange={(event) => setOperationForm({ ...operationForm, date: event.target.value })} required /></label>
                    <label>Kategori<input value={operationForm.category} onChange={(event) => setOperationForm({ ...operationForm, category: event.target.value })} maxLength={60} required /></label>
                  </div>
                  <label>Nama pengeluaran<input value={operationForm.name} onChange={(event) => setOperationForm({ ...operationForm, name: event.target.value })} maxLength={100} required /></label>
                  <label>Nominal (Rp)<input type="number" value={operationForm.amount} onChange={(event) => setOperationForm({ ...operationForm, amount: event.target.value })} min="1" step="1" required /></label>
                  <label>Catatan<textarea value={operationForm.description} onChange={(event) => setOperationForm({ ...operationForm, description: event.target.value })} maxLength={500} rows={3} placeholder="Opsional" /></label>
                </>
              )}

              {operationDialog.type === "users" && (
                <>
                  <p className="admin-dialog-description">Tambahkan akun internal untuk mengakses sistem sesuai perannya.</p>
                  <label>Nama lengkap<input value={operationForm.name} onChange={(event) => setOperationForm({ ...operationForm, name: event.target.value })} maxLength={100} autoComplete="name" required /></label>
                  <label>Email<input type="email" value={operationForm.email} onChange={(event) => setOperationForm({ ...operationForm, email: event.target.value })} maxLength={254} autoComplete="email" required /></label>
                  <label>Hak akses<select value={operationForm.role} onChange={(event) => setOperationForm({ ...operationForm, role: event.target.value })}><option value="DAPUR">Dapur</option><option value="ADMIN">Admin</option></select></label>
                  <label>Kata sandi awal<input type="password" value={operationForm.password} onChange={(event) => setOperationForm({ ...operationForm, password: event.target.value })} minLength={8} autoComplete="new-password" placeholder="Minimal 8 karakter" required /><small>Gunakan kata sandi sementara yang aman dan bagikan secara pribadi kepada pengguna.</small></label>
                </>
              )}

              {operationDialog.type === "closings" && (
                <>
                  <p className="admin-dialog-description">Simpan ringkasan penjualan dan pengeluaran sebagai catatan closing harian.</p>
                  <label>Tanggal closing<input type="date" value={operationForm.date} readOnly /></label>
                  <label>Catatan<textarea value={operationForm.note} onChange={(event) => setOperationForm({ ...operationForm, note: event.target.value })} maxLength={500} rows={3} placeholder="Catatan tambahan (opsional)" /></label>
                </>
              )}

              {operationDialog.type === "cancel" && (
                <>
                  <p className="admin-dialog-description">Pesanan <strong>{operationDialog.order.number}</strong> akan dibatalkan. Tindakan ini tidak dapat dibatalkan.</p>
                  <label>Alasan pembatalan<textarea value={operationForm.reason} onChange={(event) => setOperationForm({ ...operationForm, reason: event.target.value })} minLength={3} maxLength={500} rows={4} required /></label>
                </>
              )}

              <footer className="menu-dialog-footer">
                <button type="button" onClick={() => setOperationDialog(null)} disabled={savingOperation}>Batal</button>
                <button className={`primary-button compact${operationDialog.type === "cancel" ? " danger-button" : ""}`} type="submit" disabled={savingOperation}>
                  {savingOperation ? "Menyimpan..." : operationDialog.type === "cancel" ? "Batalkan Pesanan" : operationDialog.type === "closings" ? "Simpan Closing" : operationDialog.item ? "Simpan Perubahan" : "Simpan"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {confirm && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setConfirm(null)}>
          <section className="confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
            <span className={`admin-confirm-mark${confirm.kind !== "payment" ? " destructive" : ""}`}>{confirm.kind === "payment" ? "✓" : "!"}</span>
            <h2 id="confirm-dialog-title">{confirmTitle}</h2>
            <p>{confirmMessage}</p>
            <div className="admin-confirm-actions">
              <button type="button" onClick={() => setConfirm(null)}>Batal</button>
              <button type="button" className={confirm.kind === "payment" ? "confirm-primary" : "danger"} onClick={() => {
          if (confirm.kind === "payment") confirmPayment(confirm.order);
          else if (confirm.kind === "menu-delete") deleteMenu(confirm.menu);
          else if (confirm.kind === "inventory-delete") deleteOperation("inventory", confirm.id);
          else if (confirm.kind === "expense-delete") deleteOperation("expenses", confirm.id);
        }}>{confirmAction}</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

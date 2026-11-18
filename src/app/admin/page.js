"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  LayoutDashboard, ReceiptText, ChefHat, CreditCard, History, UtensilsCrossed,
  Package, WalletCards, QrCode, BarChart3, CalendarCheck, ScrollText, Users,
  Settings, LogOut, Search, Bell, Plus, MoreHorizontal, Download, Printer,
  TrendingUp, ShoppingBag, CircleDollarSign, Clock3
} from "lucide-react";

const navItems = [
  ["Dashboard", LayoutDashboard], ["Pesanan", ReceiptText], ["Monitoring Dapur", ChefHat],
  ["Pembayaran", CreditCard], ["Riwayat Transaksi", History], ["Kelola Menu", UtensilsCrossed],
  ["Persediaan", Package], ["Biaya Operasional", WalletCards], ["Pengaturan QR Code", QrCode],
  ["Rekap Penjualan", BarChart3], ["Closing Harian", CalendarCheck], ["Audit Log", ScrollText],
  ["Kelola Pengguna", Users], ["Pengaturan Sistem", Settings],
];

export default function AdminPage() {
  const router = useRouter();
  const [orders, setOrders] = useState([]);
  const [menus, setMenus] = useState([]);
  const [operations, setOperations] = useState({});
  const [active, setActive] = useState("Dashboard");
  const [search, setSearch] = useState("");
  const [dropdown, setDropdown] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [notice, setNotice] = useState("");

  async function load() {
    const [orderRes, menuRes, operationRes] = await Promise.all([
      fetch("/api/orders", { cache: "no-store" }),
      fetch("/api/menus", { cache: "no-store" }),
      fetch("/api/admin/operations", { cache: "no-store" }),
    ]);
    setOrders((await orderRes.json()).orders || []);
    setMenus((await menuRes.json()).menus || []);
    setOperations((await operationRes.json()).data || {});
  }

  useEffect(() => {
    const start = window.setTimeout(load, 0);
    const timer = setInterval(load, 8000);
    return () => { window.clearTimeout(start); clearInterval(timer); };
  }, []);

  useEffect(() => {
    function close(event) {
      if (!event.target.closest(".row-menu")) setDropdown(null);
    }
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  async function confirmPayment(order) {
    const response = await fetch(`/api/payments/${order.id}/confirm`, { method: "POST" });
    if (response.ok) setNotice(`Pembayaran ${order.number} dikonfirmasi`);
    else setNotice("Pembayaran gagal dikonfirmasi");
    setConfirm(null);
    load();
  }

  async function cancelOrder(order) {
    const reason = window.prompt("Alasan pembatalan:", "Dibatalkan oleh Admin");
    if (!reason) return setConfirm(null);
    await fetch(`/api/orders/${order.id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "DIBATALKAN", reason }) });
    setNotice(`Pesanan ${order.number} dibatalkan`);
    setConfirm(null);
    load();
  }

  async function toggleMenu(menu) {
    await fetch(`/api/menus/${menu.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ available: !menu.available }) });
    setNotice(`Status menu ${menu.name} diperbarui`);
    load();
  }

  async function addMenu() {
    const name = window.prompt("Nama menu:");
    if (!name) return;
    const category = window.prompt("Kategori:", "Ayam") || "Ayam";
    const price = Number(window.prompt("Harga (angka):", "20000"));
    if (!Number.isInteger(price) || price <= 0) return setNotice("Harga menu tidak valid");
    const description = window.prompt("Deskripsi:", "") || "";
    const response = await fetch("/api/menus", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, category, price, description, available: true }) });
    setNotice(response.ok ? "Menu berhasil ditambahkan" : "Menu gagal ditambahkan");
    load();
  }

  async function editMenu(menu) {
    const name = window.prompt("Nama menu:", menu.name);
    if (!name) return;
    const price = Number(window.prompt("Harga:", String(menu.price)));
    const description = window.prompt("Deskripsi:", menu.description || "") || "";
    const category = window.prompt("Kategori:", menu.category) || menu.category;
    const response = await fetch(`/api/menus/${menu.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, price, description, category }) });
    setNotice(response.ok ? "Menu berhasil diperbarui" : "Menu gagal diperbarui");
    load();
  }

  async function deleteMenu(menu) {
    await fetch(`/api/menus/${menu.id}`, { method: "DELETE" });
    setNotice(`Menu ${menu.name} dihapus`);
    setConfirm(null);
    load();
  }

  async function saveOperation(type, defaults = {}) {
    const data = { ...defaults };
    if (type === "inventory") {
      data.name = data.name || window.prompt("Nama bahan:");
      if (!data.name) return;
      data.quantity = data.id ? Number(window.prompt("Jumlah stok baru:", String(data.quantity))) : Number(window.prompt("Jumlah stok:", "0"));
      data.unit = data.unit || window.prompt("Satuan:", "kg") || "kg";
      data.minimum = data.minimum ?? Number(window.prompt("Batas minimum:", "5"));
    } else if (type === "expenses") {
      data.category = data.category || window.prompt("Kategori biaya:", "Bahan Baku");
      data.name = data.name || window.prompt("Nama pengeluaran:");
      if (!data.name) return;
      data.amount = data.amount ?? Number(window.prompt("Nominal:", "0"));
      data.date = data.date || new Date().toISOString().slice(0, 10);
    } else if (type === "users") {
      data.name = data.name || window.prompt("Nama pengguna:");
      if (!data.name) return;
      data.email = data.email || window.prompt("Email:");
      data.role = data.role || window.prompt("Role (ADMIN/DAPUR):", "DAPUR");
      data.active = data.active !== false;
    } else if (type === "closings") {
      data.date = new Date().toISOString().slice(0, 10);
      data.note = window.prompt("Catatan closing:", "") || "";
    }
    const response = await fetch("/api/admin/operations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, data }) });
    setNotice(response.ok ? "Data berhasil disimpan" : "Data gagal disimpan");
    setConfirm(null);
    load();
  }

  async function deleteOperation(type, id) {
    await fetch(`/api/admin/operations?type=${type}&id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setNotice("Data berhasil dihapus");
    setConfirm(null);
    load();
  }

  async function saveSettings(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form.entries());
    await fetch("/api/admin/operations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "settings", data }) });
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
  const settings = operations.settings || {};

  return (
    <main className="dashboard-shell" onClick={() => dropdown && setDropdown(null)}>
      <aside className="sidebar">
        <div className="brand dashboard-brand"><div className="brand-mark"><UtensilsCrossed size={20} /></div><div><strong>SIPENYET</strong><span>Admin</span></div></div>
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
                      {dropdown === order.id && <div className="action-menu"><button onClick={() => { setNotice(`Detail ${order.number}: ${order.items.map((item) => item.name).join(", ")}`); setDropdown(null); }}>Lihat Detail</button><button onClick={() => window.print()}>Cetak Pesanan</button>{order.status === "DITERIMA" && <button onClick={() => setConfirm({ kind: "cancel", order })}>Batalkan Pesanan</button>}</div>}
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
          <section className="table-card"><div className="table-toolbar"><h2>Manajemen Menu</h2><button className="primary-button compact" onClick={addMenu}><Plus size={17} /> Tambah Menu</button></div><div className="menu-admin-grid">{menus.map((menu) => <article key={menu.id}><div className="menu-image"><span>{menu.emoji}</span></div><div><span>{menu.category}</span><h3>{menu.name}</h3><strong>Rp{menu.price.toLocaleString("id-ID")}</strong></div><div className="menu-admin-actions"><button onClick={() => editMenu(menu)}>Edit</button><button onClick={() => toggleMenu(menu)}>{menu.available ? "Nonaktifkan" : "Aktifkan"}</button><button onClick={() => setConfirm({ kind: "menu-delete", menu })}>Hapus</button></div></article>)}</div></section>
        )}

        {active === "Persediaan" && (
          <section className="table-card"><div className="table-toolbar"><h2>Persediaan</h2><button className="primary-button compact" onClick={() => saveOperation("inventory")}><Plus size={16} /> Tambah Bahan</button></div><div className="table-wrap"><table><thead><tr><th>Bahan</th><th>Stok</th><th>Minimum</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{(operations.inventory || []).map((item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.quantity} {item.unit}</td><td>{item.minimum} {item.unit}</td><td><span className={`pill ${item.quantity <= item.minimum ? "pending" : "paid"}`}>{item.quantity <= item.minimum ? "Hampir Habis" : "Cukup"}</span></td><td className="row-menu"><button className="icon-button small" onClick={(event) => { event.stopPropagation(); setDropdown(dropdown === item.id ? null : item.id); }}><MoreHorizontal size={17} /></button>{dropdown === item.id && <div className="action-menu"><button onClick={() => saveOperation("inventory", item)}>Penyesuaian Stok</button><button onClick={() => setConfirm({ kind: "inventory-delete", id: item.id })}>Hapus</button></div>}</td></tr>)}</tbody></table></div><h3>Riwayat Perubahan Stok</h3><div className="table-wrap"><table><thead><tr><th>Waktu</th><th>Bahan</th><th>Perubahan</th><th>Catatan</th></tr></thead><tbody>{(operations.inventoryHistory || []).map((item) => <tr key={item.id}><td>{new Date(item.createdAt).toLocaleString("id-ID")}</td><td>{item.name}</td><td>{item.quantity}</td><td>{item.note}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Biaya Operasional" && (
          <section className="table-card"><div className="table-toolbar"><h2>Biaya Operasional</h2><button className="primary-button compact" onClick={() => saveOperation("expenses")}><Plus size={16} /> Tambah Biaya</button></div><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Kategori</th><th>Nama</th><th>Nominal</th><th>Aksi</th></tr></thead><tbody>{(operations.expenses || []).map((item) => <tr key={item.id}><td>{item.date}</td><td>{item.category}</td><td>{item.name}</td><td>Rp{item.amount.toLocaleString("id-ID")}</td><td className="row-menu"><button className="icon-button small" onClick={(event) => { event.stopPropagation(); setDropdown(dropdown === item.id ? null : item.id); }}><MoreHorizontal size={17} /></button>{dropdown === item.id && <div className="action-menu"><button onClick={() => saveOperation("expenses", item)}>Edit Data</button><button onClick={() => setConfirm({ kind: "expense-delete", id: item.id })}>Hapus Data</button></div>}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Rekap Penjualan" && (
          <section className="table-card"><div className="table-toolbar"><h2>Rekap Penjualan</h2><div><button className="primary-button compact" onClick={exportReport}><Download size={16} /> Ekspor CSV</button><button className="primary-button compact" onClick={() => window.print()}><Printer size={16} /> Cetak</button></div></div><div className="stat-grid"><article><div className="stat-icon green"><CircleDollarSign size={20} /></div><div><span>Total Dibayar</span><strong>Rp{paid.toLocaleString("id-ID")}</strong></div></article><article><div className="stat-icon blue"><ReceiptText size={20} /></div><div><span>Pesanan Selesai</span><strong>{orders.filter((order) => order.status === "SELESAI").length}</strong></div></article></div><div className="table-wrap"><table><thead><tr><th>Nomor</th><th>Waktu</th><th>Pembayaran</th><th>Total</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td><strong>{order.number}</strong></td><td>{new Date(order.createdAt).toLocaleString("id-ID")}</td><td>{order.payment.status.replaceAll("_", " ")}</td><td>Rp{order.payment.amount.toLocaleString("id-ID")}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Closing Harian" && (
          <section className="table-card"><div className="table-toolbar"><h2>Closing Harian</h2><button className="primary-button compact" onClick={() => setConfirm({ kind: "closing" })}>Buat Closing</button></div><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Penjualan</th><th>Pengeluaran</th><th>Bersih</th><th>Catatan</th></tr></thead><tbody>{(operations.closings || []).map((item) => <tr key={item.id}><td>{item.date}</td><td>Rp{item.sales.toLocaleString("id-ID")}</td><td>Rp{item.expenses.toLocaleString("id-ID")}</td><td>Rp{item.net.toLocaleString("id-ID")}</td><td>{item.note || "-"}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Audit Log" && (
          <section className="table-card"><div className="table-toolbar"><h2>Audit Log</h2></div><div className="table-wrap"><table><thead><tr><th>Waktu</th><th>Tindakan</th><th>Detail</th></tr></thead><tbody>{(operations.audit || []).map((item) => <tr key={item.id}><td>{new Date(item.createdAt).toLocaleString("id-ID")}</td><td><span className="pill">{item.action}</span></td><td>{item.detail}</td></tr>)}</tbody></table></div></section>
        )}

        {active === "Kelola Pengguna" && (
          <section className="table-card"><div className="table-toolbar"><h2>Pengguna Internal</h2><button className="primary-button compact" onClick={() => saveOperation("users")}><Plus size={16} /> Tambah Pengguna</button></div><div className="table-wrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{(operations.users || []).map((item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.email}</td><td>{item.role}</td><td><span className={`pill ${item.active ? "paid" : "pending"}`}>{item.active ? "Aktif" : "Nonaktif"}</span></td><td><button className="text-action" onClick={() => saveOperation("users", { ...item, active: !item.active })}>{item.active ? "Nonaktifkan" : "Aktifkan"}</button></td></tr>)}</tbody></table></div></section>
        )}

        {active === "Pengaturan QR Code" && (
          <section className="table-card qr-settings"><div><h2>QR Code Umum Pelanggan</h2><p>Pelanggan dapat memindai QR ini untuk membuka halaman pemesanan.</p><QRCodeSVG value={settings.qrUrl || "http://localhost:3000"} size={220} /></div><button className="primary-button compact" onClick={() => window.print()}><Printer size={16} /> Cetak QR Code</button></section>
        )}

        {active === "Pengaturan Sistem" && (
          <section className="table-card"><form className="settings-form" onSubmit={saveSettings}><label>Nama Warung<input name="name" defaultValue={settings.name || ""} required /></label><label>Alamat<textarea name="address" defaultValue={settings.address || ""} /></label><div className="form-grid"><label>Jam Buka<input name="openTime" type="time" defaultValue={settings.openTime || "08:00"} /></label><label>Jam Tutup<input name="closeTime" type="time" defaultValue={settings.closeTime || "21:00"} /></label></div><label>Alamat QR Code<input name="qrUrl" type="url" defaultValue={settings.qrUrl || "http://localhost:3000"} /></label><button className="primary-button" type="submit">Simpan Pengaturan</button></form></section>
        )}
      </section>

      {confirm && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setConfirm(null)}><div className="confirm-modal"><h2>Konfirmasi Tindakan</h2><p>{confirm.kind === "payment" ? `Konfirmasi pembayaran tunai pesanan ${confirm.order.number}?` : confirm.kind === "menu-delete" ? `Hapus menu ${confirm.menu.name}?` : confirm.kind === "closing" ? "Simpan closing harian sekarang?" : "Lanjutkan tindakan berisiko ini?"}</p><div><button onClick={() => setConfirm(null)}>Batal</button><button className="danger" onClick={() => {
          if (confirm.kind === "payment") confirmPayment(confirm.order);
          else if (confirm.kind === "cancel") cancelOrder(confirm.order);
          else if (confirm.kind === "menu-delete") deleteMenu(confirm.menu);
          else if (confirm.kind === "closing") saveOperation("closings");
          else if (confirm.kind === "inventory-delete") deleteOperation("inventory", confirm.id);
          else if (confirm.kind === "expense-delete") deleteOperation("expenses", confirm.id);
        }}>Konfirmasi</button></div></div></div>
      )}
    </main>
  );
}

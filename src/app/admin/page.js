"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { authFetch, clearTabSession, getTabRole } from "@/lib/client-auth";
import { getJakartaDateKey, getMillisecondsUntilJakartaMidnight } from "@/lib/owner-dashboard";
import { QRCodeSVG } from "qrcode.react";
import InventoryPanel from "./inventory-panel";
import OwnerDashboardPanel from "./owner-dashboard-panel";
import ShowMore from "./show-more";
import {
  canCancelCashOrder,
  canConfirmCashPayment,
  filterOrders,
  getCancellationReasonError,
  getKitchenDisplayStatus,
  getOrderFilterCounts,
  getOwnerApprovalStatus,
  ORDER_FILTERS,
} from "@/lib/order-presentation";
import "./menu-dialog.css";

async function safeJson(res) {
  const text = await res.text();
  return text ? JSON.parse(text) : {};
}
import {
  LayoutDashboard, ReceiptText, CreditCard, History, UtensilsCrossed,
  Package, WalletCards, BarChart3, CalendarCheck, ScrollText, Users,
  Settings, LogOut, Search, Bell, Plus, MoreHorizontal, Download, Printer,
  TrendingUp, CircleDollarSign
} from "lucide-react";

const navItems = [
  ["Dashboard", LayoutDashboard], ["Pesanan", ReceiptText],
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

const expenseCategories = ["Bahan Baku", "Utilitas & Gas", "Kemasan", "Perlengkapan", "Gaji Harian", "Lain-lain"];

function formatRupiah(value) {
  return `Rp${Number(value || 0).toLocaleString("id-ID")}`;
}

function formatDate(value) {
  return new Date(`${String(value).slice(0, 10)}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatClosingTime(value) {
  return new Date(value).toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminPage() {
  const router = useRouter();
  const [orders, setOrders] = useState([]);
  const [menus, setMenus] = useState([]);
  const [operations, setOperations] = useState({});
  const [adminDataLoaded, setAdminDataLoaded] = useState(false);
  const [adminLoadError, setAdminLoadError] = useState("");
  const [today, setToday] = useState("");
  const [active, setActive] = useState(null);
  const [search, setSearch] = useState("");
  const [orderFilter, setOrderFilter] = useState("SEMUA");
  const [actionPopover, setActionPopover] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [confirmError, setConfirmError] = useState("");
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [menuDialog, setMenuDialog] = useState(null);
  const [menuForm, setMenuForm] = useState(emptyMenuForm);
  const [orderDialog, setOrderDialog] = useState(null);
  const [paymentDialog, setPaymentDialog] = useState(null);
  const [notificationDialog, setNotificationDialog] = useState(false);
  const [operationDialog, setOperationDialog] = useState(null);
  const [operationForm, setOperationForm] = useState({});
  const [operationError, setOperationError] = useState("");
  const [settingsDialog, setSettingsDialog] = useState(false);
  const [settingsForm, setSettingsForm] = useState({});
  const [expenseCategory, setExpenseCategory] = useState("Semua");
  const [reportPeriod, setReportPeriod] = useState("today");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [financialReport, setFinancialReport] = useState(null);
  const [financeLoading, setFinanceLoading] = useState(true);
  const [financeError, setFinanceError] = useState("");
  const [financeRefreshKey, setFinanceRefreshKey] = useState(0);
  const [savingOperation, setSavingOperation] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let dateTimer;
    function updateJakartaDate() {
      const now = new Date();
      setToday(getJakartaDateKey(now));
      dateTimer = window.setTimeout(
        updateJakartaDate,
        getMillisecondsUntilJakartaMidnight(now) + 50,
      );
    }

    const timeout = window.setTimeout(() => {
      updateJakartaDate();
      const savedTab = window.sessionStorage.getItem("sipenyet_admin_active_tab");
      setActive(navItems.some(([label]) => label === savedTab) ? savedTab : "Dashboard");
    }, 0);
    return () => {
      window.clearTimeout(timeout);
      window.clearTimeout(dateTimer);
    };
  }, []);

  function selectTab(tab) {
    setActive(tab);
    window.sessionStorage.setItem("sipenyet_admin_active_tab", tab);
  }

  function toggleActionPopover(event, options) {
    event.stopPropagation();
    if (actionPopover?.id === options.id) {
      setActionPopover(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 170;
    const menuHeight = options.type === "expense" ? 84 : 48;
    const maxLeft = Math.max(8, window.innerWidth - menuWidth - 8);
    const left = Math.min(Math.max(8, rect.right - menuWidth), maxLeft);
    const top = rect.bottom + menuHeight + 8 <= window.innerHeight - 8
      ? rect.bottom + 8
      : Math.max(8, rect.top - menuHeight - 8);
    setActionPopover({ ...options, top, left });
  }

  async function load() {
    try {
      const [orderRes, menuRes, operationRes] = await Promise.all([
        authFetch("/api/orders", { cache: "no-store" }),
        authFetch("/api/menus", { cache: "no-store" }),
        authFetch("/api/admin/operations", { cache: "no-store" }),
      ]);
      const [orderData, menuData, operationData] = await Promise.all([
        safeJson(orderRes),
        safeJson(menuRes),
        safeJson(operationRes),
      ]);
      if ([orderRes, menuRes, operationRes].some((res) => res.status === 401 || res.status === 403)) {
        clearTabSession();
        router.replace("/login");
        return;
      }
      if (!orderRes.ok || !menuRes.ok || !operationRes.ok) {
        throw new Error(orderData.error || menuData.error || operationData.error || "Data admin gagal diperbarui.");
      }
      setOrders(orderData.orders || []);
      setMenus(menuData.menus || []);
      setOperations(operationData.data || {});
      setAdminDataLoaded(true);
      setAdminLoadError("");
    } catch (error) {
      setAdminLoadError(error.message || "Data dashboard gagal diperbarui.");
      throw error;
    }
  }

  async function refreshAdminData() {
    await load();
    setFinanceRefreshKey((current) => current + 1);
    router.refresh();
  }

  useEffect(() => {
    if (getTabRole() !== "ADMIN") {
      router.replace("/login");
      return;
    }
    const refresh = () => load().catch(() => {});
    const start = window.setTimeout(refresh, 0);
    const timer = setInterval(refresh, 8000);
    return () => { window.clearTimeout(start); clearInterval(timer); };
  }, [router]);

  useEffect(() => {
    let activeRequest = true;
    async function loadFinance() {
      if (activeRequest) setFinanceLoading(true);
      const params = new URLSearchParams({ period: reportPeriod });
      if (reportPeriod === "custom") {
        params.set("startDate", customStartDate);
        params.set("endDate", customEndDate);
      }
      try {
        const response = await authFetch(`/api/admin/finance?${params}`, { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Laporan keuangan gagal dimuat.");
        if (activeRequest) {
          setFinancialReport(result);
          setFinanceError("");
        }
      } catch (error) {
        if (activeRequest) setFinanceError(error.message || "Laporan keuangan gagal dimuat.");
      } finally {
        if (activeRequest) setFinanceLoading(false);
      }
    }
    const start = window.setTimeout(loadFinance, 0);
    const timer = window.setInterval(loadFinance, 8000);
    return () => {
      activeRequest = false;
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, [reportPeriod, customStartDate, customEndDate, financeRefreshKey]);

  useEffect(() => {
    function closeOutside(event) {
      if (event.target instanceof Element && event.target.closest(".row-menu, .admin-action-popover")) return;
      setActionPopover(null);
    }

    function closeOnViewportChange() {
      setActionPopover(null);
    }

    document.addEventListener("click", closeOutside);
    document.addEventListener("scroll", closeOnViewportChange, true);
    window.addEventListener("resize", closeOnViewportChange);
    return () => {
      document.removeEventListener("click", closeOutside);
      document.removeEventListener("scroll", closeOnViewportChange, true);
      window.removeEventListener("resize", closeOnViewportChange);
    };
  }, []);

  useEffect(() => {
    if (!menuDialog && !operationDialog && !confirm && !orderDialog && !paymentDialog && !notificationDialog && !settingsDialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event) {
      if (event.key === "Escape" && !savingOperation && !savingSettings && !confirmingPayment) {
        setMenuDialog(null);
        setOperationDialog(null);
        setConfirm(null);
        setOrderDialog(null);
        setPaymentDialog(null);
        setNotificationDialog(false);
        setSettingsDialog(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuDialog, operationDialog, confirm, orderDialog, paymentDialog, notificationDialog, settingsDialog, savingOperation, savingSettings, confirmingPayment]);

  async function logout() {
    setConfirm(null);
    try {
      const response = await authFetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Gagal keluar dari akun.");
      clearTabSession();
      router.replace("/login");
    } catch (error) {
      setNotice(error.message || "Gagal keluar dari akun.");
    }
  }

  async function confirmPayment(order) {
    setConfirmingPayment(true);
    setConfirmError("");
    try {
      const response = await authFetch(`/api/payments/${order.id}/confirm`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Pembayaran gagal dikonfirmasi.");
      setNotice(`Pembayaran ${order.number} dikonfirmasi.`);
      setConfirm(null);
      try {
        await refreshAdminData();
      } catch (error) {
        setNotice(error.message || "Data pesanan gagal diperbarui.");
      }
    } catch (error) {
      setConfirmError(error.message || "Pembayaran gagal dikonfirmasi.");
    } finally {
      setConfirmingPayment(false);
    }
  }

  function requestPaymentConfirmation(order) {
    setConfirmError("");
    setConfirm({ kind: "payment", order });
  }

  async function toggleMenu(menu) {
    try {
      const response = await authFetch(`/api/menus/${menu.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ available: !menu.available }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Status menu gagal diperbarui.");
      setNotice(`Status menu ${menu.name} diperbarui`);
      setConfirm(null);
      await refreshAdminData();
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
      await refreshAdminData();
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
      await refreshAdminData();
    } catch (error) {
      setNotice(error.message);
    }
  }

  function openOperationDialog(type, defaults = {}) {
    const today = getJakartaDateKey();
    setActionPopover(null);
    setOperationDialog({ type, item: defaults.id ? defaults : null, order: defaults.order || null });
    setOperationError("");

    if (type === "expenses") {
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
      setNotice(type === "closings" ? "Closing harian berhasil dicatat." : "Data berhasil disimpan.");
      setOperationDialog(null);
      await refreshAdminData();
    } catch (error) {
      setNotice(error.message || (type === "closings" ? "Closing harian gagal dilakukan." : "Data gagal disimpan."));
    }
  }

  async function closeDaily() {
    if (savingOperation || !adminDataLoaded || !today || todayClosing) return;

    setSavingOperation(true);
    try {
      await saveOperation("closings", { date: getJakartaDateKey(), note: "" });
    } finally {
      setSavingOperation(false);
    }
  }

  async function submitOperationDialog(event) {
    event.preventDefault();
    if (!operationDialog || savingOperation) return;

    const { type, item, order } = operationDialog;
    const form = operationForm;
    if (type === "cancel") {
      const reasonError = getCancellationReasonError(form.reason);
      if (reasonError) {
        setOperationError(reasonError);
        return;
      }
    }
    setOperationError("");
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
        try {
          await refreshAdminData();
        } catch (error) {
          setNotice(error.message || "Data pesanan gagal diperbarui.");
        }
        return;
      }

      let data;
      if (type === "expenses") {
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
        throw new Error("Jenis operasi tidak valid.");
      }

      await saveOperation(type, data);
    } catch (error) {
      if (type === "cancel") setOperationError(error.message || "Pesanan gagal dibatalkan.");
      else setNotice(error.message || "Data gagal disimpan.");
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
      await refreshAdminData();
    } catch (error) {
      setNotice(error.message || "Data gagal dihapus.");
    }
  }

  async function saveSettings(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form.entries());
    setSavingSettings(true);
    try {
      const response = await authFetch("/api/admin/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "settings", data }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Pengaturan gagal disimpan.");
      setNotice("Pengaturan sistem berhasil disimpan.");
      setSettingsDialog(false);
      await refreshAdminData();
    } catch (error) {
      setNotice(error.message || "Pengaturan gagal disimpan.");
    } finally {
      setSavingSettings(false);
    }
  }

  function openSettingsDialog() {
    setSettingsForm({
      name: settings.name || "",
      address: settings.address || "",
      openTime: settings.openTime || "08:00",
      closeTime: settings.closeTime || "21:00",
    });
    setSettingsDialog(true);
  }

  async function toggleUserActive(user) {
    try {
      const response = await authFetch("/api/admin/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "users",
          data: { ...user, active: !user.active },
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Status pengguna gagal diperbarui.");
      setNotice(`Pengguna ${user.name} ${user.active ? "dinonaktifkan" : "diaktifkan"}.`);
      setConfirm(null);
      await refreshAdminData();
    } catch (error) {
      setNotice(error.message || "Status pengguna gagal diperbarui.");
    }
  }

  function performConfirmedAction() {
    if (confirm.kind === "payment") confirmPayment(confirm.order);
    else if (confirm.kind === "menu-delete") deleteMenu(confirm.menu);
    else if (confirm.kind === "menu-availability") toggleMenu(confirm.menu);
    else if (confirm.kind === "expense-delete") deleteOperation("expenses", confirm.id);
    else if (confirm.kind === "user-status") toggleUserActive(confirm.user);
    else if (confirm.kind === "logout") logout();
  }

  function exportReport() {
    if (active === "Rekap Penjualan" && financialReport) {
      const rows = [
        ["Periode", `${financialReport.startDate} - ${financialReport.endDate}`],
        ["Pendapatan Kotor", financialReport.gross],
        ["Total Pengeluaran", financialReport.expenses],
        ["Pendapatan Bersih", financialReport.net],
        [],
        ["Nomor", "Waktu", "Metode", "Pembayaran", "Total"],
        ...financialReport.orders.map((order) => [
          order.number,
          new Date(order.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }),
          order.method,
          order.paymentStatus,
          order.amount,
        ]),
      ];
      const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `laporan-sipenyet-${financialReport.startDate}-${financialReport.endDate}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      return;
    }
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

  const filteredOrders = filterOrders(orders, search, orderFilter);
  const orderFilterCounts = getOrderFilterCounts(orders);
  const menuCategories = [...new Set(menus.map((menu) => menu.category))].sort((a, b) => a.localeCompare(b, "id"));
  const settings = operations.settings || {};
  const visibleExpenses = (operations.expenses || []).filter((item) => expenseCategory === "Semua" || item.category === expenseCategory);
  const visibleExpenseTotal = visibleExpenses.reduce((total, item) => total + Number(item.amount), 0);
  const todayClosing = today ? (operations.closings || []).find((item) => String(item.date).slice(0, 10) === today) : null;
  const lowStockItems = (operations.inventory || []).filter((item) => item.quantity <= item.minimum);
  const unpaidOrders = orders.filter((order) => order.payment.status !== "DIBAYAR" && order.status !== "DIBATALKAN");
  const notifications = [
    ...unpaidOrders.map((order) => ({ id: `payment-${order.id}`, type: "payment", order })),
    ...lowStockItems.map((item) => ({ id: `stock-${item.id}`, type: "stock", item })),
  ];
  const alertCount = unpaidOrders.length + lowStockItems.length;
  const operationTitle = operationDialog ? {
    expenses: operationDialog.item ? "Edit Biaya Operasional" : "Tambah Biaya Operasional",
    users: "Tambah Pengguna",
    cancel: "Batalkan Pesanan",
  }[operationDialog.type] : "";
  const confirmTitle = confirm?.kind === "payment"
    ? "Konfirmasi Pembayaran"
    : confirm?.kind === "logout"
      ? "Keluar dari Admin"
      : confirm?.kind === "user-status"
        ? "Ubah Status Pengguna"
        : "Konfirmasi Tindakan";
  const confirmIsDestructive = confirm?.kind === "menu-delete"
    || confirm?.kind === "expense-delete"
    || (confirm?.kind === "user-status" && confirm.user.active);
  const confirmMessage = confirm?.kind === "payment"
    ? `Tandai pembayaran tunai pesanan ${confirm.order.number} sebagai lunas?`
    : confirm?.kind === "menu-availability"
      ? `${confirm.menu.available ? "Tandai habis" : "Tersedia kembali"} menu "${confirm.menu.name}"?`
      : confirm?.kind === "user-status"
        ? `Pengguna ${confirm.user.name} akan ${confirm.user.active ? "dinonaktifkan" : "diaktifkan"}.`
        : confirm?.kind === "logout"
          ? "Apakah Anda yakin ingin keluar dari akun admin?"
    : confirm?.kind === "menu-delete"
      ? `Menu "${confirm.menu.name}" akan dihapus permanen.`
        : "Data biaya ini akan dihapus permanen.";
  const confirmAction = confirm?.kind === "payment"
    ? "Ya, Konfirmasi"
    : confirm?.kind === "menu-availability"
      ? confirm.menu.available ? "Tandai Habis" : "Aktifkan Menu"
      : confirm?.kind === "user-status"
        ? confirm.user.active ? "Nonaktifkan" : "Aktifkan"
        : confirm?.kind === "logout"
          ? "Keluar"
          : "Ya, Hapus";

  return (
    <main className={`dashboard-shell${active === "Dashboard" ? " owner-dashboard-shell" : ""}`}>
      <aside className="sidebar">
        <div className="brand dashboard-brand"><div className="brand-mark"><img src="/sipenyet-logo.webp" alt="Logo SIPENYET" /></div><div><strong>SIPENYET</strong><span>{active === "Dashboard" ? "Owner Warung" : "Admin"}</span></div></div>
        <nav>
          {navItems.map(([label, Icon]) => <button key={label} className={`${active === label ? "active" : ""}${active === "Dashboard" && label === "Dashboard" ? " owner-dashboard-active" : ""}`} disabled={!active} onClick={() => selectTab(label)}><Icon size={18} />{label}</button>)}
          <button type="button" className="mobile-nav-logout" onClick={() => setConfirm({ kind: "logout" })}><LogOut size={18} />Keluar</button>
        </nav>
        <button className="logout" onClick={() => setConfirm({ kind: "logout" })}><LogOut size={19} />Keluar</button>
      </aside>

      <section className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <span>{active === "Dashboard" ? "Ringkasan Eksekutif · Pemilik Warung" : "Selamat datang kembali"}</span>
            <h1>{active === "Dashboard" ? "Dashboard Owner" : active || "Memuat..."}</h1>
          </div>
          <div className="header-actions">
            {active === "Dashboard" && (
              <span className="owner-period-chip">
                Periode: {new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", month: "short", year: "numeric" }).format(new Date())}
              </span>
            )}
            <button type="button" className={active === "Dashboard" ? "owner-notification-button" : ""} aria-label={`Notifikasi (${alertCount})`} onClick={() => setNotificationDialog(true)}>
              <Bell size={19} />
              {alertCount > 0 && (active === "Dashboard" ? <b className="owner-notification-count">{alertCount}</b> : <b />)}
            </button>
            <button type="button" className="mobile-logout" onClick={() => setConfirm({ kind: "logout" })}>
              <LogOut size={16} />
              <span>Keluar</span>
            </button>
          </div>
        </header>
        {!active && <section className="table-card" role="status">Memuat halaman...</section>}
        {notice && <div className="admin-notice">{notice}<button onClick={() => setNotice("")}>×</button></div>}
        {adminLoadError && (adminDataLoaded || active !== "Dashboard") && (
          <div className="admin-load-error" role="alert">
            <span>{adminLoadError}{adminDataLoaded ? " Data terakhir tetap ditampilkan." : ""}</span>
            <button type="button" onClick={() => load().catch(() => {})}>Coba lagi</button>
          </div>
        )}

        {active === "Dashboard" && (
          adminDataLoaded ? (
            <OwnerDashboardPanel
              orders={orders}
              menus={menus}
              operations={operations}
              onSelectTab={selectTab}
              onOpenMenu={(menu) => openMenuDialog("detail", menu)}
              onOpenReport={(startDate, endDate) => {
                setCustomStartDate(startDate);
                setCustomEndDate(endDate);
                setReportPeriod("custom");
                selectTab("Rekap Penjualan");
              }}
            />
          ) : (
            <section className="owner-dashboard-state" role="status">
              <span className="owner-dashboard-spinner" />
              <strong>{adminLoadError ? "Dashboard belum dapat dimuat" : "Memuat ringkasan dashboard..."}</strong>
              <p>{adminLoadError || "Menghubungkan data pesanan, pembayaran, menu, dan persediaan."}</p>
              {adminLoadError && <button type="button" onClick={() => load().catch(() => {})}>Coba lagi</button>}
            </section>
          )
        )}

        {active === "Pesanan" && (
          <section className="table-card">
            <div className="table-toolbar orders-toolbar">
              <div><h2>Daftar Pesanan</h2><p className="orders-subtitle">Pantau pembayaran, persetujuan, dan status dapur.</p></div>
              <label className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nomor atau menu..." aria-label="Cari pesanan" /></label>
            </div>
            <div className="orders-filters" role="group" aria-label="Filter status pesanan">
              {ORDER_FILTERS.map(({ key, label }) => (
                <button
                  type="button"
                  key={key}
                  className={orderFilter === key ? "active" : ""}
                  aria-pressed={orderFilter === key}
                  onClick={() => setOrderFilter(key)}
                >
                  {label}<span>{orderFilterCounts[key]}</span>
                </button>
              ))}
            </div>
            <div className="table-wrap"><table className="orders-table"><thead><tr><th>Nomor</th><th>Layanan</th><th>Rincian</th><th>Pembayaran</th><th>Persetujuan Owner</th><th>Status Dapur</th><th>Aksi</th></tr></thead><tbody>
              <ShowMore
                key={`${active}-${search}-${orderFilter}`}
                items={filteredOrders}
                renderItem={(order) => (
                  <tr key={order.id}>
                    <td><strong>{order.number}</strong><small>{new Date(order.createdAt).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" })}</small></td>
                    <td>{order.serviceType === "DINE_IN" ? `Meja ${order.tableNumber}` : "Takeaway"}</td>
                    <td>{order.items.map((item) => `${item.quantity}x ${item.name}`).join(", ")}</td>
                    <td>
                      <span className={`pill ${order.payment.status === "DIBAYAR" ? "paid" : "pending"}`}>{order.payment.status.replaceAll("_", " ")}</span>
                      <small className="orders-payment-method">{order.payment.method}</small>
                      {canConfirmCashPayment(order) && <small className="orders-payment-hint">Menunggu konfirmasi tunai</small>}
                    </td>
                    <td><span className={`pill approval-${getOwnerApprovalStatus(order).toLowerCase()}`}>{getOwnerApprovalStatus(order)}</span></td>
                    <td><span className={`pill kitchen-${getKitchenDisplayStatus(order).toLowerCase().replaceAll(" ", "-")}`}>{getKitchenDisplayStatus(order)}</span></td>
                    <td>
                      {canConfirmCashPayment(order) && <button className="order-approve-button" type="button" onClick={() => requestPaymentConfirmation(order)}>Setujui</button>}
                      {canCancelCashOrder(order) && <button className="order-cancel-button" type="button" onClick={() => openOperationDialog("cancel", { order })}>Batalkan</button>}
                      <div className="row-menu">
                        <button
                          className="icon-button small"
                          type="button"
                          aria-label={`Tindakan ${order.number}`}
                          aria-haspopup="menu"
                          aria-expanded={actionPopover?.id === `order-${order.id}`}
                          onClick={(event) => toggleActionPopover(event, { id: `order-${order.id}`, type: "order", order })}
                        >
                          <MoreHorizontal size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
                renderMore={(remaining, onClick, expanded) => (
                  <tr><td colSpan={7}><button className="load-more-button" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button></td></tr>
                )}
              />
              {filteredOrders.length === 0 && <tr><td className="orders-empty" colSpan={7}>Tidak ada pesanan untuk filter ini.</td></tr>}
            </tbody></table></div>
          </section>
        )}

        {active === "Pembayaran" && (
          <section className="table-card"><div className="table-toolbar"><h2>Daftar Pembayaran</h2></div><div className="table-wrap"><table><thead><tr><th>Nomor</th><th>Metode</th><th>Status</th><th>Nominal</th><th>Aksi</th></tr></thead><tbody><ShowMore items={orders} renderItem={(order) => <tr key={order.id}><td><strong>{order.number}</strong></td><td>{order.payment.method}</td><td><span className={`pill ${order.payment.status === "DIBAYAR" ? "paid" : "pending"}`}>{order.payment.status.replaceAll("_", " ")}</span></td><td>Rp{order.payment.amount.toLocaleString("id-ID")}</td><td><button className="text-action" onClick={() => setPaymentDialog(order)}>{order.payment.status === "DIBAYAR" ? "Lihat Bukti" : "Detail Pembayaran"}</button>{canConfirmCashPayment(order) &&           <button className="text-action" onClick={() => requestPaymentConfirmation(order)}>Konfirmasi</button>}</td></tr>} renderMore={(remaining, onClick, expanded) => <tr><td colSpan={5}><button className="load-more-button" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button></td></tr>} /></tbody></table></div></section>
        )}

        {active === "Riwayat Transaksi" && (
          <section className="table-card"><div className="table-toolbar"><h2>Riwayat Transaksi</h2><button className="primary-button compact" onClick={exportReport}><Download size={16} /> Ekspor</button></div><div className="table-wrap"><table><thead><tr><th>Nomor</th><th>Tanggal</th><th>Status Pesanan</th><th>Pembayaran</th><th>Total</th></tr></thead><tbody><ShowMore items={orders} renderItem={(order) => <tr key={order.id}><td><strong>{order.number}</strong></td><td>{new Date(order.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</td><td>{order.status}</td><td>{order.payment.status.replaceAll("_", " ")}</td><td>Rp{order.payment.amount.toLocaleString("id-ID")}</td></tr>} renderMore={(remaining, onClick, expanded) => <tr><td colSpan={5}><button className="load-more-button" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button></td></tr>} /></tbody></table></div></section>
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
                  <div className="menu-image menu-admin-photo">
                    {menu.image ? <img src={menu.image} alt={menu.name} /> : <span>{menu.emoji}</span>}
                  </div>
                  <div className="menu-admin-details">
                    <span>{menu.category} · {menu.available ? "Tersedia" : "Habis"}</span>
                    <h3>{menu.name}</h3>
                    <strong>Rp{menu.price.toLocaleString("id-ID")}</strong>
                  </div>
                  <div className="menu-admin-actions">
                    <button onClick={() => openMenuDialog("detail", menu)}>Detail</button>
                    <button onClick={() => openMenuDialog("edit", menu)}>Edit</button>
                    <button onClick={() => setConfirm({ kind: "menu-availability", menu })}>{menu.available ? "Tandai Habis" : "Tersedia"}</button>
                    <button onClick={() => setConfirm({ kind: "menu-delete", menu })}>Hapus</button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {active === "Persediaan" && <InventoryPanel />}

        {active === "Biaya Operasional" && (
          <div className="expense-page">
            <div className="stat-grid expense-summary-grid">
              <article><div className="stat-icon red"><WalletCards size={20} /></div><div><span>Total Pengeluaran Hari Ini</span><strong>{formatRupiah(operations.expenseSummary?.today)}</strong></div></article>
              <article><div className="stat-icon amber"><CalendarCheck size={20} /></div><div><span>Total Pengeluaran Bulan Ini</span><strong>{formatRupiah(operations.expenseSummary?.month)}</strong></div></article>
            </div>
            <section className="table-card">
              <div className="table-toolbar expense-toolbar">
                <h2>Daftar Pengeluaran</h2>
                <div className="expense-toolbar-actions">
                  <label className="finance-filter">Kategori
                    <select value={expenseCategory} onChange={(event) => setExpenseCategory(event.target.value)}>
                      <option>Semua</option>
                      {expenseCategories.map((category) => <option key={category}>{category}</option>)}
                    </select>
                  </label>
                  <button className="primary-button compact" onClick={() => openOperationDialog("expenses")}><Plus size={16} /> Tambah Biaya</button>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Tanggal</th><th>Kategori</th><th>Nama</th><th>Nominal</th><th>Aksi</th></tr></thead>
                  <tbody>
                    {visibleExpenses.length === 0 ? (
                      <tr><td colSpan={5} className="expense-empty">Belum ada biaya untuk kategori ini.</td></tr>
                    ) : <ShowMore
                      key={expenseCategory}
                      items={visibleExpenses}
                      renderItem={(item) => (
                        <tr key={item.id}>
                          <td>{formatDate(item.date)}</td><td>{item.category}</td><td>{item.name}</td><td>{formatRupiah(item.amount)}</td>
                          <td className="row-menu">
                            <button
                              className="icon-button small"
                              type="button"
                              aria-label={`Tindakan biaya ${item.name}`}
                              aria-haspopup="menu"
                              aria-expanded={actionPopover?.id === `expense-${item.id}`}
                              onClick={(event) => toggleActionPopover(event, { id: `expense-${item.id}`, type: "expense", item })}
                            >
                              <MoreHorizontal size={17} />
                            </button>
                          </td>
                        </tr>
                      )}
                      renderMore={(remaining, onClick, expanded) => <tr><td colSpan={5}><button className="load-more-button" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button></td></tr>}
                    />}
                  </tbody>
                  {visibleExpenses.length > 0 && <tfoot>
                    <tr><th colSpan="3">Total daftar pengeluaran</th><th>{formatRupiah(visibleExpenseTotal)}</th><th /></tr>
                  </tfoot>}
                </table>
              </div>
            </section>
          </div>
        )}

        {active === "Rekap Penjualan" && (
          <section className="table-card finance-report">
            <div className="table-toolbar finance-toolbar">
              <h2>Rincian Laba Rugi</h2>
              <div className="finance-toolbar-actions">
                <label className="finance-filter">Periode
                  <select value={reportPeriod} onChange={(event) => {
                    const nextPeriod = event.target.value;
                    if (nextPeriod === "custom" && !customStartDate) {
                      const today = jakartaDate();
                      setCustomStartDate(today);
                      setCustomEndDate(today);
                    }
                    setReportPeriod(nextPeriod);
                  }}>
                    <option value="today">Hari Ini</option>
                    <option value="week">Minggu Ini</option>
                    <option value="month">Bulan Ini</option>
                    <option value="custom">Pilih Tanggal</option>
                  </select>
                </label>
                <button className="primary-button compact" onClick={exportReport}><Download size={16} /> Ekspor CSV</button>
                <button className="primary-button compact" onClick={() => window.print()}><Printer size={16} /> Cetak Laporan</button>
              </div>
            </div>
            {reportPeriod === "custom" && (
              <div className="custom-date-range">
                <label>Dari tanggal<input type="date" value={customStartDate} onChange={(event) => setCustomStartDate(event.target.value)} /></label>
                <label>Sampai tanggal<input type="date" value={customEndDate} onChange={(event) => setCustomEndDate(event.target.value)} /></label>
              </div>
            )}
            {financeError && <p className="finance-error" role="alert">{financeError}</p>}
            <div className="stat-grid finance-summary-grid">
              <article><div className="stat-icon green"><CircleDollarSign size={20} /></div><div><span>PENDAPATAN KOTOR</span><strong>{formatRupiah(financialReport?.gross)}</strong><small>Dari {financialReport?.paidCount || 0} transaksi lunas</small></div></article>
              <article><div className="stat-icon red"><WalletCards size={20} /></div><div><span>TOTAL PENGELUARAN</span><strong>{formatRupiah(financialReport?.expenses)}</strong><small>Dari {financialReport?.expenseCount || 0} catatan biaya</small></div></article>
              <article><div className={`stat-icon ${financialReport?.net < 0 ? "red" : "green"}`}><TrendingUp size={20} /></div><div><span>PENDAPATAN BERSIH</span><strong>{formatRupiah(financialReport?.net)}</strong><small><span className={`finance-margin ${financialReport?.net < 0 ? "loss" : "profit"}`}>{financialReport?.net < 0 ? "Rugi" : `Margin ${financialReport?.margin ?? 0}%`}</span></small></div></article>
            </div>
            <div className="finance-period">{financialReport ? `${formatDate(financialReport.startDate)} – ${formatDate(financialReport.endDate)}` : financeLoading ? "Memuat laporan..." : "Laporan belum tersedia"}</div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Nomor</th><th>Waktu</th><th>Metode</th><th>Pembayaran</th><th>Total</th></tr></thead>
                <tbody>
                  <ShowMore
                    key={`${reportPeriod}-${customStartDate}-${customEndDate}`}
                    items={financialReport?.orders || []}
                    renderItem={(order) => (
                    <tr key={order.id}>
                      <td><strong>{order.number}</strong></td>
                      <td>{new Date(order.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</td>
                      <td>{order.method}</td>
                      <td><span className={`pill ${order.paymentStatus === "DIBAYAR" ? "paid" : "pending"}`}>{order.paymentStatus.replaceAll("_", " ")}</span></td>
                      <td>{formatRupiah(order.amount)}</td>
                    </tr>
                    )}
                    renderMore={(remaining, onClick, expanded) => <tr><td colSpan={5}><button className="load-more-button" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button></td></tr>}
                  />
                </tbody>
              </table>
              {!financeLoading && !financeError && !financialReport?.orders?.length && <p className="expense-empty">Tidak ada transaksi pada periode ini.</p>}
            </div>
          </section>
        )}

        {active === "Closing Harian" && (
          <section className="table-card">
            <div className="table-toolbar">
              <div>
                <h2>Closing Harian</h2>
                <p className="daily-closing-date">{today ? `Periode ${formatDate(today)} (WIB)` : "Memuat periode closing..."}</p>
              </div>
              <button
                type="button"
                className="primary-button compact"
                onClick={closeDaily}
                disabled={!adminDataLoaded || !today || savingOperation || Boolean(todayClosing)}
              >
                {savingOperation ? "Memproses..." : todayClosing ? "Sudah Ditutup" : "Tutup Hari Ini"}
              </button>
            </div>
            {todayClosing && (
              <section className="daily-closing-result" aria-label="Hasil closing hari ini" role="status">
                <div className="daily-closing-result-heading">
                  <span>SELESAI</span>
                  <h3>Closing harian tercatat</h3>
                  <p>{formatDate(todayClosing.date)} · {formatClosingTime(todayClosing.createdAt)} WIB</p>
                </div>
                <div className="daily-closing-result-totals">
                  <div><span>Penjualan</span><strong>{formatRupiah(todayClosing.sales)}</strong></div>
                  <div><span>Pengeluaran</span><strong>{formatRupiah(todayClosing.expenses)}</strong></div>
                  <div><span>Hasil bersih</span><strong>{formatRupiah(todayClosing.net)}</strong></div>
                </div>
              </section>
            )}
            <div className="table-wrap">
              <table>
                <thead><tr><th>Tanggal</th><th>Penjualan</th><th>Pengeluaran</th><th>Bersih</th><th>Catatan</th></tr></thead>
                <tbody>
                  <ShowMore
                    items={operations.closings || []}
                    renderItem={(item) => (
                      <tr key={item.id}>
                        <td>{formatDate(item.date)}</td>
                        <td>{formatRupiah(item.sales)}</td>
                        <td>{formatRupiah(item.expenses)}</td>
                        <td>{formatRupiah(item.net)}</td>
                        <td>{item.note || "-"}</td>
                      </tr>
                    )}
                    renderMore={(remaining, onClick, expanded) => (
                      <tr><td colSpan={5}><button className="load-more-button" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button></td></tr>
                    )}
                  />
                </tbody>
              </table>
              {adminDataLoaded && !operations.closings?.length && <p className="daily-closing-empty">Belum ada riwayat closing.</p>}
            </div>
          </section>
        )}

        {active === "Audit Log" && (
          <section className="table-card"><div className="table-toolbar"><h2>Audit Log</h2></div><div className="table-wrap"><table><thead><tr><th>Waktu</th><th>Tindakan</th><th>Detail</th></tr></thead><tbody><ShowMore items={operations.audit || []} renderItem={(item) => <tr key={item.id}><td>{new Date(item.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</td><td><span className="pill">{item.action}</span></td><td>{item.detail}</td></tr>} renderMore={(remaining, onClick, expanded) => <tr><td colSpan={3}><button className="load-more-button" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button></td></tr>} /></tbody></table></div></section>
        )}

        {active === "Kelola Pengguna" && (
          <section className="table-card"><div className="table-toolbar"><h2>Pengguna Internal</h2><button className="primary-button compact" onClick={() => openOperationDialog("users")}><Plus size={16} /> Tambah Pengguna</button></div><div className="table-wrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead><tbody><ShowMore items={operations.users || []} renderItem={(item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.email}</td><td>{item.role}</td><td><span className={`pill ${item.active ? "paid" : "pending"}`}>{item.active ? "Aktif" : "Nonaktif"}</span></td><td><button className="text-action" onClick={() => setConfirm({ kind: "user-status", user: item })}>{item.active ? "Nonaktifkan" : "Aktifkan"}</button></td></tr>} renderMore={(remaining, onClick, expanded) => <tr><td colSpan={5}><button className="load-more-button" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button></td></tr>} /></tbody></table></div></section>
        )}

        {active === "Pengaturan Sistem" && (
          <section className="table-card">
            <div className="table-toolbar"><h2>Pengaturan Warung</h2><button className="primary-button compact" onClick={openSettingsDialog}>Edit Pengaturan</button></div>
            <dl className="settings-summary">
              <div><dt>Nama Warung</dt><dd>{settings.name || "Belum diatur"}</dd></div>
              <div><dt>Alamat</dt><dd>{settings.address || "Belum diatur"}</dd></div>
              <div><dt>Jam Operasional</dt><dd>{settings.openTime || "08:00"} – {settings.closeTime || "21:00"}</dd></div>
            </dl>
          </section>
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
                <div className="menu-dialog-photo menu-dialog-detail-photo">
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
              {operationDialog.type === "expenses" && (
                <>
                  <p className="admin-dialog-description">{operationDialog.item ? "Perbarui rincian biaya operasional." : "Catat pengeluaran agar tercakup dalam laporan dan closing."}</p>
                  <div className="admin-form-grid">
                    <label>Tanggal<input type="date" value={operationForm.date} onChange={(event) => setOperationForm({ ...operationForm, date: event.target.value })} required /></label>
                    <label>Kategori<select value={operationForm.category} onChange={(event) => setOperationForm({ ...operationForm, category: event.target.value })} required>
                      {!expenseCategories.includes(operationForm.category) && operationForm.category && <option value={operationForm.category}>{operationForm.category}</option>}
                      {expenseCategories.map((category) => <option key={category} value={category}>{category}</option>)}
                    </select></label>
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

              {operationDialog.type === "cancel" && (
                <>
                  <p className="admin-dialog-description">Pesanan tunai <strong>{operationDialog.order.number}</strong> akan dibatalkan. Tindakan ini tidak dapat dibatalkan.{operationDialog.order.payment.status === "DIBAYAR" ? " Pengembalian uang perlu diproses secara manual." : ""}</p>
                  <label>Alasan pembatalan<textarea value={operationForm.reason} onChange={(event) => setOperationForm({ ...operationForm, reason: event.target.value })} minLength={3} maxLength={500} rows={4} required /></label>
                  {operationError && <p className="form-error" role="alert">{operationError}</p>}
                </>
              )}

              <footer className="menu-dialog-footer">
                <button type="button" onClick={() => setOperationDialog(null)} disabled={savingOperation}>Batal</button>
                <button className={`primary-button compact${operationDialog.type === "cancel" ? " danger-button" : ""}`} type="submit" disabled={savingOperation}>
                  {savingOperation ? "Menyimpan..." : operationDialog.type === "cancel" ? "Batalkan Pesanan" : operationDialog.item ? "Simpan Perubahan" : "Simpan"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {orderDialog && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setOrderDialog(null)}>
          <section className="menu-dialog admin-operation-dialog" role="dialog" aria-modal="true" aria-labelledby="order-dialog-title">
            <header className="menu-dialog-header">
              <div><span className="admin-dialog-eyebrow">RINCIAN PESANAN</span><h2 id="order-dialog-title">{orderDialog.number}</h2></div>
              <button type="button" aria-label="Tutup" onClick={() => setOrderDialog(null)}>×</button>
            </header>
            <div className="order-dialog-summary">
              <span>Status: <strong>{orderDialog.status}</strong></span>
              <span>Pembayaran: <strong>{orderDialog.payment.status.replaceAll("_", " ")}</strong></span>
              <span>Metode: <strong>{orderDialog.payment.method}</strong></span>
              <span>Waktu: <strong>{new Date(orderDialog.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</strong></span>
              <span>Layanan: <strong>{orderDialog.serviceType === "DINE_IN" ? `Makan di tempat · Meja ${orderDialog.tableNumber}` : "Takeaway"}</strong></span>
            </div>
            <div className="order-dialog-items">
              <h3>Item Pesanan</h3>
              {orderDialog.items.map((item, index) => (
                <div key={`${item.name}-${index}`}>
                  <span>{item.quantity} × {item.name}</span>
                  <strong>Rp{(item.unitPrice * item.quantity).toLocaleString("id-ID")}</strong>
                </div>
              ))}
              {orderDialog.note && <p>Catatan: {orderDialog.note}</p>}
              <div className="order-dialog-total"><span>Total</span><strong>Rp{orderDialog.payment.amount.toLocaleString("id-ID")}</strong></div>
            </div>
            <footer className="menu-dialog-footer"><button type="button" onClick={() => setOrderDialog(null)}>Tutup</button></footer>
          </section>
        </div>
      )}

      {paymentDialog && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setPaymentDialog(null)}>
          <section className="menu-dialog admin-operation-dialog" role="dialog" aria-modal="true" aria-labelledby="payment-dialog-title">
            <header className="menu-dialog-header">
              <div>
                <span className="admin-dialog-eyebrow">DETAIL TRANSAKSI</span>
                <h2 id="payment-dialog-title">{paymentDialog.payment.status === "DIBAYAR" ? "Bukti Pembayaran" : "Detail Pembayaran"}</h2>
              </div>
              <button type="button" aria-label="Tutup" onClick={() => setPaymentDialog(null)}>×</button>
            </header>
            <div className="payment-proof-summary">
              <div><span>Nomor Pesanan</span><strong>{paymentDialog.number}</strong></div>
              <div><span>Status</span><strong>{paymentDialog.payment.status.replaceAll("_", " ")}</strong></div>
              <div><span>Metode</span><strong>{paymentDialog.payment.method}</strong></div>
              <div><span>Nominal</span><strong>Rp{paymentDialog.payment.amount.toLocaleString("id-ID")}</strong></div>
              <div><span>Pesanan dibuat</span><strong>{new Date(paymentDialog.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</strong></div>
              {paymentDialog.payment.transactionId && <div><span>Referensi transaksi</span><strong>{paymentDialog.payment.transactionId}</strong></div>}
              {paymentDialog.payment.transactionStatus && <div><span>Status gateway</span><strong>{paymentDialog.payment.transactionStatus.replaceAll("_", " ")}</strong></div>}
              {paymentDialog.payment.expiresAt && paymentDialog.payment.status !== "DIBAYAR" && <div><span>Batas pembayaran</span><strong>{new Date(paymentDialog.payment.expiresAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</strong></div>}
            </div>
            {paymentDialog.payment.method === "QRIS" && paymentDialog.payment.status === "MENUNGGU" && (
              <div className="payment-proof-qr">
                {paymentDialog.payment.qrContent
                  ? <QRCodeSVG value={paymentDialog.payment.qrContent} size={180} />
                  : <p>QRIS transaksi ini tidak tersedia.</p>}
                <p>QRIS untuk pesanan {paymentDialog.number}</p>
              </div>
            )}
            {paymentDialog.payment.status === "DIBAYAR" && paymentDialog.payment.method === "QRIS" && (
              <p className="payment-proof-note">Pembayaran QRIS tercatat lunas. Referensi transaksi di atas dapat digunakan untuk mencocokkan pembayaran.</p>
            )}
            {paymentDialog.payment.method === "Tunai" && paymentDialog.payment.status === "DIBAYAR" && (
              <p className="payment-proof-note">Pembayaran tunai telah dicatat lunas oleh admin.</p>
            )}
            <footer className="menu-dialog-footer">
              <button type="button" onClick={() => setPaymentDialog(null)}>Tutup</button>
              {canConfirmCashPayment(paymentDialog) && (
                <button type="button" className="primary-button compact" onClick={() => { requestPaymentConfirmation(paymentDialog); setPaymentDialog(null); }}>Konfirmasi Pembayaran</button>
              )}
            </footer>
          </section>
        </div>
      )}

      {notificationDialog && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setNotificationDialog(false)}>
          <section className="menu-dialog admin-operation-dialog" role="dialog" aria-modal="true" aria-labelledby="notification-dialog-title">
            <header className="menu-dialog-header">
              <div><span className="admin-dialog-eyebrow">SIPENYET · ADMIN</span><h2 id="notification-dialog-title">Notifikasi</h2></div>
              <button type="button" aria-label="Tutup" onClick={() => setNotificationDialog(false)}>×</button>
            </header>
            <div className="notification-list">
              <ShowMore
                key="notifications"
                items={notifications}
                renderItem={(notification) => notification.type === "payment" ? (
                  <button key={notification.id} type="button" onClick={() => { selectTab("Pembayaran"); setNotificationDialog(false); }}>
                    <strong>Pembayaran belum lunas</strong><span>Pesanan {notification.order.number} · {notification.order.payment.method}</span>
                  </button>
                ) : (
                  <button key={notification.id} type="button" onClick={() => { selectTab("Persediaan"); setNotificationDialog(false); }}>
                    <strong>Stok hampir habis</strong><span>{notification.item.name} · tersisa {notification.item.quantity} {notification.item.unit}</span>
                  </button>
                )}
                renderMore={(remaining, onClick, expanded) => (
                  <button className="load-more-button notification-load-more" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button>
                )}
              />
              {alertCount === 0 && <p>Tidak ada notifikasi baru.</p>}
            </div>
          </section>
        </div>
      )}

      {settingsDialog && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !savingSettings && setSettingsDialog(false)}>
          <section className="menu-dialog admin-operation-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-dialog-title">
            <header className="menu-dialog-header">
              <div><span className="admin-dialog-eyebrow">SIPENYET · ADMIN</span><h2 id="settings-dialog-title">Edit Pengaturan Warung</h2></div>
              <button type="button" aria-label="Tutup" onClick={() => setSettingsDialog(false)} disabled={savingSettings}>×</button>
            </header>
            <form className="menu-editor settings-form" onSubmit={saveSettings}>
              <label>Nama Warung<input name="name" value={settingsForm.name || ""} onChange={(event) => setSettingsForm({ ...settingsForm, name: event.target.value })} maxLength={100} required /></label>
              <label>Alamat<textarea name="address" value={settingsForm.address || ""} onChange={(event) => setSettingsForm({ ...settingsForm, address: event.target.value })} maxLength={500} rows={3} /></label>
              <div className="admin-form-grid">
                <label>Jam Buka<input name="openTime" type="time" value={settingsForm.openTime || ""} onChange={(event) => setSettingsForm({ ...settingsForm, openTime: event.target.value })} /></label>
                <label>Jam Tutup<input name="closeTime" type="time" value={settingsForm.closeTime || ""} onChange={(event) => setSettingsForm({ ...settingsForm, closeTime: event.target.value })} /></label>
              </div>
              <footer className="menu-dialog-footer">
                <button type="button" onClick={() => setSettingsDialog(false)} disabled={savingSettings}>Batal</button>
                <button className="primary-button compact" type="submit" disabled={savingSettings}>{savingSettings ? "Menyimpan..." : "Simpan Pengaturan"}</button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {confirm && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !confirmingPayment && setConfirm(null)}>
          <section className="confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
            <span className={`admin-confirm-mark${confirmIsDestructive ? " destructive" : ""}`}>{confirmIsDestructive ? "!" : "✓"}</span>
            <h2 id="confirm-dialog-title">{confirmTitle}</h2>
            <p>{confirmMessage}</p>
            {confirm?.kind === "payment" && confirmError && <p className="admin-confirm-error" role="alert">{confirmError}</p>}
            <div className="admin-confirm-actions">
              <button type="button" onClick={() => setConfirm(null)} disabled={confirmingPayment}>Batal</button>
              <button type="button" className={confirmIsDestructive ? "danger" : "confirm-primary"} onClick={performConfirmedAction} disabled={confirmingPayment}>
                {confirmingPayment ? "Memproses..." : confirmAction}
              </button>
            </div>
          </section>
        </div>
      )}
      {actionPopover && typeof document !== "undefined" && createPortal(
        <div
          className="admin-action-popover"
          role="menu"
          style={{ top: actionPopover.top, left: actionPopover.left }}
          onClick={(event) => event.stopPropagation()}
        >
          {actionPopover.type === "order" ? (
            <button type="button" role="menuitem" onClick={() => {
              setOrderDialog(actionPopover.order);
              setActionPopover(null);
            }}>
              Lihat Detail
            </button>
          ) : (
            <>
              <button type="button" role="menuitem" onClick={() => openOperationDialog("expenses", actionPopover.item)}>Edit</button>
              <button type="button" role="menuitem" onClick={() => {
                setConfirm({ kind: "expense-delete", id: actionPopover.item.id });
                setActionPopover(null);
              }}>
                Hapus
              </button>
            </>
          )}
        </div>,
        document.body,
      )}
    </main>
  );
}

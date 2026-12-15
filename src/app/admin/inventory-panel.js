"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { authFetch, clearTabSession } from "@/lib/client-auth";
import ShowMore from "./show-more";
import "./inventory-panel.css";

const movementTypes = [
  ["STOK_MASUK", "Barang masuk"],
  ["PEMAKAIAN_MANUAL", "Pemakaian manual"],
  ["TERBUANG", "Terbuang / rusak"],
  ["OPNAME", "Stok opname"],
];

function jakartaDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function formatQuantity(value) {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 }).format(Number(value || 0));
}

function movementLabel(type) {
  return movementTypes.find(([value]) => value === type)?.[1] || ({
    STOK_AWAL: "Stok awal",
    PEMAKAIAN_PESANAN: "Pemakaian pesanan",
    PEMBATALAN_PESANAN: "Pengembalian pesanan",
    PENYESUAIAN: "Penyesuaian lama",
  })[type] || type;
}

export default function InventoryPanel() {
  const router = useRouter();
  const [date, setDate] = useState(jakartaDate);
  const [data, setData] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const requestSequence = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestSequence.current;
    try {
      const expiryResponse = await authFetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "release-expired" }),
      });
      if (expiryResponse.status === 401 || expiryResponse.status === 403) {
        clearTabSession();
        router.replace("/login");
        return;
      }
      const expiryResult = await expiryResponse.json();
      if (!expiryResponse.ok) throw new Error(expiryResult.error || "Status pesanan kedaluwarsa gagal diperbarui.");
      const response = await authFetch(`/api/admin/inventory?date=${encodeURIComponent(date)}`, { cache: "no-store" });
      if (response.status === 401 || response.status === 403) {
        clearTabSession();
        router.replace("/login");
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Data persediaan gagal dimuat.");
      if (requestId !== requestSequence.current) return;
      setData(result);
      setError("");
    } catch (loadError) {
      if (requestId !== requestSequence.current) return;
      setError(loadError.message || "Data persediaan gagal dimuat.");
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [date, router]);

  useEffect(() => {
    const start = window.setTimeout(load, 0);
    const timer = window.setInterval(load, 10000);
    return () => {
      requestSequence.current += 1;
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    if (!dialog) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event) {
      if (event.key === "Escape" && !saving) setDialog(null);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [dialog, saving]);

  function openIngredientDialog() {
    setForm({ name: "", unit: "pcs", initialQuantity: "0", minimum: "0" });
    setDialog({ type: "ingredient" });
    setError("");
  }

  function openMovementDialog(ingredient = null) {
    setForm({
      ingredientId: ingredient?.id || data?.ingredients?.[0]?.id || "",
      type: "STOK_MASUK",
      quantity: "",
      note: "",
    });
    setDialog({ type: "movement", ingredient });
    setError("");
  }

  function openMinimumDialog(ingredient) {
    setForm({ ingredientId: ingredient.id, minimum: String(ingredient.minimum) });
    setDialog({ type: "minimum", ingredient });
    setError("");
  }

  function openRecipeDialog(menu = null) {
    const selected = menu || data?.menus?.[0];
    setForm({
      menuId: selected?.id || "",
      items: selected?.recipe?.length
        ? selected.recipe.map((item) => ({ ingredientId: item.ingredientId, quantity: String(item.quantity) }))
        : [{ ingredientId: "", quantity: "" }],
    });
    setDialog({ type: "recipe" });
    setError("");
  }

  function selectRecipeMenu(menuId) {
    const menu = data?.menus?.find((item) => item.id === menuId);
    setForm({
      ...form,
      menuId,
      items: menu?.recipe?.length
        ? menu.recipe.map((item) => ({ ingredientId: item.ingredientId, quantity: String(item.quantity) }))
        : [{ ingredientId: "", quantity: "" }],
    });
  }

  async function submit(event) {
    event.preventDefault();
    if (!dialog || saving) return;
    setSaving(true);
    setError("");
    try {
      const action = dialog.type === "ingredient"
        ? "create-ingredient"
        : dialog.type === "minimum"
          ? "set-minimum"
        : dialog.type === "movement"
          ? "movement"
          : "save-recipe";
      const payload = { action, ...form };
      const response = await authFetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Perubahan persediaan gagal disimpan.");
      setNotice(dialog.type === "ingredient"
        ? "Bahan dan saldo awal berhasil dicatat."
        : dialog.type === "minimum"
          ? "Batas minimum stok berhasil diperbarui."
        : dialog.type === "movement"
          ? "Transaksi stok berhasil dicatat ke riwayat."
          : "Resep menu berhasil disimpan.");
      setDialog(null);
      await load();
      router.refresh();
    } catch (submitError) {
      setError(submitError.message || "Perubahan persediaan gagal disimpan.");
    } finally {
      setSaving(false);
    }
  }

  const ingredients = data?.ingredients || [];
  const menus = data?.menus || [];
  const missingRecipes = data?.menusWithoutRecipe || [];
  const summary = data?.summary || [];
  const history = data?.history || [];

  return (
    <div className="inventory-panel">
      {notice && <div className="inventory-notice" role="status">{notice}<button type="button" onClick={() => setNotice("")}>Tutup</button></div>}
      {error && !dialog && <div className="inventory-error" role="alert">{error}<button type="button" onClick={load}>Coba lagi</button></div>}

      <section className="table-card">
        <div className="inventory-toolbar">
          <div>
            <h2>Stok Bahan</h2>
            <p>Setiap perubahan dicatat sebagai transaksi baru. Riwayat tidak dapat diedit atau dihapus.</p>
          </div>
          <div className="inventory-actions">
            <button type="button" className="primary-button compact" onClick={() => openRecipeDialog()}>Atur Resep Menu</button>
            <button type="button" className="primary-button compact" onClick={openIngredientDialog}>Tambah Bahan</button>
            <button type="button" className="primary-button compact" onClick={() => openMovementDialog()} disabled={!ingredients.length}>Catat Stok</button>
          </div>
        </div>

        {missingRecipes.length > 0 && (
          <div className="inventory-warning">
            <strong>{missingRecipes.length} menu belum memiliki resep bahan.</strong>
            <span>Pesanan menu ini belum bisa memotong stok otomatis: {missingRecipes.map((menu) => menu.name).join(", ")}.</span>
          </div>
        )}

        {loading && !data ? <p className="inventory-empty">Memuat persediaan…</p> : ingredients.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Bahan</th><th>Stok saat ini</th><th>Batas minimum</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
              <ShowMore
                items={ingredients}
                renderItem={(ingredient) => {
                  const low = ingredient.quantity <= ingredient.minimum;
                  return (
                    <tr key={ingredient.id}>
                      <td><strong>{ingredient.name}</strong></td>
                      <td>{formatQuantity(ingredient.quantity)} {ingredient.unit}</td>
                      <td>{formatQuantity(ingredient.minimum)} {ingredient.unit}</td>
                      <td><span className={`pill ${low ? "pending" : "paid"}`}>{ingredient.quantity === 0 ? "Habis" : low ? "Menipis" : "Cukup"}</span></td>
                      <td className="inventory-row-actions">
                        <button type="button" className="text-action" onClick={() => openMovementDialog(ingredient)}>Catat transaksi</button>
                        <button type="button" className="text-action" onClick={() => openMinimumDialog(ingredient)}>Atur minimum</button>
                      </td>
                    </tr>
                  );
                  }}
                  renderMore={(remaining, onClick, expanded) => <tr><td colSpan={5}><button className="load-more-button" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button></td></tr>}
                />
              </tbody>
            </table>
          </div>
        ) : <p className="inventory-empty">Belum ada bahan. Tambahkan bahan dan masukkan saldo awal terlebih dahulu.</p>}
      </section>

      <section className="table-card">
        <div className="inventory-toolbar">
          <div>
            <h2>Rekap Harian</h2>
            <p>Saldo awal + stok masuk + pengembalian − pemakaian − bahan terbuang ± hasil opname.</p>
          </div>
          <label className="inventory-date">Tanggal
            <input type="date" value={date} onChange={(event) => {
              setLoading(true);
              setDate(event.target.value);
            }} />
          </label>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Bahan</th><th>Saldo awal</th><th>Masuk</th><th>Pesanan</th><th>Pemakaian manual</th><th>Terbuang</th><th>Pengembalian</th><th>Opname ±</th><th>Saldo akhir</th></tr></thead>
            <tbody>
              <ShowMore
                key={date}
                items={summary}
                renderItem={(item) => (
                <tr key={item.ingredientId}>
                  <td><strong>{item.name}</strong></td>
                  <td>{formatQuantity(item.opening)} {item.unit}</td>
                  <td className="inventory-positive">+{formatQuantity(item.incoming)}</td>
                  <td className="inventory-negative">−{formatQuantity(item.orderUsage)}</td>
                  <td className="inventory-negative">−{formatQuantity(item.manualUsage)}</td>
                  <td className="inventory-negative">−{formatQuantity(item.waste)}</td>
                  <td className="inventory-positive">+{formatQuantity(item.returned)}</td>
                  <td className={item.adjustment >= 0 ? "inventory-positive" : "inventory-negative"}>{item.adjustment > 0 ? "+" : ""}{formatQuantity(item.adjustment)}</td>
                  <td><strong>{formatQuantity(item.closing)} {item.unit}</strong></td>
                </tr>
                )}
                renderMore={(remaining, onClick, expanded) => <tr><td colSpan={9}><button className="load-more-button" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button></td></tr>}
              />
              {!summary.length && <tr><td colSpan="9">Belum ada bahan untuk direkap.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="inventory-footnote">Selisih opname positif berarti jumlah fisik lebih dari catatan sistem; nilai negatif berarti kurang.</p>
      </section>

      <section className="table-card">
        <div className="inventory-toolbar">
          <div>
            <h2>Riwayat Stok</h2>
            <p>Transaksi pada {date}. Opname menyimpan selisih terhadap saldo sistem.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Waktu</th><th>Bahan</th><th>Jenis</th><th>Perubahan</th><th>Saldo setelah</th><th>Pesanan / Petugas</th><th>Catatan</th></tr></thead>
            <tbody>
              <ShowMore
                key={date}
                items={history}
                renderItem={(item) => (
                <tr key={item.id}>
                  <td>{new Date(item.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</td>
                  <td>{item.name}</td>
                  <td>{movementLabel(item.type)}</td>
                  <td className={item.quantity >= 0 ? "inventory-positive" : "inventory-negative"}>{item.quantity > 0 ? "+" : ""}{formatQuantity(item.quantity)} {item.unit}</td>
                  <td>{item.balanceAfter === null ? "—" : `${formatQuantity(item.balanceAfter)} ${item.unit}`}</td>
                  <td>{item.orderNumber || item.createdBy || "—"}</td>
                  <td>{item.note || "—"}</td>
                </tr>
                )}
                renderMore={(remaining, onClick, expanded) => <tr><td colSpan={7}><button className="load-more-button" type="button" onClick={onClick}>{expanded ? "Lihat lebih sedikit" : `Lihat lainnya (${remaining})`}</button></td></tr>}
              />
              {!history.length && <tr><td colSpan="7">Belum ada transaksi pada tanggal ini.</td></tr>}
            </tbody>
          </table>
        </div>
        {history.length === 500 && <p className="inventory-footnote">Menampilkan 500 transaksi terbaru untuk tanggal ini.</p>}
      </section>

      {dialog && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !saving && setDialog(null)}>
          <section className="menu-dialog admin-operation-dialog inventory-dialog" role="dialog" aria-modal="true" aria-labelledby="inventory-dialog-title">
            <header className="menu-dialog-header">
              <div>
                <span className="admin-dialog-eyebrow">SIPENYET · PERSEDIAAN</span>
                <h2 id="inventory-dialog-title">
                  {dialog.type === "ingredient" ? "Tambah Bahan" : dialog.type === "minimum" ? "Atur Batas Minimum" : dialog.type === "movement" ? "Catat Transaksi Stok" : "Atur Resep Menu"}
                </h2>
              </div>
              <button type="button" aria-label="Tutup" onClick={() => setDialog(null)} disabled={saving}>×</button>
            </header>

            <form className="menu-editor" onSubmit={submit}>
              {dialog.type === "ingredient" && (
                <>
                  <label>Nama bahan<input value={form.name || ""} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength={100} required /></label>
                  <label>Satuan dasar<input value={form.unit || ""} onChange={(event) => setForm({ ...form, unit: event.target.value })} maxLength={20} placeholder="Contoh: gram, ml, pcs" required /><small>Gunakan satu satuan yang konsisten untuk stok dan resep bahan ini.</small></label>
                  <div className="admin-form-grid">
                    <label>Saldo awal<input type="number" min="0" step="0.001" value={form.initialQuantity ?? ""} onChange={(event) => setForm({ ...form, initialQuantity: event.target.value })} required /></label>
                    <label>Batas minimum<input type="number" min="0" step="0.001" value={form.minimum ?? ""} onChange={(event) => setForm({ ...form, minimum: event.target.value })} required /></label>
                  </div>
                </>
              )}

              {dialog.type === "minimum" && (
                <>
                  <p className="admin-dialog-description">{dialog.ingredient.name} · saldo saat ini {formatQuantity(dialog.ingredient.quantity)} {dialog.ingredient.unit}</p>
                  <label>Batas minimum<input type="number" min="0" step="0.001" value={form.minimum ?? ""} onChange={(event) => setForm({ ...form, minimum: event.target.value })} required /></label>
                  <small>Mengubah batas minimum hanya memperbarui pengaturan peringatan, bukan riwayat pergerakan stok.</small>
                </>
              )}

              {dialog.type === "movement" && (
                <>
                  <label>Bahan<select value={form.ingredientId || ""} onChange={(event) => setForm({ ...form, ingredientId: event.target.value })} required>
                    {ingredients.map((ingredient) => <option key={ingredient.id} value={ingredient.id}>{ingredient.name} · saldo {formatQuantity(ingredient.quantity)} {ingredient.unit}</option>)}
                  </select></label>
                  <label>Jenis transaksi<select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value, quantity: "" })}>
                    {movementTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select></label>
                  <label>{form.type === "OPNAME" ? "Jumlah fisik setelah dihitung" : "Jumlah"}
                    <input type="number" min="0" step="0.001" value={form.quantity ?? ""} onChange={(event) => setForm({ ...form, quantity: event.target.value })} required />
                    {form.type === "OPNAME" && <small>Jumlah yang dimasukkan adalah hitungan fisik. Sistem mencatat selisihnya sebagai transaksi baru.</small>}
                  </label>
                  <label>Alasan / catatan<textarea value={form.note || ""} onChange={(event) => setForm({ ...form, note: event.target.value })} maxLength={500} rows={3} placeholder="Contoh: pembelian pemasok, bahan rusak, atau hasil hitung fisik" required /></label>
                </>
              )}

              {dialog.type === "recipe" && (
                <>
                  <p className="admin-dialog-description">Takaran bahan yang dicatat akan dikurangi otomatis ketika pesanan menu dibuat. Takaran harus menggunakan satuan bahan yang sama.</p>
                  <label>Menu<select value={form.menuId || ""} onChange={(event) => selectRecipeMenu(event.target.value)} required>
                    <option value="">Pilih menu</option>
                    {menus.map((menu) => <option key={menu.id} value={menu.id}>{menu.name}</option>)}
                  </select></label>
                  {(form.items || []).map((item, index) => (
                    <div className="inventory-recipe-row" key={`recipe-${index}`}>
                      <label>Bahan<select value={item.ingredientId} onChange={(event) => setForm({
                        ...form,
                        items: form.items.map((row, rowIndex) => rowIndex === index ? { ...row, ingredientId: event.target.value } : row),
                      })} required>
                        <option value="">Pilih bahan</option>
                        {ingredients.map((ingredient) => <option key={ingredient.id} value={ingredient.id}>{ingredient.name} ({ingredient.unit})</option>)}
                      </select></label>
                      <label>Takaran per porsi<input type="number" min="0.001" step="0.001" value={item.quantity} onChange={(event) => setForm({
                        ...form,
                        items: form.items.map((row, rowIndex) => rowIndex === index ? { ...row, quantity: event.target.value } : row),
                      })} required /></label>
                      <button type="button" className="inventory-remove-row" onClick={() => setForm({
                        ...form,
                        items: form.items.filter((_, rowIndex) => rowIndex !== index),
                      })} disabled={form.items.length <= 1}>Hapus</button>
                    </div>
                  ))}
                  <button type="button" className="text-action" onClick={() => setForm({ ...form, items: [...form.items, { ingredientId: "", quantity: "" }] })} disabled={!ingredients.length}>+ Tambah bahan resep</button>
                </>
              )}

              {error && <p className="inventory-error" role="alert">{error}</p>}
              <footer className="menu-dialog-footer">
                <button type="button" onClick={() => setDialog(null)} disabled={saving}>Batal</button>
                <button className="primary-button compact" type="submit" disabled={saving || (dialog.type === "recipe" && (!menus.length || !ingredients.length))}>
                  {saving ? "Menyimpan..." : "Simpan"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

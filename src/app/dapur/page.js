"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChefHat, Clock3, CheckCircle2, Volume2, VolumeX, Mic, RotateCcw, LogOut, Bell, X } from "lucide-react";
import { authFetch, clearTabSession, getTabRole } from "@/lib/client-auth";

function dayKey(date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(date));
}

export default function KitchenPage() {
  const router = useRouter();
  const [orders, setOrders] = useState([]);
  const [tab, setTab] = useState(null);
  const [today, setToday] = useState(null);
  const [recapMode, setRecapMode] = useState("HARIAN");
  const [voice, setVoice] = useState(true);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const geminiAudioRef = useRef(null);
  const playbackTokenRef = useRef(0);
  const ttsCacheRef = useRef(new Map());
  const pendingTtsRef = useRef(new Map());
  const lastManualSpeechRef = useRef({ id: null, locked: false });
  const speechDebounceRef = useRef(null);
  const knownOrderIdsRef = useRef(null);
  const autoSpeechOrderRef = useRef(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setToday(dayKey(Date.now()));
      const savedTab = window.sessionStorage.getItem("sipenyet_kitchen_active_tab");
      setTab(savedTab === "RIWAYAT" ? "RIWAYAT" : "ANTREAN");
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  function selectTab(nextTab) {
    setTab(nextTab);
    window.sessionStorage.setItem("sipenyet_kitchen_active_tab", nextTab);
  }

  async function load() {
    const response = await authFetch("/api/orders", { cache: "no-store" });
    if (response.status === 401 || response.status === 403) {
      clearTabSession();
      router.replace("/login");
      return;
    }
    const data = await response.json();
    const nextOrders = (data.orders || []).filter((order) => order.payment?.status === "DIBAYAR");
    setOrders(nextOrders);

    if (knownOrderIdsRef.current === null) {
      knownOrderIdsRef.current = new Set(nextOrders.map((order) => order.id));
      return;
    }

    const newOrder = [...nextOrders]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .find((order) =>
        !knownOrderIdsRef.current.has(order.id) &&
        ["DITERIMA", "DIPROSES"].includes(order.status)
      );

    knownOrderIdsRef.current = new Set(nextOrders.map((order) => order.id));
    if (newOrder && autoSpeechOrderRef.current !== newOrder.id) {
      autoSpeechOrderRef.current = newOrder.id;
      speak(newOrder, false);
      window.setTimeout(() => {
        if (autoSpeechOrderRef.current === newOrder.id) autoSpeechOrderRef.current = null;
      }, 500);
    }
  }

  useEffect(() => {
    if (getTabRole() !== "DAPUR") {
      router.replace("/login");
      return;
    }
    const timerLoad = window.setTimeout(load, 0);
    const timer = setInterval(load, 4000);
    return () => { window.clearTimeout(timerLoad); clearInterval(timer); };
  }, [router]);

  useEffect(() => {
    if (!logoutConfirm) return;
    function closeOnEscape(event) {
      if (event.key === "Escape" && !loggingOut) setLogoutConfirm(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [logoutConfirm, loggingOut]);

  async function logout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      const response = await authFetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Gagal keluar dari akun dapur.");
      clearTabSession();
      setLogoutConfirm(false);
      router.replace("/login");
    } catch (error) {
      setLogoutError(error.message || "Gagal menghubungi server. Coba lagi.");
    } finally {
      setLoggingOut(false);
    }
  }

  function toggleVoice() {
    if (voice) {
      playbackTokenRef.current++;
      if (geminiAudioRef.current) {
        geminiAudioRef.current.pause();
        geminiAudioRef.current = null;
      }
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      setNotice("Suara dapur dimatikan");
    }
    setVoice((current) => !current);
  }

  async function changeStatus(order, status) {
    setUpdatingOrderId(order.id);
    try {
      const response = await authFetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Status pesanan gagal diperbarui");
      setOrders((current) => current.map((item) => item.id === order.id ? data.order : item));
      setNoticeError(false);
      setNotice(status === "DIPROSES"
        ? `Pesanan ${order.number} mulai dimasak`
        : `Pesanan ${order.number} selesai`);
    } catch (error) {
      setNoticeError(true);
      setNotice(error.message);
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function speak(order, manual = true) {
    if (!voice) {
      setNotice("Suara dapur sedang dimatikan");
      return;
    }

    const items = order.items.map((item) => `${item.quantity} ${item.name}`).join(", ");
    const table = order.serviceType === "DINE_IN" && order.tableNumber
      ? ` Meja ${order.tableNumber}.`
      : "";
    const text = `Pesanan nomor ${order.number.replace("SP-", "")}.${table} ${items}.${order.note ? ` Catatan: ${order.note}.` : ""}`;
    if (manual) {
      if (lastManualSpeechRef.current.id === order.id && lastManualSpeechRef.current.locked) return;
      lastManualSpeechRef.current = { id: order.id, locked: true };
      if (speechDebounceRef.current) window.clearTimeout(speechDebounceRef.current);
      speechDebounceRef.current = window.setTimeout(() => {
        lastManualSpeechRef.current.locked = false;
      }, 1200);
    }
    const playbackToken = ++playbackTokenRef.current;

    if (geminiAudioRef.current) {
      geminiAudioRef.current.pause();
      geminiAudioRef.current.currentTime = 0;
      geminiAudioRef.current = null;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();

    let data = ttsCacheRef.current.get(text);
    if (!data) {
    try {
      let pending = pendingTtsRef.current.get(text);
      if (!pending) {
        pending = authFetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        }).then(async (response) => {
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.error);
          return payload;
        }).finally(() => pendingTtsRef.current.delete(text));
        pendingTtsRef.current.set(text, pending);
      }
      data = await pending;
      ttsCacheRef.current.set(text, data);
      if (ttsCacheRef.current.size > 100) {
        ttsCacheRef.current.delete(ttsCacheRef.current.keys().next().value);
      }
    } catch (error) {
      if (playbackToken !== playbackTokenRef.current) return;
      browserFallback(text, error.message);
      return;
    }
    }

    if (playbackToken !== playbackTokenRef.current) return;
    const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
    geminiAudioRef.current = audio;
    audio.onended = () => {
      if (geminiAudioRef.current === audio) geminiAudioRef.current = null;
    };
    audio.onerror = () => {
      if (geminiAudioRef.current === audio) {
        geminiAudioRef.current = null;
        browserFallback(text, "Audio Gemini tidak dapat diputar");
      }
    };

    try {
      await audio.play();
      setNotice(`Pesanan ${order.number} dibacakan dengan Gemini TTS`);
    } catch (error) {
      if (geminiAudioRef.current === audio) {
        geminiAudioRef.current = null;
        browserFallback(text, error.message);
      }
    }
  }

  function browserFallback(text, reason) {
    if (!("speechSynthesis" in window)) {
      setNotice(`Suara Gemini tidak tersedia: ${reason}`);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "id-ID";
    utterance.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const indonesianVoice = voices.find((voice) => /^id(-|_)/i.test(voice.lang)) ||
      voices.find((voice) => voice.lang?.toLowerCase().startsWith("id"));
    if (indonesianVoice) utterance.voice = indonesianVoice;
    window.speechSynthesis.speak(utterance);
    setNotice(`Gemini TTS tidak tersedia, menggunakan suara browser`);
  }

  function recognize() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return setNotice("Browser tidak mendukung Speech Recognition");
    const recognition = new SpeechRecognition();
    recognition.lang = "id-ID";
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onresult = async (event) => {
      const text = event.results[0][0].transcript.toLowerCase();
      const match = text.match(/(?:pesanan|nomor)\s*(?:nomor\s*)?(\d+)/);
      if (!match) return setNotice("Perintah tidak dikenali");
      const order = orders.find((item) => item.number.endsWith(match[1]));
      if (!order) return setNotice("Nomor pesanan tidak ditemukan");
      if (text.includes("diproses")) changeStatus(order, "DIPROSES");
      else if (text.includes("selesai")) changeStatus(order, "SELESAI");
      else setNotice("Sebutkan \"diproses\" atau \"selesai\"");
    };
    recognition.start();
  }

  const todayKey = today;
  const queue = orders.filter((order) => ["DITERIMA", "DIPROSES"].includes(order.status));
  const terminal = orders.filter((order) => ["SELESAI", "DIBATALKAN"].includes(order.status));
  const history = todayKey ? terminal.filter((order) => dayKey(order.updatedAt) === todayKey) : [];
  const historyByDay = new Map();
  for (const order of terminal) {
    const key = dayKey(order.updatedAt);
    if (todayKey && key === todayKey) continue;
    const entry = historyByDay.get(key) || { selesai: 0, dibatalkan: 0 };
    entry[order.status === "SELESAI" ? "selesai" : "dibatalkan"] += 1;
    historyByDay.set(key, entry);
  }
  const previousDays = [...historyByDay.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const thisMonth = todayKey ? todayKey.slice(0, 7) : null;
  const historyByMonth = new Map();
  for (const order of terminal) {
    const key = dayKey(order.updatedAt).slice(0, 7);
    const entry = historyByMonth.get(key) || { selesai: 0, dibatalkan: 0 };
    entry[order.status === "SELESAI" ? "selesai" : "dibatalkan"] += 1;
    historyByMonth.set(key, entry);
  }
  const previousMonths = [...historyByMonth.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const received = orders.filter((order) => order.status === "DITERIMA").length;
  const processing = orders.filter((order) => order.status === "DIPROSES").length;
  const completed = todayKey ? orders.filter((order) => order.status === "SELESAI" && dayKey(order.updatedAt) === todayKey).length : 0;
  const visible = tab === "ANTREAN" ? queue : history;


  return (
    <main className="kitchen-shell">
      <header className="kitchen-header">
        <div className="brand"><div className="brand-mark"><img src="/sipenyet-logo.webp" alt="Logo SIPENYET" /></div><div><strong>SIPENYET</strong><span>Dashboard Dapur</span></div></div>
        <div className="kitchen-actions"><button className={voice ? "voice-active" : ""} onClick={toggleVoice}>{voice ? <Volume2 size={19} /> : <VolumeX size={19} />}Suara {voice ? "Aktif" : "Off"}</button><button onClick={() => { setLogoutError(""); setLogoutConfirm(true); }}><LogOut size={18} />Keluar</button></div>
      </header>
      <div className="kitchen-content">
        <div className="kitchen-stat-grid">
          <article><div className="stat-icon amber"><Bell size={21} /></div><div><span>Pesanan Baru</span><strong>{received}</strong></div></article>
          <article><div className="stat-icon red"><ChefHat size={21} /></div><div><span>Sedang Diproses</span><strong>{processing}</strong></div></article>
          <article><div className="stat-icon green"><CheckCircle2 size={21} /></div><div><span>Selesai Hari Ini</span><strong>{completed}</strong></div></article>
        </div>
        <div className="kitchen-toolbar">
          <nav><button className={tab === "ANTREAN" ? "active" : ""} disabled={!tab} onClick={() => selectTab("ANTREAN")}>Antrean Aktif <span>{queue.length}</span></button><button className={tab === "RIWAYAT" ? "active" : ""} disabled={!tab} onClick={() => selectTab("RIWAYAT")}>Riwayat <span>{history.length}</span></button></nav>
          <button className={`mic-button ${listening ? "listening" : ""}`} onClick={recognize}><Mic size={18} />{listening ? "Mendengarkan..." : "Perintah Suara"}</button>
        </div>
        {notice && <div className={`kitchen-notice ${noticeError ? "error" : ""}`} role="status">{notice}</div>}
        {tab ? (
          <section className="order-cards">
            {visible.map((order) => (
            <article className={`kitchen-order ${order.status.toLowerCase()}`} key={order.id}>
              <header><div><span className={`order-status-dot ${order.status.toLowerCase()}`} />#{order.number}</div><time><Clock3 size={14} />{new Date(order.createdAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</time></header>
              <div className="kitchen-order-type">{order.serviceType === "DINE_IN" ? `Dine-in · Meja ${order.tableNumber}` : "Takeaway"}</div>
              <div className="kitchen-items">{order.items.map((item) => <div key={item.menuId}><strong>{item.quantity}x</strong><span>{item.name}</span></div>)}</div>
              {order.note && <div className="kitchen-note"><b>Catatan:</b> {order.note}</div>}
              <footer>
                <button className="sound-button" onClick={() => speak(order)}><Volume2 size={17} /><RotateCcw size={13} /></button>
                {order.status === "DITERIMA" && <>
                  <button className="process-button" onClick={() => changeStatus(order, "DIPROSES")} disabled={updatingOrderId === order.id}>{updatingOrderId === order.id ? "Memproses..." : "Mulai Proses"}</button>
                </>}
                {order.status === "DIPROSES" && <button className="finish-button" onClick={() => changeStatus(order, "SELESAI")} disabled={updatingOrderId === order.id}><CheckCircle2 size={17} />{updatingOrderId === order.id ? "Memproses..." : "Selesai"}</button>}
              </footer>
            </article>
            ))}
            {!visible.length && <div className="kitchen-empty"><ChefHat size={40} /><h2>Tidak ada pesanan</h2><p>{tab === "RIWAYAT" ? "Belum ada pesanan selesai hari ini." : "Pesanan baru akan muncul otomatis di sini."}</p></div>}
          </section>
        ) : (
          <section className="order-cards" role="status">
            <div className="kitchen-empty">Memuat daftar pesanan...</div>
          </section>
        )}
        {tab === "RIWAYAT" && (() => {
          const todayEntry = { selesai: completed, dibatalkan: history.filter((order) => order.status === "DIBATALKAN").length };
          const monthEntry = historyByMonth.get(thisMonth) || todayEntry;
          const rows = recapMode === "HARIAN"
            ? [
                { key: "today", label: "Hari ini", ...todayEntry, now: true },
                ...previousDays.map(([key, entry]) => ({
                  key,
                  label: new Date(`${key}T00:00:00+07:00`).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
                  ...entry,
                })),
              ]
            : [
                { key: "month", label: "Bulan ini", ...monthEntry, now: true },
                ...previousMonths.filter(([key]) => key !== thisMonth).map(([key, entry]) => ({
                  key,
                  label: new Date(`${key}-01T00:00:00+07:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
                  ...entry,
                })),
              ];
          const totalSelesai = rows.reduce((sum, row) => sum + row.selesai, 0);
          const totalBatal = rows.reduce((sum, row) => sum + row.dibatalkan, 0);
          return (
            <section className="table-card kitchen-recap">
              <div className="table-toolbar">
                <div><h2>{recapMode === "HARIAN" ? "Rekap Harian" : "Rekap Bulanan"}</h2><p>Dihitung dari pesanan selesai dan dibatalkan, zona waktu Asia/Jakarta.</p></div>
                <nav className="kitchen-recap-nav">
                  <button className={recapMode === "HARIAN" ? "active" : ""} onClick={() => setRecapMode("HARIAN")}>Harian</button>
                  <button className={recapMode === "BULANAN" ? "active" : ""} onClick={() => setRecapMode("BULANAN")}>Bulanan</button>
                </nav>
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>{recapMode === "HARIAN" ? "Tanggal" : "Bulan"}</th><th className="num">Selesai</th><th className="num">Dibatalkan</th></tr></thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.key} className={row.now ? "is-current" : ""}>
                        <td>{row.now ? <strong>{row.label}</strong> : row.label}</td>
                        <td className="num">{row.selesai}</td>
                        <td className="num">{row.dibatalkan}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><td>Total {recapMode === "HARIAN" ? "hari tercatat" : "bulan tercatat"}</td><td className="num">{totalSelesai}</td><td className="num">{totalBatal}</td></tr></tfoot>
                </table>
              </div>
            </section>
          );
        })()}
      </div>
      {logoutConfirm && (
        <div
          className="modal-backdrop kitchen-logout-backdrop"
          role="presentation"
          onMouseDown={(event) => event.target === event.currentTarget && !loggingOut && setLogoutConfirm(false)}
        >
          <section className="kitchen-logout-modal" role="alertdialog" aria-modal="true" aria-labelledby="kitchen-logout-title" aria-describedby="kitchen-logout-message">
            <header>
              <span className="kitchen-logout-icon"><LogOut size={16} /></span>
              <h2 id="kitchen-logout-title">Keluar dari Dashboard Dapur?</h2>
              <button type="button" aria-label="Tutup" disabled={loggingOut} onClick={() => setLogoutConfirm(false)}><X size={16} /></button>
            </header>
            <p id="kitchen-logout-message">Sesi dapur saat ini akan diakhiri dan Anda harus masuk kembali untuk memantau antrean pesanan.</p>
            {logoutError && <p className="kitchen-logout-error" role="alert">{logoutError}</p>}
            <div className="kitchen-logout-actions">
              <button type="button" disabled={loggingOut} onClick={() => setLogoutConfirm(false)}>Batal</button>
              <button type="button" className="confirm-logout" disabled={loggingOut} onClick={logout}>{loggingOut ? "Keluar..." : "Keluar"}</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

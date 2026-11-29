// The "Chia sẻ" panel: creates a read-only link for the open trip and keeps it up to date automatically.
// app.js calls the returned `changed()` after every save and every switch of trip.

import { SHARES_KEY, buildSnapshot, snapshotKey, parseShares, withShare, withoutShare, shareLink, createShareClient } from "./share.js";
import { SUPABASE_URL, SUPABASE_KEY, PUBLIC_PAGE } from "./share-config.js";

// On the real site (or a local dev server) link next to this page; anywhere else (the Android app) use the public page.
const linkBase = () => (/^(localhost|127\.0\.0\.1|vuongwork\.github\.io)$/.test(location.hostname) ? location.href : PUBLIC_PAGE);

const PUSH_DELAY_MS = 2000;
const $ = (id) => document.getElementById(id);

export function initShare({ getTripId, getTripById }) {
  const panel = $("share-panel");
  const client = createShareClient({ url: SUPABASE_URL, key: SUPABASE_KEY });
  if (!client.configured) { panel.hidden = true; return { changed() {} }; }

  let shares;
  try { shares = parseShares(localStorage.getItem(SHARES_KEY)); } catch { shares = {}; }
  const saveShares = () => { try { localStorage.setItem(SHARES_KEY, JSON.stringify(shares)); } catch { /* link would be lost on reload */ } };

  const lastPushed = new Map(); // tripId -> snapshotKey already on the server
  const timers = new Map();
  let confirmStop = false;
  let note = "";

  const setNote = (text) => { note = text; $("share-status").textContent = text; };

  function render() {
    const share = shares[getTripId()];
    $("share-create").hidden = Boolean(share);
    $("share-active").hidden = !share;
    $("share-link").value = share ? shareLink(linkBase(), share.id) : "";
    $("share-stop").textContent = confirmStop ? "Bấm lại để ngừng chia sẻ" : "Ngừng chia sẻ";
    $("share-status").textContent = note;
  }

  async function push(tripId) {
    const share = shares[tripId];
    const trip = getTripById(tripId);
    if (!share || !trip) return;
    const snapshot = buildSnapshot(trip);
    const key = snapshotKey(snapshot);
    if (lastPushed.get(tripId) === key) return;
    try {
      const ok = await client.push(share.id, share.token, snapshot);
      if (!ok) {
        shares = withoutShare(shares, tripId);
        saveShares();
        if (tripId === getTripId()) setNote("Link đã bị xóa trên máy chủ. Hãy tạo link mới.");
      } else {
        lastPushed.set(tripId, key);
        if (tripId === getTripId()) setNote("Đã cập nhật cho người xem.");
      }
    } catch {
      if (tripId === getTripId()) setNote("Chưa gửi được (mất mạng?). Sẽ gửi lại khi bạn sửa tiếp hoặc có mạng.");
    }
    render();
  }

  function schedulePush() {
    const tripId = getTripId();
    if (!shares[tripId]) return;
    clearTimeout(timers.get(tripId));
    timers.set(tripId, setTimeout(() => { timers.delete(tripId); push(tripId); }, PUSH_DELAY_MS));
  }

  $("share-create").addEventListener("click", async () => {
    const tripId = getTripId();
    const trip = getTripById(tripId);
    if (!trip?.members.length) { setNote("Hãy thêm người vào buổi trước khi chia sẻ."); return; }
    setNote("Đang tạo link…");
    try {
      const snapshot = buildSnapshot(trip);
      const { id, token } = await client.create(snapshot);
      shares = withShare(shares, tripId, { id, token });
      saveShares();
      lastPushed.set(tripId, snapshotKey(snapshot));
      confirmStop = false;
      setNote("Đã tạo link. Gửi cho mọi người; mỗi lần bạn sửa, số liệu tự cập nhật.");
    } catch {
      setNote("Không tạo được link. Kiểm tra mạng rồi thử lại.");
    }
    render();
  });

  // Copy: Clipboard API first, then the old execCommand route (works in WebViews and over non-secure origins).
  $("share-copy").addEventListener("click", async () => {
    const input = $("share-link");
    let copied = false;
    try { await navigator.clipboard.writeText(input.value); copied = true; } catch { /* try the fallback */ }
    if (!copied) {
      try { input.focus(); input.select(); input.setSelectionRange(0, input.value.length); copied = document.execCommand("copy"); } catch { /* manual copy below */ }
    }
    setNote(copied ? "Đã sao chép link." : "Không tự sao chép được. Hãy nhấn giữ vào ô link rồi chọn Sao chép.");
  });

  // Send: the phone's share sheet (Zalo, Messenger…). Shown only where the browser or the app offers one.
  if (typeof navigator.share === "function") $("share-send").hidden = false;
  $("share-send").addEventListener("click", async () => {
    const trip = getTripById(getTripId());
    try {
      await navigator.share({ title: "Tiền cần đóng", text: `${trip?.name?.trim() || "Chia tiền"}: xem số tiền bạn cần đóng`, url: $("share-link").value });
    } catch (error) {
      if (error?.name !== "AbortError") setNote("Không mở được bảng chia sẻ. Hãy dùng Sao chép link.");
    }
  });

  $("share-stop").addEventListener("click", async () => {
    const tripId = getTripId();
    const share = shares[tripId];
    if (!share) return;
    if (!confirmStop) { confirmStop = true; render(); return; }
    confirmStop = false;
    clearTimeout(timers.get(tripId));
    try {
      await client.remove(share.id, share.token);
      shares = withoutShare(shares, tripId);
      saveShares();
      lastPushed.delete(tripId);
      setNote("Đã ngừng chia sẻ. Link cũ không còn xem được.");
    } catch {
      setNote("Không ngừng được (mất mạng?). Link vẫn còn hiệu lực, hãy thử lại.");
    }
    render();
  });

  window.addEventListener("online", schedulePush);
  render();
  schedulePush(); // links made by an older version get upgraded to the current snapshot format

  return {
    changed() {
      confirmStop = false;
      note = "";
      render();
      schedulePush();
    },
  };
}

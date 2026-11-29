// Backup file: the whole current trip + payment info + evidence photos in one JSON, so a long trip survives
// a cleared browser, a reinstalled app or a new phone. Pure functions; app.js does the I/O.

import { loadTrip } from "./trip.js";
import { normalizePayment } from "./payment.js";

export const BACKUP_APP = "chia-tien-nhom";
export const BACKUP_VERSION = 1;
export const LAST_BACKUP_KEY = "public-tools:expense-splitter:last-backup";

const PHOTO_URL = /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;

/** photos: { [evidenceId]: dataUrl }. Photos not referenced by the trip are left out. */
export function buildBackup({ trip, payment, photos = {}, now = new Date() }) {
  const kept = {};
  for (const id of trip.evidence ?? []) if (typeof photos[id] === "string" && PHOTO_URL.test(photos[id])) kept[id] = photos[id];
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    trip,
    payment: normalizePayment(payment),
    photos: kept,
  };
}

/**
 * Reads a backup file's text. Returns { ok: true, trip, payment, photos, exportedAt } or { ok: false, error }.
 * The trip goes through the same validation as saved data, so a damaged or hand-edited file can never
 * put the app into a broken state.
 */
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, error: "File không phải bản sao lưu hợp lệ." }; }
  if (!data || data.app !== BACKUP_APP) return { ok: false, error: "File này không phải bản sao lưu của Chia Tiền Nhóm." };
  if (!Number.isInteger(data.version) || data.version > BACKUP_VERSION) {
    return { ok: false, error: "Bản sao lưu từ phiên bản mới hơn. Hãy cập nhật app rồi thử lại." };
  }
  const { trip, warning } = loadTrip(JSON.stringify(data.trip ?? null), null);
  if (warning) return { ok: false, error: "Dữ liệu trong bản sao lưu bị hỏng." };
  const photos = {};
  const source = data.photos && typeof data.photos === "object" ? data.photos : {};
  for (const id of trip.evidence) {
    if (Object.hasOwn(source, id) && typeof source[id] === "string" && PHOTO_URL.test(source[id])) photos[id] = source[id];
  }
  return {
    ok: true,
    trip,
    payment: normalizePayment(data.payment),
    photos,
    exportedAt: typeof data.exportedAt === "string" ? data.exportedAt : "",
  };
}

/** "data:image/jpeg;base64,…" → Blob */
export function dataUrlToBlob(dataUrl) {
  const [head, body] = dataUrl.split(",");
  const type = /^data:([^;]+)/.exec(head)?.[1] ?? "application/octet-stream";
  const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type });
}

export function backupFileName(date) {
  const p = (n) => String(n).padStart(2, "0");
  return `chia-tien-nhom-backup_${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}.json`;
}

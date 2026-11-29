// The library: every trip (buổi) the user has made, kept until they delete it. Pure functions;
// app.js does the storage. Shape: { currentId, trips: [{ id, createdAt, trip }] } (oldest first).

import { emptyTrip, loadTrip } from "./trip.js";

export const LIBRARY_KEY = "public-tools:expense-splitter:library:v1";
const LIBRARY_VERSION = 1;
const LIBRARY_WARNING = "Dữ liệu đã lưu bị hỏng nên không đọc được. Bạn có thể bắt đầu buổi mới.";

export const isBlankTrip = (t) => !t.name.trim() && !t.members.length && !t.expenses.length && !(t.evidence ?? []).length;

const defaultId = () => crypto.randomUUID();
const entry = (trip, id, now) => ({ id, createdAt: now.toISOString(), trip });

/** A library holding one empty trip. */
export function freshLibrary({ newId = defaultId, now = new Date() } = {}) {
  const first = entry(emptyTrip(), newId(), now);
  return { currentId: first.id, trips: [first] };
}

/**
 * Reads the saved library. First visit after an update has no library yet: the single trip saved by older
 * versions (v2 / v1 keys) becomes its first entry, so nothing the user already entered is lost.
 * Returns { library, warning }.
 */
export function loadLibrary(libraryJson, v2Json, v1Json, { newId = defaultId, now = new Date() } = {}) {
  if (libraryJson == null) {
    const { trip, warning } = loadTrip(v2Json, v1Json);
    const first = entry(trip, newId(), now);
    return { library: { currentId: first.id, trips: [first] }, warning };
  }
  try {
    const data = JSON.parse(libraryJson);
    if (data && data.version === LIBRARY_VERSION && Array.isArray(data.trips)) {
      const trips = [];
      const seen = new Set();
      for (const item of data.trips) {
        if (!item || typeof item.id !== "string" || seen.has(item.id)) throw new Error("bad entry");
        const { trip, warning } = loadTrip(JSON.stringify(item.trip ?? null), null);
        if (warning) throw new Error("bad trip");
        seen.add(item.id);
        trips.push({ id: item.id, createdAt: typeof item.createdAt === "string" ? item.createdAt : now.toISOString(), trip });
      }
      if (trips.length) {
        const currentId = trips.some((t) => t.id === data.currentId) ? data.currentId : trips.at(-1).id;
        return { library: { currentId, trips }, warning: null };
      }
    }
  } catch { /* fall through */ }
  return { library: freshLibrary({ newId, now }), warning: LIBRARY_WARNING };
}

export const serializeLibrary = (library) => JSON.stringify({ version: LIBRARY_VERSION, ...library });

export const currentEntry = (library) => library.trips.find((t) => t.id === library.currentId);

export function updateCurrent(library, trip) {
  return { ...library, trips: library.trips.map((t) => (t.id === library.currentId ? { ...t, trip } : t)) };
}

export function switchTo(library, id) {
  return library.trips.some((t) => t.id === id) ? { ...library, currentId: id } : library;
}

/** Adds a trip and makes it current. The previous current trip stays in the library as it was. */
export function addTrip(library, trip = emptyTrip(), { newId = defaultId, now = new Date() } = {}) {
  const added = entry(trip, newId(), now);
  return { currentId: added.id, trips: [...library.trips, added] };
}

/**
 * Deletes one trip. If it was the current one, the neighbour becomes current. Deleting the last trip leaves
 * a single empty one, so the app always has something to show.
 */
export function removeTrip(library, id, { newId = defaultId, now = new Date() } = {}) {
  const index = library.trips.findIndex((t) => t.id === id);
  if (index < 0) return library;
  const trips = library.trips.filter((t) => t.id !== id);
  if (!trips.length) return freshLibrary({ newId, now });
  const currentId = library.currentId === id ? trips[Math.min(index, trips.length - 1)].id : library.currentId;
  return { currentId, trips };
}

/** Every evidence photo id still referenced by any trip (the rest are safe to delete from IndexedDB). */
export const usedPhotoIds = (library) => new Set(library.trips.flatMap((t) => t.trip.evidence ?? []));

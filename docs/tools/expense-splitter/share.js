// Read-only sharing: a snapshot of "who owes what" goes to Supabase; viewers open a link with the share id.
// Pure helpers + a tiny REST client (fetch is injected so tests need no network). Nothing private is sent:
// no bank details, QR or evidence photos, only names and amounts.

import { calculate } from "./calculate.js";

export const SHARES_KEY = "public-tools:expense-splitter:shares:v1";
export const SNAPSHOT_VERSION = 2;

/** What viewers see. Only names and amounts. */
export function buildSnapshot(trip, now = new Date()) {
  const { total, balances, transfers } = calculate(trip.members, trip.expenses);
  const nameOf = new Map(trip.members.map(({ id, name }) => [id, name]));
  return {
    version: SNAPSHOT_VERSION,
    name: trip.name.trim(),
    total,
    updatedAt: now.toISOString(),
    // The grid itself (v2): the viewer redraws the same table as the main screen and recomputes the result.
    members: trip.members.map(({ id, name }) => ({ id, name })),
    expenses: trip.expenses.map(({ id, name, cells }) => ({ id, name, cells })),
    people: balances.map(({ name, paid, share, net }) => ({ name, paid, share, net })),
    transfers: transfers.map(({ from, to, amount }) => ({ from: nameOf.get(from) ?? "", to: nameOf.get(to) ?? "", amount })),
  };
}

/** Same snapshot apart from the timestamp? Used to skip pushes when nothing changed. */
export const snapshotKey = (snapshot) => JSON.stringify({ ...snapshot, updatedAt: null });

/** { [tripId]: { id, token } } kept in this browser only. Bad input gives {}. */
export function parseShares(json) {
  try {
    const data = JSON.parse(json ?? "null");
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    const out = {};
    for (const [tripId, v] of Object.entries(data)) {
      if (v && typeof v.id === "string" && typeof v.token === "string") out[tripId] = { id: v.id, token: v.token };
    }
    return out;
  } catch { return {}; }
}

export const withShare = (shares, tripId, share) => ({ ...shares, [tripId]: share });
export function withoutShare(shares, tripId) {
  const { [tripId]: _removed, ...rest } = shares;
  return rest;
}

/** Link to the viewer page that sits next to `pageUrl` (the app page). */
export function shareLink(pageUrl, id) {
  const url = new URL("view.html", pageUrl);
  url.search = new URLSearchParams({ s: id }).toString();
  url.hash = "";
  return url.toString();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isShareId = (text) => UUID.test(String(text ?? ""));

/** Supabase RPC client. `fetchFn` defaults to the global fetch. */
export function createShareClient({ url, key, fetchFn = (...args) => globalThis.fetch(...args) }) {
  const configured = Boolean(url && key);
  async function rpc(fn, params) {
    const res = await fetchFn(`${url.replace(/\/+$/, "")}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`${fn} failed (${res.status})`);
    return res.json();
  }
  return {
    configured,
    create: (data) => rpc("create_share", { p_data: data }), // { id, token }
    push: (id, token, data) => rpc("push_share", { p_id: id, p_token: token, p_data: data }), // boolean
    get: (id) => rpc("get_share", { p_id: id }), // { data, updated_at } or null
    remove: (id, token) => rpc("delete_share", { p_id: id, p_token: token }), // boolean
  };
}

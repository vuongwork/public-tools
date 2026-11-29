import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildSnapshot, snapshotKey, parseShares, withShare, withoutShare, shareLink, isShareId, createShareClient,
} from "../docs/tools/expense-splitter/share.js";
import { emptyTrip, addMember, addExpense, setCell } from "../docs/tools/expense-splitter/trip.js";

function sampleTrip() {
  let t = { ...emptyTrip(), name: " Hà Giang " };
  t = addMember(t, "An");
  t = addMember(t, "Bình");
  t = addExpense(t, "Xe");
  const [an] = t.members;
  t = setCell(t, t.expenses[0].id, an.id, { paid: 200_000 });
  return t;
}

test("snapshot holds only names and amounts", () => {
  const t = { ...sampleTrip(), invoice: { code: "X", issuedAt: "2026-01-01" }, evidence: ["p1"] };
  const s = buildSnapshot(t, new Date("2026-11-28T10:00:00Z"));
  assert.equal(s.name, "Hà Giang");
  assert.equal(s.total, 200_000);
  assert.deepEqual(s.people.map((p) => [p.name, p.net]), [["An", 100_000], ["Bình", -100_000]]);
  assert.deepEqual(s.transfers, [{ from: "Bình", to: "An", amount: 100_000 }]);
  assert.equal(s.version, 2);
  assert.deepEqual(s.members.map((m) => m.name), ["An", "Bình"]);
  assert.equal(s.expenses[0].name, "Xe");
  assert.deepEqual(Object.keys(s).sort(), ["expenses", "members", "name", "people", "total", "transfers", "updatedAt", "version"]);
});

test("snapshotKey ignores the timestamp only", () => {
  const t = sampleTrip();
  const a = buildSnapshot(t, new Date(1));
  const b = buildSnapshot(t, new Date(2));
  assert.equal(snapshotKey(a), snapshotKey(b));
  assert.notEqual(snapshotKey(a), snapshotKey(buildSnapshot({ ...t, name: "Khác" }, new Date(1))));
});

test("parseShares tolerates garbage and keeps valid entries", () => {
  assert.deepEqual(parseShares(null), {});
  assert.deepEqual(parseShares("nope"), {});
  assert.deepEqual(parseShares("[]"), {});
  assert.deepEqual(parseShares(JSON.stringify({ a: { id: "i", token: "t" }, b: { id: 1 } })), { a: { id: "i", token: "t" } });
});

test("withShare / withoutShare are immutable", () => {
  const a = {};
  const b = withShare(a, "t1", { id: "i", token: "k" });
  assert.deepEqual(a, {});
  assert.deepEqual(withoutShare(b, "t1"), {});
  assert.deepEqual(Object.keys(b), ["t1"]);
});

test("shareLink points to view.html next to the app page and drops the hash", () => {
  const id = "11111111-2222-3333-4444-555555555555";
  const want = `https://vuongwork.github.io/public-tools/tools/expense-splitter/view.html?s=${id}`;
  assert.equal(shareLink("https://vuongwork.github.io/public-tools/tools/expense-splitter/index.html?x=1#top", id), want);
  assert.equal(shareLink("https://vuongwork.github.io/public-tools/tools/expense-splitter/", id), want);
});

test("isShareId accepts uuids only", () => {
  assert.ok(isShareId("11111111-2222-3333-4444-555555555555"));
  assert.ok(!isShareId("../etc"));
  assert.ok(!isShareId(null));
});

test("client sends rpc calls with the anon key and parses json", async () => {
  const calls = [];
  const fetchFn = async (url, init) => { calls.push({ url, init }); return { ok: true, json: async () => ({ id: "i", token: "t" }) }; };
  const c = createShareClient({ url: "https://x.supabase.co/", key: "KEY", fetchFn });
  assert.ok(c.configured);
  assert.deepEqual(await c.create({ a: 1 }), { id: "i", token: "t" });
  assert.equal(calls[0].url, "https://x.supabase.co/rest/v1/rpc/create_share");
  assert.equal(calls[0].init.headers.apikey, "KEY");
  assert.deepEqual(JSON.parse(calls[0].init.body), { p_data: { a: 1 } });
  await c.push("i", "t", {});
  assert.deepEqual(JSON.parse(calls[1].init.body), { p_id: "i", p_token: "t", p_data: {} });
});

test("client throws on http errors and reports unconfigured", async () => {
  const c = createShareClient({ url: "u", key: "k", fetchFn: async () => ({ ok: false, status: 500, json: async () => ({}) }) });
  await assert.rejects(() => c.get("i"), /get_share failed \(500\)/);
  assert.ok(!createShareClient({ url: "", key: "" }).configured);
});

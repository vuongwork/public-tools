import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBackup, parseBackup, backupFileName } from "../docs/tools/expense-splitter/backup.js";
import { emptyTrip, addMember, addExpense, setCell, setEvidence } from "../docs/tools/expense-splitter/trip.js";

const PHOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";

function sampleTrip() {
  let t = { ...emptyTrip(), name: "Đi Đà Lạt" };
  t = addMember(t, "An");
  t = addMember(t, "Bình");
  t = addExpense(t, "Ăn tối");
  t = setCell(t, t.expenses[0].id, t.members[0].id, { paid: 300000 });
  return setEvidence(t, ["p1", "p2"]);
}

test("backup round-trips trip, payment and referenced photos", () => {
  const trip = sampleTrip();
  const payment = { recipientId: trip.members[0].id, bank: "VCB", account: "123", owner: "AN", memo: "", qr: "" };
  const file = buildBackup({ trip, payment, photos: { p1: PHOTO, p2: PHOTO, stray: PHOTO }, now: new Date(2026, 10, 23) });
  assert.deepEqual(Object.keys(file.photos).sort(), ["p1", "p2"]);
  const back = parseBackup(JSON.stringify(file));
  assert.equal(back.ok, true);
  assert.deepEqual(back.trip, trip);
  assert.equal(back.payment.bank, "VCB");
  assert.deepEqual(Object.keys(back.photos).sort(), ["p1", "p2"]);
});

test("rejects files that are not a Chia Tiền Nhóm backup", () => {
  assert.equal(parseBackup("không phải json").ok, false);
  assert.equal(parseBackup("null").ok, false);
  assert.equal(parseBackup(JSON.stringify({ app: "other", version: 1, trip: {} })).ok, false);
  assert.equal(parseBackup(JSON.stringify({ app: "chia-tien-nhom", version: 99, trip: {} })).ok, false);
});

test("a damaged trip is refused instead of loaded", () => {
  const bad = { app: "chia-tien-nhom", version: 1, trip: { name: 5, members: "x", expenses: [] } };
  const result = parseBackup(JSON.stringify(bad));
  assert.equal(result.ok, false);
  assert.match(result.error, /hỏng/);
});

test("hostile photo entries and unknown ids are dropped", () => {
  const trip = sampleTrip();
  const file = buildBackup({ trip, payment: {}, photos: { p1: PHOTO } });
  file.photos.p2 = "javascript:alert(1)";
  file.photos.other = PHOTO;
  const back = parseBackup(JSON.stringify(file));
  assert.deepEqual(Object.keys(back.photos), ["p1"]);
});

test("file name is sortable to the minute", () => {
  assert.equal(backupFileName(new Date(2026, 10, 23, 17, 5)), "chia-tien-nhom-backup_20261123-1705.json");
});

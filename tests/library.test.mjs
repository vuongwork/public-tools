import { test } from "node:test";
import assert from "node:assert/strict";
import {
  loadLibrary, serializeLibrary, addTrip, removeTrip, switchTo, updateCurrent, currentEntry, usedPhotoIds, isBlankTrip, freshLibrary,
} from "../docs/tools/expense-splitter/library.js";
import { emptyTrip, addMember, setEvidence } from "../docs/tools/expense-splitter/trip.js";

let n = 0;
const ids = { newId: () => `id${++n}`, now: new Date(2026, 10, 24) };
const named = (name) => ({ ...emptyTrip(), name });

test("first visit migrates the single trip saved by older versions", () => {
  const old = JSON.stringify(addMember({ ...emptyTrip(), name: "Đà Lạt" }, "An"));
  const { library, warning } = loadLibrary(null, old, null, ids);
  assert.equal(warning, null);
  assert.equal(library.trips.length, 1);
  assert.equal(library.trips[0].trip.name, "Đà Lạt");
  assert.equal(library.currentId, library.trips[0].id);
});

test("a new trip does not touch the previous one", () => {
  let lib = freshLibrary(ids);
  lib = updateCurrent(lib, named("Biển"));
  const biển = lib.currentId;
  lib = addTrip(lib, emptyTrip(), ids);
  assert.equal(lib.trips.length, 2);
  assert.notEqual(lib.currentId, biển);
  assert.equal(lib.trips.find((t) => t.id === biển).trip.name, "Biển");
  lib = updateCurrent(lib, named("Núi"));
  assert.equal(lib.trips.find((t) => t.id === biển).trip.name, "Biển");
});

test("library round-trips through storage and ignores a bad current id", () => {
  let lib = addTrip(updateCurrent(freshLibrary(ids), named("A")), named("B"), ids);
  const back = loadLibrary(serializeLibrary(lib), null, null, ids).library;
  assert.deepEqual(back, lib);
  const broken = JSON.parse(serializeLibrary(lib));
  broken.currentId = "missing";
  assert.equal(loadLibrary(JSON.stringify(broken), null, null, ids).library.currentId, lib.trips.at(-1).id);
});

test("deleting moves to a neighbour; deleting the last leaves one empty trip", () => {
  let lib = addTrip(updateCurrent(freshLibrary(ids), named("A")), named("B"), ids);
  const [a, b] = lib.trips.map((t) => t.id);
  assert.equal(lib.currentId, b);
  lib = removeTrip(lib, b, ids);
  assert.deepEqual(lib.trips.map((t) => t.id), [a]);
  assert.equal(lib.currentId, a);
  lib = removeTrip(lib, a, ids);
  assert.equal(lib.trips.length, 1);
  assert.equal(isBlankTrip(lib.trips[0].trip), true);
});

test("deleting a trip that is not current keeps the current one", () => {
  let lib = addTrip(updateCurrent(freshLibrary(ids), named("A")), named("B"), ids);
  const [a, b] = lib.trips.map((t) => t.id);
  lib = removeTrip(lib, a, ids);
  assert.equal(lib.currentId, b);
  assert.equal(switchTo(lib, "nope"), lib);
});

test("a damaged library is refused with a warning, never loaded half-way", () => {
  for (const raw of ["không phải json", "{}", JSON.stringify({ version: 1, trips: [{ id: "x", trip: { name: 5 } }] })]) {
    const { library, warning } = loadLibrary(raw, null, null, ids);
    assert.match(warning, /hỏng/);
    assert.equal(library.trips.length, 1);
  }
});

test("photos of every trip are kept, not just the current one", () => {
  let lib = updateCurrent(freshLibrary(ids), setEvidence(emptyTrip(), ["p1"]));
  lib = addTrip(lib, setEvidence(emptyTrip(), ["p2"]), ids);
  assert.deepEqual([...usedPhotoIds(lib)].sort(), ["p1", "p2"]);
  assert.equal(currentEntry(lib).trip.evidence[0], "p2");
});

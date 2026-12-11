// Run: npx tsx src/backend/orders/orders.check.ts   (offline; no NTFY_TOPIC, so no phone push)
import assert from "node:assert/strict";
import type { Patient } from "@/shared/types";
import { suggestedOrder } from "@/shared/tests";
import { getPatient, savePatient } from "@/backend/store/store";
import { createOrder, OrderError, updateOrder } from "./orders";

delete process.env.NTFY_TOPIC;
const base: Patient = {
  id: "check-orders", bed: "9X", age: 64, sex: "M", admissionReason: "Chest pain", note: "64M chest pain.",
  features: null, events: [], reports: [], riskHistory: [], model: null, analysis: null, alerts: [],
};
savePatient(base);

assert.equal(suggestedOrder("Repeat troponin"), "Repeat hs-troponin I");
assert.equal(suggestedOrder("ECG"), "12-lead ECG");
assert.equal(suggestedOrder(null), null);

assert.throws(() => createOrder("nobody", { test: "12-lead ECG" }), (e) => e instanceof OrderError && e.status === 404);
assert.throws(() => createOrder(base.id, { test: "Unicorn scan" }), "unknown test rejected");

const o = createOrder(base.id, { test: "Repeat hs-troponin I", priority: "stat", note: " 3 h after the first ", orderedBy: "Dr. Rao" });
assert.equal(o.status, "ordered");
assert.equal(o.note, "3 h after the first");
const r = createOrder(base.id, { test: "12-lead ECG" });
assert.equal(r.priority, "routine");
assert.equal(r.orderedBy, "Clinician");
let p = getPatient(base.id)!;
assert.equal(p.orders!.length, 2);
assert.match(p.events.at(-2)!.value, /Repeat hs-troponin I: STAT ordered by Dr\. Rao \("3 h after the first"\)/);

const done = updateOrder(base.id, o.id, { status: "done" });
assert.equal(done.status, "done");
assert.equal(updateOrder(base.id, o.id, { status: "cancelled" }).status, "done", "first decision stands");
assert.throws(() => updateOrder(base.id, o.id, { status: "ordered" }), "only done/cancelled");
assert.throws(() => updateOrder(base.id, "nope", { status: "done" }), (e) => e instanceof OrderError && e.status === 404);
p = getPatient(base.id)!;
assert.match(p.events.at(-1)!.value, /collected by nurse/);
console.log("orders.check ok");

// Nurse notes
import("./nurseNotes").then(({ sendNurseNote, markNurseNoteSeen }) => {
  assert.throws(() => sendNurseNote(base.id, { text: "   " }), "empty note rejected");
  const n = sendNurseNote(base.id, { text: " Please repeat vitals q1h ", from: "Dr. Rao" });
  assert.equal(n.text, "Please repeat vitals q1h");
  assert.equal(n.seenAt, null);
  const seen = markNurseNoteSeen(base.id, n.id);
  assert.ok(seen.seenAt);
  assert.equal(markNurseNoteSeen(base.id, n.id).seenAt, seen.seenAt, "seen once");
  assert.throws(() => markNurseNoteSeen(base.id, "nope"), (e) => e instanceof OrderError && e.status === 404);
  console.log("nurse notes check ok");
});

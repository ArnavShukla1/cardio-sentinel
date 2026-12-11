import { z } from "zod";
import type { Patient, TestOrder, TimelineEvent } from "@/shared/types";
import { isOrderableTest } from "@/shared/tests";
import { getPatient, savePatient } from "@/backend/store/store";
import { pushToPhone, sendIMessage, who } from "@/backend/alerts/notify";

// A test the clinician orders from the patient's page. The nurse sees it on the board ("Tests to collect")
// and gets a phone push; marking it done or cancelled updates the patient's page.

export const OrderRequest = z.object({
  test: z.string().refine(isOrderableTest, "not an orderable test"),
  priority: z.enum(["stat", "routine"]).default("routine"),
  note: z.string().trim().max(300).default(""),
  orderedBy: z.string().trim().min(1).max(60).default("Clinician"),
});
export const OrderUpdate = z.object({ status: z.enum(["done", "cancelled"]) });

export class OrderError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function createOrder(patientId: string, input: z.input<typeof OrderRequest>): TestOrder {
  const patient = getPatient(patientId);
  if (!patient) throw new OrderError(404, "patient not found");
  const req = OrderRequest.parse(input);
  const now = new Date().toISOString();
  const order: TestOrder = { id: crypto.randomUUID(), ...req, orderedAt: now, status: "ordered", updatedAt: now };
  savePatient({
    ...patient,
    orders: [...(patient.orders ?? []), order],
    events: [...patient.events, timelineEvent(order, `${order.priority === "stat" ? "STAT " : ""}ordered by ${order.orderedBy}`)],
  });
  // Bed and action only (ntfy topics are public); the test and the note are in the app behind the link
  void pushToPhone({
    title: "OneWard - Test to collect",
    body: `Bed ${patient.bed}: ${order.priority === "stat" ? "STAT test" : "test"} ordered. Open OneWard to collect.`,
    patientId,
    priority: order.priority === "stat" ? "urgent" : "default",
    tags: "test_tube",
    path: "/nurse",
    imessage: [
      `OneWard · Nurse task · ${who(patient)}`,
      `Collect: ${order.test}${order.priority === "stat" ? " (STAT)" : ""}`,
      order.note && `Note: ${order.note}`,
      `Ordered by ${order.orderedBy}`,
    ]
      .filter(Boolean)
      .join("\n"),
  });
  return order;
}

export function updateOrder(patientId: string, orderId: string, input: unknown): TestOrder {
  const patient = getPatient(patientId);
  const order = patient?.orders?.find((o) => o.id === orderId);
  if (!patient || !order) throw new OrderError(404, "order not found");
  const { status } = OrderUpdate.parse(input);
  if (order.status !== "ordered") return order; // already closed: first decision stands
  const updated: TestOrder = { ...order, status, updatedAt: new Date().toISOString() };
  savePatient({
    ...patient,
    orders: patient.orders!.map((o) => (o.id === orderId ? updated : o)),
    events: [...patient.events, timelineEvent(updated, status === "done" ? "collected by nurse" : "cancelled")],
  } satisfies Patient);
  // The clinician hears the nurse did it; the nurse hears a test was called off
  void sendIMessage(
    status === "done"
      ? `OneWard · ${who(patient)}\n✓ Nurse collected: ${order.test}`
      : `OneWard · Nurse task cancelled · ${who(patient)}\nNo longer needed: ${order.test}`,
  );
  return updated;
}

const timelineEvent = (order: TestOrder, what: string): TimelineEvent => ({
  id: crypto.randomUUID(),
  kind: "note",
  label: "Test order",
  value: `${order.test}: ${what}${order.note && what.includes("ordered") ? ` ("${order.note}")` : ""}`,
  availableAt: order.updatedAt,
});

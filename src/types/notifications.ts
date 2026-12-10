import type { RoleId } from "./domain";

/** Role-targeted in-app notification (e.g. new lab result available). */
export interface AppNotification {
  id: string;
  audience: RoleId[]; // which roles see it
  severity: "info" | "attention" | "urgent";
  title: string;
  body: string;
  createdAt: number; // simulated clock
  linkedId?: string; // e.g. lab id
  /** Per-role dismissal state. */
  dismissedBy: RoleId[];
  /** Per-role read state for badge counts. */
  readBy: RoleId[];
}

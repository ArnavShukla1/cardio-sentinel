/**
 * Shared application store (zustand).
 *
 * ONE patient state + ONE timestamped clinical timeline serve every role
 * workspace. The simulated clock drives the event simulation: when it passes
 * the repeat troponin's `resultedAt` (12:00), the result is broadcast to the
 * whole team with role-specific notifications.
 */
import { create } from "zustand";
import type {
  ClinicalUser,
  InvestigationOrder,
  InformationGap,
  LabResult,
  LanguageCode,
  Patient,
  RoleId,
  VitalSigns,
} from "../types/domain";
import type { AppNotification } from "../types/notifications";
import type { TimelineEvent } from "../types/timeline";
import type { AdmissionPrediction } from "../types/prediction";
import type {
  HandoffRecord,
  MedicationConsideration,
  PlainLanguageBlock,
  ReferralSummary,
} from "../types/handoff";
import { MockApiClient } from "../services/mockApi";
import {
  INVESTIGATIONS,
  INFORMATION_GAPS,
  LABS,
  PATIENT,
  PREDICTION,
  REPEAT_TROPONIN_RESULTED_AT,
  SIM_START,
  TIMELINE,
  USERS,
  VITALS,
  at,
} from "../data/seed";

const api = new MockApiClient();

export interface NewObservationInput {
  systolic: number;
  diastolic: number;
  heartRate: number;
  respiratoryRate: number;
  oxygenSaturation: number;
  temperature: number;
  painScore: number;
  note: string;
}

interface AppState {
  /* identity */
  role: RoleId;
  setRole: (role: RoleId) => void;

  /* simulated clock */
  simTime: number;
  playing: boolean;
  speedSimMinutesPerTick: number;
  tick: () => void;
  advance: (minutes: number) => void;
  advanceToNextEvent: () => void;
  togglePlay: () => void;
  togglePlayOff: () => void;
  resetSimulation: () => void;

  /* shared clinical state */
  patient: Patient;
  labs: LabResult[];
  vitals: VitalSigns[];
  timeline: TimelineEvent[];
  investigations: InvestigationOrder[];
  infoGaps: InformationGap[];
  prediction: AdmissionPrediction;
  notifications: AppNotification[];

  /* actions on shared state */
  acknowledgeLab: (labId: string) => void;
  addObservation: (input: NewObservationInput) => void;
  completeInvestigation: (id: string) => void;
  requestInfoGap: (id: string) => void;
  dismissNotification: (id: string) => void;
  markNotificationsRead: () => void;

  /* simulated AI: SBAR handoff */
  handoffs: HandoffRecord[];
  generatingHandoff: boolean;
  generateHandoff: () => Promise<void>;
  approveHandoff: (id: string) => void;

  /* simulated AI: cardiology referral summary */
  referral: ReferralSummary | null;
  generatingReferral: boolean;
  generateReferral: () => Promise<void>;
  confirmReferral: () => void;

  /* simulated AI: medication considerations */
  medConsiderations: MedicationConsideration[];
  generatingMeds: boolean;
  medReviewRecordedAt?: number;
  generateMedConsiderations: () => Promise<void>;
  recordMedReview: () => void;

  /* patient-facing plain language */
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  plainBlocks: PlainLanguageBlock[];
  generatingPlain: boolean;
  plainBlocksKey: string;
  ensurePlainLanguage: (force?: boolean) => Promise<void>;
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** If a forced regeneration arrives while one is in flight, re-run after. */
let pendingPlainForce = false;

let nextId = 0;
const uid = (prefix: string): string => `${prefix}-${Date.now().toString(36)}-${nextId++}`;

const fmtTime = (ts: number): string =>
  new Date(ts).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });

/** Sim events that fire when the clock passes them. */
interface ScheduledEvent {
  at: number;
  id: string;
  fire: () => void;
}

export const useAppStore = create<AppState>((set, get) => {
  /** Build the schedule of pending broadcast events from un-broadcast labs. */
  const pendingBroadcasts = (): ScheduledEvent[] => {
    const { labs, simTime } = get();
    return labs
      .filter((l) => !l.broadcast && l.resultedAt > simTime)
      .map((l) => ({
        at: l.resultedAt,
        id: `broadcast-${l.id}`,
        fire: () => broadcastLab(l.id),
      }));
  };

  const broadcastLab = (labId: string): void => {
    const state = get();
    const lab = state.labs.find((l) => l.id === labId);
    if (!lab) return;

    const delta =
      lab.priorValue !== undefined
        ? ` Δ +${Math.round(lab.value - lab.priorValue)} ${lab.unit} vs ${fmtTime(
            lab.priorCollectedAt ?? state.patient.admittedAt
          )} sample.`
        : "";
    const priorPart = lab.priorValue !== undefined ? ` (prior ${lab.priorValue} ${lab.unit})` : "";

    const timelineEvent: TimelineEvent = {
      id: uid("ev"),
      at: lab.resultedAt,
      category: "lab",
      title: `${lab.name} resulted: ${lab.value} ${lab.unit}${priorPart}`,
      detail: `Broadcast to the care team by CardioSentinel.${delta} Resulted at ${fmtTime(
        lab.resultedAt
      )} — acknowledgement tracking active.`,
      sourceLabel: "CardioSentinel (system)",
      sourceRole: "system",
      linkedId: lab.id,
      isNew: true,
    };

    const notifications: AppNotification[] = [
      {
        id: uid("ntf"),
        audience: ["nurse"],
        severity: "urgent",
        title: `New result to acknowledge — ${lab.name}`,
        body: `${lab.value} ${lab.unit}.${delta} Acknowledgement required by nursing staff.`,
        createdAt: lab.resultedAt,
        linkedId: lab.id,
        dismissedBy: [],
        readBy: [],
      },
      {
        id: uid("ntf"),
        audience: ["physician", "cardiologist"],
        severity: "attention",
        title: `Repeat troponin available — ${lab.value} ${lab.unit}`,
        body: `Rising delta from the admission sample.${delta} Post-admission observation — the admission-time prediction remains preserved.`,
        createdAt: lab.resultedAt,
        linkedId: lab.id,
        dismissedBy: [],
        readBy: [],
      },
      {
        id: uid("ntf"),
        audience: ["pharmacist"],
        severity: "info",
        title: "Cardiac marker updated in shared record",
        body: `${lab.name} ${lab.value} ${lab.unit} added to the shared patient record and timeline.`,
        createdAt: lab.resultedAt,
        linkedId: lab.id,
        dismissedBy: [],
        readBy: [],
      },
      {
        id: uid("ntf"),
        audience: ["patient"],
        severity: "info",
        title: "Update from your care team",
        body: "Your repeat heart blood test has arrived from the laboratory. Your care team is reviewing it and will discuss it with you.",
        createdAt: lab.resultedAt,
        linkedId: lab.id,
        dismissedBy: [],
        readBy: [],
      },
    ];

    set((s) => ({
      labs: s.labs.map((l) => (l.id === labId ? { ...l, broadcast: true } : l)),
      timeline: [...s.timeline, timelineEvent],
      notifications: [...s.notifications, ...notifications],
    }));

    // The patient-facing explanation now includes the repeat result.
    void get().ensurePlainLanguage(true);
  };

  return {
    role: "nurse",
    setRole: (role) => set({ role }),

    simTime: SIM_START,
    playing: false,
    speedSimMinutesPerTick: 10,

    tick: () => {
      const { playing, advance } = get();
      if (playing) advance(get().speedSimMinutesPerTick);
    },

    advance: (minutes) => {
      set((s) => ({ simTime: Math.min(s.simTime + minutes * 60_000, at(23, 59)) }));
      for (const event of pendingBroadcasts()) {
        if (event.at <= get().simTime) event.fire();
      }
    },

    advanceToNextEvent: () => {
      get().togglePlayOff?.();
      const events = pendingBroadcasts();
      const due = get()
        .investigations.filter((i) => i.dueAt && i.dueAt > get().simTime && i.status !== "completed")
        .map((i) => i.dueAt as number);
      const candidates = [...events.map((e) => e.at), ...due].filter((t) => t > get().simTime);
      if (candidates.length === 0) {
        get().advance(60);
        return;
      }
      const next = Math.min(...candidates);
      set({ simTime: next });
      for (const event of events) {
        if (event.at <= next) event.fire();
      }
    },

    togglePlay: () => set((s) => ({ playing: !s.playing })),
    togglePlayOff: () => set({ playing: false }),

    resetSimulation: () => {
      set({
        simTime: SIM_START,
        playing: false,
        patient: clone(PATIENT),
        labs: clone(LABS),
        vitals: clone(VITALS),
        timeline: clone(TIMELINE).map((e) => ({ ...e, isNew: false })),
        investigations: clone(INVESTIGATIONS),
        infoGaps: clone(INFORMATION_GAPS),
        prediction: clone(PREDICTION),
        notifications: [],
        handoffs: [],
        generatingHandoff: false,
        referral: null,
        generatingReferral: false,
        medConsiderations: [],
        generatingMeds: false,
        medReviewRecordedAt: undefined,
        plainBlocks: [],
        generatingPlain: false,
        language: "en",
      });
    },

    patient: clone(PATIENT),
    labs: clone(LABS),
    vitals: clone(VITALS),
    timeline: clone(TIMELINE),
    investigations: clone(INVESTIGATIONS),
    infoGaps: clone(INFORMATION_GAPS),
    prediction: clone(PREDICTION),
    notifications: [],

    acknowledgeLab: (labId) => {
      const user = USERS[get().role];
      const now = get().simTime;
      set((s) => ({
        labs: s.labs.map((l) =>
          l.id === labId
            ? { ...l, status: "acknowledged", acknowledgedBy: `${user.name}, ${user.credentials}`, acknowledgedAt: now }
            : l
        ),
        timeline: [
          ...s.timeline,
          {
            id: uid("ev"),
            at: now,
            category: "communication",
            title: "Result acknowledgement recorded",
            detail: `${user.name} (${user.credentials}) acknowledged the result on behalf of nursing.`,
            sourceLabel: `${user.name}, ${user.credentials}`,
            sourceRole: "nurse",
            linkedId: labId,
            isNew: true,
          },
        ],
      }));
      void api.acknowledgeLabResult({ labId, by: user.name, at: now });
    },

    addObservation: (input) => {
      const now = get().simTime;
      const user = USERS[get().role];
      const vitals: VitalSigns = {
        id: uid("v"),
        recordedAt: now,
        recordedBy: user.id,
        systolic: input.systolic,
        diastolic: input.diastolic,
        heartRate: input.heartRate,
        respiratoryRate: input.respiratoryRate,
        oxygenSaturation: input.oxygenSaturation,
        temperature: input.temperature,
        painScore: input.painScore,
      };
      set((s) => ({
        vitals: [...s.vitals, vitals],
        timeline: [
          ...s.timeline,
          {
            id: uid("ev"),
            at: now,
            category: "observation",
            title: "Nursing observation recorded",
            detail: `BP ${input.systolic}/${input.diastolic}, HR ${input.heartRate}, RR ${input.respiratoryRate}, SpO₂ ${input.oxygenSaturation}%, T ${input.temperature}°C, pain ${input.painScore}/10.${input.note ? ` Note: ${input.note}` : ""}`,
            sourceLabel: `${user.name}, ${user.credentials}`,
            sourceRole: "nurse",
            isNew: true,
          },
        ],
      }));
    },

    completeInvestigation: (id) => {
      const now = get().simTime;
      const user = USERS[get().role];
      const inv = get().investigations.find((i) => i.id === id);
      if (!inv || inv.status === "completed") return;
      set((s) => ({
        investigations: s.investigations.map((i) =>
          i.id === id ? { ...i, status: "completed", completedAt: now, completedBy: user.name } : i
        ),
        timeline: [
          ...s.timeline,
          {
            id: uid("ev"),
            at: now,
            category: "review",
            title: `${inv.name} — completed`,
            detail: `Marked complete by ${user.name}.`,
            sourceLabel: `${user.name}, ${user.credentials}`,
            sourceRole: "nurse",
            isNew: true,
          },
        ],
      }));
    },

    requestInfoGap: (id) => {
      const now = get().simTime;
      const user = USERS[get().role];
      const gap = get().infoGaps.find((g) => g.id === id);
      if (!gap || gap.requested) return;
      set((s) => ({
        infoGaps: s.infoGaps.map((g) => (g.id === id ? { ...g, requested: true, requestedAt: now } : g)),
        timeline: [
          ...s.timeline,
          {
            id: uid("ev"),
            at: now,
            category: "communication",
            title: `Information requested — ${gap.label}`,
            detail: `Outstanding information flagged for follow-up by ${user.name}.`,
            sourceLabel: `${user.name}, ${user.credentials}`,
            sourceRole: "physician",
            isNew: true,
          },
        ],
      }));
    },

    dismissNotification: (id) => {
      const role = get().role;
      set((s) => ({
        notifications: s.notifications.map((n) =>
          n.id === id && !n.dismissedBy.includes(role)
            ? { ...n, dismissedBy: [...n.dismissedBy, role], readBy: [...n.readBy, role] }
            : n
        ),
      }));
    },

    markNotificationsRead: () => {
      const role = get().role;
      set((s) => ({
        notifications: s.notifications.map((n) =>
          n.audience.includes(role) && !n.readBy.includes(role) ? { ...n, readBy: [...n.readBy, role] } : n
        ),
      }));
    },

    /* ---------------- SBAR handoff ---------------- */

    handoffs: [],
    generatingHandoff: false,

    generateHandoff: async () => {
      const state = get();
      if (state.generatingHandoff) return;
      const user = USERS[state.role];
      set({ generatingHandoff: true });
      const draft = await api.composeHandoffDraft({
        now: state.simTime,
        record: {
          patient: state.patient,
          vitals: state.vitals,
          labs: state.labs.filter((l) => l.broadcast),
        },
        prediction: state.prediction,
        requestedBy: user.name,
        requestedByRole: user.role,
      });
      set((s) => ({
        generatingHandoff: false,
        handoffs: [
          ...s.handoffs,
          {
            id: uid("h"),
            draft,
            status: "pending-approval" as const,
            requestedBy: user.name,
          },
        ],
      }));
    },

    approveHandoff: (id) => {
      const state = get();
      const user: ClinicalUser | undefined = USERS[state.role];
      const canApprove = state.role === "physician" || state.role === "cardiologist";
      const record = state.handoffs.find((h) => h.id === id);
      if (!user || !canApprove || !record || record.status === "approved") return;
      const now = state.simTime;
      set((s) => ({
        handoffs: s.handoffs.map((h) =>
          h.id === id ? { ...h, status: "approved" as const, approvedBy: user.name, approvedAt: now, sharedAt: now } : h
        ),
        timeline: [
          ...s.timeline,
          {
            id: uid("ev"),
            at: now,
            category: "handoff",
            title: "SBAR handoff approved and shared",
            detail: `AI-drafted handoff reviewed and approved by ${user.name} (${user.credentials}). Now visible to the whole care team.`,
            sourceLabel: `${user.name}, ${user.credentials}`,
            sourceRole: state.role,
            isNew: true,
          },
        ],
      }));
    },

    /* ---------------- Referral summary ---------------- */

    referral: null,
    generatingReferral: false,

    generateReferral: async () => {
      const state = get();
      if (state.generatingReferral) return;
      set({ generatingReferral: true });
      const summary = await api.composeReferralSummary({
        now: state.simTime,
        record: { patient: state.patient, vitals: state.vitals, labs: state.labs.filter((l) => l.broadcast) },
        prediction: state.prediction,
      });
      set({ generatingReferral: false, referral: summary });
    },

    confirmReferral: () => {
      const state = get();
      const user = USERS[state.role];
      if (state.role !== "cardiologist" || !state.referral) return;
      const now = state.simTime;
      set((s) => ({
        referral: s.referral ? { ...s.referral, reviewedBy: user.name, reviewedAt: now } : s.referral,
        timeline: [
          ...s.timeline,
          {
            id: uid("ev"),
            at: now,
            category: "review",
            title: "Referral summary reviewed",
            detail: `Structured referral reviewed for accuracy by ${user.name} (${user.credentials}).`,
            sourceLabel: `${user.name}, ${user.credentials}`,
            sourceRole: "cardiologist",
            isNew: true,
          },
        ],
      }));
    },

    /* ---------------- Medication considerations ---------------- */

    medConsiderations: [],
    generatingMeds: false,
    medReviewRecordedAt: undefined,

    generateMedConsiderations: async () => {
      const state = get();
      if (state.generatingMeds) return;
      set({ generatingMeds: true });
      const considerations = await api.composeMedicationConsiderations({
        now: state.simTime,
        record: { patient: state.patient, vitals: state.vitals, labs: state.labs.filter((l) => l.broadcast) },
      });
      set({ generatingMeds: false, medConsiderations: considerations });
    },

    recordMedReview: () => {
      const state = get();
      const user = USERS[state.role];
      if (state.role !== "pharmacist" || state.medReviewRecordedAt) return;
      const now = state.simTime;
      set((s) => ({
        medReviewRecordedAt: now,
        timeline: [
          ...s.timeline,
          {
            id: uid("ev"),
            at: now,
            category: "review",
            title: "Medication reconciliation completed",
            detail: `${user.name} (${user.credentials}) completed reconciliation of home medications and flagged discussion points for the prescriber.`,
            sourceLabel: `${user.name}, ${user.credentials}`,
            sourceRole: "pharmacist",
            isNew: true,
          },
        ],
      }));
    },

    /* ---------------- Patient plain language ---------------- */

    language: "en",
    plainBlocks: [],
    generatingPlain: false,
    plainBlocksKey: "",

    setLanguage: (lang) => {
      set({ language: lang, patient: { ...get().patient, preferredLanguage: lang } });
      void get().ensurePlainLanguage(true);
    },

    ensurePlainLanguage: async (force = false) => {
      const state = get();
      const repeatVisible = state.simTime >= REPEAT_TROPONIN_RESULTED_AT;
      const key = `${state.language}-${repeatVisible ? "r" : "i"}`;
      if (state.generatingPlain) {
        pendingPlainForce = pendingPlainForce || force;
        return;
      }
      if (!force && state.plainBlocksKey === key && state.plainBlocks.length > 0) return;
      set({ generatingPlain: true });
      const blocks = await api.composePlainLanguageBlocks(
        {
          now: state.simTime,
          record: { patient: state.patient, vitals: state.vitals, labs: state.labs.filter((l) => l.broadcast) },
        },
        state.language
      );
      set({ generatingPlain: false, plainBlocks: blocks, plainBlocksKey: key });
      if (pendingPlainForce) {
        pendingPlainForce = false;
        void get().ensurePlainLanguage(true);
      }
    },
  };
});

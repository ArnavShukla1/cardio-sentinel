# CardioSentinel — AI-Powered Cardiac Care Coordination Platform (Demo)

CardioSentinel demonstrates how **one heart-attack prediction model and Cohere-powered clinical
intelligence can support an entire hospital care team** — not just a single dashboard.

One shared patient record and one timestamped clinical timeline serve five role-specific
workspaces:

| Role | Workspace focus |
| --- | --- |
| **Nurse** (Priya Sharma, RN) | Patient intake, clinical observations, outstanding investigations, new laboratory result notifications, acknowledgement tracking |
| **Physician** (Dr. Elena Chen, MD) | Six-hour MI probability (preserved admission-time output), model explainability, clinical timeline, missing information, guideline-grounded assessment |
| **Cardiologist** (Dr. Adaeze Okafor, MD) | Auto-generated structured referral summary: patient history, symptoms, ECG findings, troponin progression |
| **Pharmacist** (Sam Whitfield, PharmD) | Medication reconciliation, kidney function, relevant comorbidities, evidence-grounded medication considerations |
| **Patient** (Mr. Ashok Shah) | Plain-language explanation of clinical findings, optional language selection (English / हिन्दी / Español / 中文) |

**Mr. Ashok Shah is the official synthetic demonstration patient.** Every value in this project —
vital signs, laboratory results, model outputs, AI-generated text — is fabricated for product
demonstration and labeled as simulated in the UI.

## The event simulation

The demo runs on a **simulated ward clock** (Wednesday 10 Dec 2026, starting at 11:30):

1. Mr. Shah was admitted at 08:00 with central chest pain; his admission troponin resulted at
   09:05 as **185 ng/L**.
2. Press **Next event** (or **Play** / +30m / +1h) in the top bar. At **12:00** — three hours after
   the initial result — the repeat troponin of **342 ng/L** becomes available.
3. The change is highlighted (Δ +157 ng/L, +85%) and broadcast to every role in role-specific form:
   the nurse must acknowledge it, the physician sees the preserved prediction side-by-side with the
   rising delta, the cardiologist's referral summary picks up the progression, the pharmacist sees
   the shared record update, and the patient receives a plain-language explanation (in their
   selected language).

The admission-time prediction is **preserved by design**: it was generated at 08:00 from
admission-time features only, and post-admission observations (the troponin series, nursing rounds)
are tracked separately and never mutate it.

## AI-generated clinical handoff (SBAR)

Any clinical role can generate a **Situation · Background · Assessment · Recommendation** handoff
draft (simulated Cohere generation). The draft is **not shared** until a clinician (physician or
cardiologist role) explicitly approves it — approval is recorded on the shared timeline with name
and timestamp.

## Guardrails baked into the product

- No fabricated medical recommendations, risk probabilities or guideline citations — every model
  output and AI draft is labeled **simulated** and marked as requiring clinician review.
- Workflow states (pending acknowledgement, pending approval, in-progress orders) are labeled
  clearly.
- All clinical actions remain subject to approval by a qualified healthcare professional.
- Guideline-grounded content is presented as an institution-configured pathway checklist; the demo
  deliberately cites no live guideline documents.

## Architecture

```
src/
  types/        Typed API contracts & domain models (patient, timeline, prediction, handoff, api)
  data/         Synthetic seed data for Mr. Shah (single source for all roles)
  services/     simulatedAi.ts (mock Cohere-powered generation) · mockApi.ts (typed CardioApiClient)
  store/        Zustand store: shared patient state, clinical timeline, simulated clock, events
  components/   Design system (ui.tsx), layout, shared timeline, troponin chart, SBAR handoff panel
  roles/        Five role workspaces (nurse, physician, cardiologist, pharmacist, patient)
  config/       Role metadata · lib/ formatting helpers
```

- **Typed API contracts** — `src/types/api.ts` defines `CardioApiClient`; the demo ships a
  `MockApiClient` implementation. A production backend (serving the prediction model and calling
  Cohere for clinical intelligence) would implement the same interface.
- **Mock services** — all AI generation is simulated locally with artificial latency, deterministically
  composed from the shared state.
- **Reusable components** — one shared timeline, one design system, one troponin chart reused across
  workspaces; responsive layouts throughout.
- **Frontend only** — no backend files in this repository; the backend is represented by the typed
  contract and its mock implementation.

## Run it

```bash
npm install
npm run dev        # local development
npm run build      # type-check + production build
npm run preview    # serve the production build
```

---

*CardioSentinel demonstration environment — synthetic patient, simulated data and AI. Not a medical
device and not for clinical use.*

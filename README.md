# OneWard

**Early warning for heart attacks in hospital wards.** OneWard keeps watching every patient on a ward. It re-predicts heart attack (MI) risk each time anything new comes in: a lab result, an ECG, or the patient describing a new symptom at the bedside in their own language. When the risk rises, the clinician is alerted.

Built by Team 4 for the Canada–India AI Hackathon (Heart Attack / AMI challenge).

---

## The problem

- Heart attacks in patients already in hospital are often missed. They tend to be admitted for something else (an infection, surgery, a fall), and their symptoms are atypical, especially in women, older people and diabetics.
- One nurse and one clinician cover many beds. Nobody can be in every room, and a new symptom can go unreported for hours.
- Patients who don't speak the ward's language struggle to report what they feel.
- The signals live in different places: labs in one system, ECGs in another, notes in a third, and what the patient said in someone's memory.

## What OneWard does

| For | What they get |
|---|---|
| **Clinician** | A ward board coloured by MI risk, a queue sorted by who needs attention, and for each patient: the risk, what is driving it, a guideline-cited next step, and a grounded chat about the case |
| **Patient** | A bedside tablet. They tap or speak to report how they feel (English, French, Hindi or Punjabi), confirm the transcript, and get replies in their own language |
| **Nurse** | A task station with ordered tests (troponin, ECG and others, with STAT priority) and notes back to the clinician |

### How a patient report flows

```
Patient speaks at the tablet (any language)
   → transcribed, confirmed by the patient, translated (Cohere)
   → red-flag check (e.g. crushing chest pain): instant in-app alert
   → symptoms become model input → MI risk re-predicted
   → risk rose? the clinician is alerted (in-app, optional phone push / iMessage)
   → clinician orders a test or sends a voice reply, translated back to the patient
```

## The prediction model

A Stage 1 MI model, trained inside Health Data Nexus (HDN) on real inpatient data. Only the trained model file leaves HDN, through its file-release review. No patient data is in this repo.

- **Input:** what is known in the first 6 hours: troponin series, ECG findings, symptoms, vitals, first labs, history.
- **Model:** a gradient-boosting ensemble plus logistic regression, averaged in logit space.
- **Output:** a probability, a tier (Low / Moderate / High), and the top drivers behind it.

Engineered features include:

- **Troponin dynamics:** first, peak and last value, absolute and relative change, rate of rise, and ratio to the **sex-specific** upper limit (16 ng/L for women, 34 for men). Also a flag for the Universal Definition of MI pattern (above the limit with a ≥20% change).
- **Atypical presentation:** no chest pain, but breathlessness, sweating, nausea or light-headedness, combined with diabetes.
- **Kidney function:** eGFR (CKD-EPI 2021) and its interaction with troponin, since troponin runs high in kidney disease.
- **ECG:** ischemic-change count and its interaction with troponin.
- **Vitals:** first/min/max values and the shock index.

## Tech stack

- **App:** Next.js 16 (App Router, TypeScript), Tailwind 4, zod
- **AI:** Cohere for note extraction, transcription, translation, guideline retrieval and reranking, and cited generation
- **Model service:** Python (scikit-learn), served locally on `127.0.0.1:8765`

## Run it locally

You need Node 20+ and Python 3.11+.

```bash
git clone https://github.com/ArnavShukla1/cardio-sentinel.git
cd cardio-sentinel
npm install
cp .env.example .env.local      # then add your Cohere key (CO_API_KEY)
```

Start the model service in one terminal:

```bash
npm run model:setup             # once: makes a venv and installs pinned packages
npm run model:dev               # once, only if you don't have the real model file
npm run model                   # serves on http://127.0.0.1:8765
```

Start the app in another:

```bash
npm run dev
```

Then open:

| Page | URL |
|---|---|
| Clinician board | http://localhost:3000 |
| Patient detail | http://localhost:3000/patients/p6 |
| Bedside tablet | http://localhost:3000/tablet/p6 |
| Nurse station | http://localhost:3000/nurse |

The ward starts with six synthetic patients. Restarting `npm run dev` resets the board.

### About the model file

`serve.py` loads `models/mi_model.joblib` (the model released from HDN) if it is there. Otherwise it uses `models/mi_model.dev.joblib`, a stand-in trained on made-up data by `npm run model:dev`. `/health` reports `"dev": true` when the stand-in is loaded. Model files are gitignored.

### Optional settings (`.env.local`)

| Variable | What it does |
|---|---|
| `CO_API_KEY` | Cohere API key (required) |
| `NTFY_TOPIC` | Sends alerts as phone push notifications through the ntfy app. Pick a long random topic name |
| `IMESSAGE_TO` | Texts alerts from this Mac's Messages app to these numbers or Apple IDs, comma-separated. Mac only |
| `IMESSAGE_DRY_RUN=1` | Prints iMessages to the console instead of sending them |
| `APP_URL` | Base URL used in notification links |

Never commit `.env.local`.

## Project layout

```
src/
  app/           Pages and API routes (routing only)
    page.tsx               Clinician board + risk queue
    patients/[id]/         Patient detail
    tablet/[id]/           Bedside tablet
    nurse/                 Nurse station
    api/                   patients, updates, messages, orders, nurse-notes, chat, alerts, transcribe, translate
  frontend/      React components (board, queue, detail, tablet, nurse)
  backend/       Server-only logic
    model/         Calls the model service, next-test suggestion
    pipeline/      extract → score → explain → alert, and patient-report handling
    extraction/    Admission note → model features
    rag/           Guideline retrieval, rerank, cited treatment plan
    alerts/        Red-flag rule, alerts, notifications
    voice/         Transcription and translation
    chat/          Grounded chat about a patient
    orders/        Tests and nurse notes
    messages/      Clinician ↔ patient messages
    store/         In-memory patients and seed data
  shared/        Types shared by frontend and backend
model_service/   Python model server and feature engineering (mi_features.py)
data/            Guideline index, seed lab panels, example notes
scripts/         Dev scripts (guideline indexing, pipeline runs, checks)
```

## Checks

```bash
npx next typegen && npx tsc --noEmit
npm run lint
npx tsx src/backend/pipeline/run.check.ts      # each backend folder has *.check.ts files
npm run model:check                             # Python/TypeScript feature parity
```

## Data and safety

- Every patient in this repo is synthetic.
- No data from Health Data Nexus is in this repo. Only the trained model file is released from HDN, through its review.
- Guideline text is copyrighted. The PDFs and parsed pages are not committed.
- OneWard is a hackathon prototype, not a medical device. It supports clinical judgement and does not replace it.

## Team

Team 4, Canada–India AI Hackathon.

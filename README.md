# cardio-sentinel

MI early-warning app for inpatient wards. Next.js (App Router, TypeScript), frontend and backend in one project.

## Run

```bash
cp .env.example .env.local   # add your Cohere key
npm install
npm run dev                  # http://localhost:3000
```

## Layout

```
src/
  shared/      Contract between frontend and backend
    types.ts       Patient, Analysis, Alert, API request/response shapes
    features.ts    Model feature schema (zod). PLACEHOLDER until the model is exported
  frontend/    React components. Talks to the backend only through /api
    components/board    Unit board (bed map)
    components/queue    Risk queue sidebar
    components/detail   Patient detail view
    components/tablet   Bedside patient check-in
  backend/     Server-only logic. Never imported by frontend code
    cohere/      Client and 429 backoff
    extraction/  Note -> features
    model/       Stage 1 model tool (stub returns 0.5), counterfactuals
    rag/         Retrieve + rerank, cited generation
    pipeline/    Orchestrates extract -> score -> explain -> alert, re-run rules
    alerts/      In-app alerts (toast), red-flag rule
    voice/       Transcribe, translate
    chat/        Grounded chat with tools
    store/       In-memory patients and seed data
  app/         Routing only. Pages render frontend components, API routes call backend functions
    page.tsx                      Unit board + risk queue
    patients/[id]/page.tsx        Patient detail
    tablet/[id]/page.tsx          Bedside tablet
    api/patients                  GET list, POST admit from pasted note
    api/patients/[id]             GET one
    api/patients/[id]/updates     POST new data or patient report
    api/patients/[id]/chat        POST chat
    api/alerts/[id]/ack           POST acknowledge
models/            Exported Stage 1 model artifact
data/guidelines/   Guideline PDFs for RAG
scripts/           One-off scripts (guideline indexing)
```

## Working in parallel

- Each backend folder has a stub with the final function signature. Fill in the body, keep the signature.
- Frontend builds against `GET /api/patients` (works now, returns seed patients) and the types in `shared/types.ts`.
- Change `shared/` in its own small PR.
- Only synthetic patients in this repo. No data from Health Data Nexus.

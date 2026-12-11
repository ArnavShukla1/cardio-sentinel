// Port of the training notebook's build() + align() for one patient. Keep it in step with the notebook:
// any difference here silently shifts predictions. Each block names the notebook lines it mirrors.
import { MODEL_COLUMNS } from "@/shared/model-columns";
import type { PatientRecord } from "@/shared/record";

export type Features = Record<(typeof MODEL_COLUMNS)[number], number | null>;

// ponytail: notes give collection times, not when results came back. Assume results are usable
// 1 h after collection (the notebook windows labs on result_available_time). Tune if the model owner
// knows the dataset's typical turnaround.
export const LAB_TURNAROUND_H = 1;
const WINDOW_H = 6;

// Copied from the notebook (SYM, HIS, CADP, ZERO_FILL). Python regexes use re.search on lowercased text.
const SYM: Record<string, RegExp> = {
  chest: /chest\s*(?:pain|pressure|tight\w*|discomfort|heaviness)/,
  radiat: /radiat\w*|\barm\b|\bjaw\b/,
  exertion: /exert\w*|exercise/,
  sweat: /diaphore\w*|sweat\w*|perspiration|clammy/,
  dyspnea: /short(?:ness)?\s*of\s*breath|dyspn\w*|\bsob\b|breathless/,
  nausea: /nause\w*|vomit\w*/,
  fever_cough: /fever|cough|chill/,
  light: /light.?headed\w*|dizz\w*/,
  palp: /palpitat\w*/,
};
const CADP = /coronary artery|ischemic heart|ischaemic heart|\bihd\b|\bcad\b|angina|prior mi|myocardial infarct|\bpci\b|cabg|stent/;
const HIS: Record<string, RegExp> = {
  cad_ihd: CADP,
  lipid: /dyslipid\w*|lipid|cholesterol/,
  family: /family history/,
  stroke: /stroke|\btia\b|cerebrovasc/,
  htn: /hypertens\w*|high blood pressure/,
  smoke: /smok\w*|tobacco|pack.?year/,
  dm: /diabet\w*/,
  ckd: /kidney|renal|ckd/,
  hf: /heart failure|chf/,
  pvd: /peripheral vascular|peripheral arter/,
};
const ZERO_FILL = ["st_segment_", "t_wave_", "q_wave_", "affected_region_", "conduction_abnormality_", "rhythm_", "adm_", "cm_", "img_"];

const b = (x: boolean) => (x ? 1 : 0);
const num = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? null : x);
const mul = (a: number | null, c: number | null) => (a === null || c === null ? null : a * c);
const inWindow = (h: number, nowH: number) => h >= 0 && h <= Math.min(WINDOW_H, nowH);
const byHours = <T extends { hours: number }>(rows: T[]) => [...rows].sort((p, q) => p.hours - q.hours); // stable, like pandas sort

/**
 * Features for one patient, aligned to the model's columns.
 * nowH: hours since presentation that the clinician is at; rows not available yet are left out.
 */
export function buildFeatures(r: PatientRecord, nowH = WINDOW_H): Features {
  const X: Record<string, number | null> = {};
  const fem = r.sex === "F";

  // X = DataFrame({"age", "male", "hosp"}); hospital_num is never in a note.
  X.age = num(r.age);
  X.male = b(r.sex === "M");
  X.hosp = null;

  // labs windowed on avail_h; troponin sorted by avail_h; t0/t1 are collection hours.
  const labs = byHours(r.labs.filter((l) => inWindow(l.hours + LAB_TURNAROUND_H, nowH)));
  const trop = labs.filter((l) => l.test === "troponin");
  const first = trop.length ? trop[0].value : null;
  const last = trop.length ? trop[trop.length - 1].value : null;
  const peak = trop.length ? Math.max(...trop.map((l) => l.value)) : null;
  const t0 = trop.length ? trop[0].hours : null;
  const t1 = trop.length ? trop[trop.length - 1].hours : null;
  const n = trop.length;
  const delta = first === null || last === null ? null : last - first;
  const rel = delta === null ? null : delta / Math.max(first!, 1);
  const absRel = rel === null ? null : Math.abs(rel);
  const rate = delta === null || t0 === t1 ? null : delta / (t1! - t0!);
  const ratio = peak === null ? null : peak / (fem ? 16 : 34);
  const logRatio = ratio === null ? null : num(Math.log(ratio));
  Object.assign(X, {
    trop_first: first,
    trop_peak: peak,
    trop_last: last,
    trop_n: n,
    trop_has: b(first !== null),
    trop_delta: delta,
    trop_rel: rel,
    trop_abs_rel: absRel,
    trop_rate: rate,
    trop_ratio: ratio,
    trop_log_ratio: logRatio,
    trop_above_url: first === null ? null : b(ratio !== null && ratio > 1),
    trop_udmi: n > 1 ? b(ratio !== null && ratio > 1 && absRel !== null && absRel >= 0.2) : null,
  });

  // ECG: first row in the window; one-hot each category; ischemic_count.
  const ecg = r.ecg && inWindow(r.ecg.hours, nowH) ? r.ecg : null;
  X.has_ecg = b(ecg !== null);
  X.ecg_h = ecg ? ecg.hours : null;
  X.trop_minus_ecg_h = t0 === null || !ecg ? null : t0 - ecg.hours;
  if (ecg) {
    for (const c of ["st_segment", "t_wave", "q_wave", "affected_region", "conduction_abnormality", "rhythm"] as const) {
      if (ecg[c]) X[`${c}_${ecg[c]}`] = 1;
    }
  }
  X.ischemic_count = ["st_segment_Elevation", "st_segment_Depression", "t_wave_Inverted", "q_wave_Pathological"].reduce((s, k) => s + (X[k] ?? 0), 0);

  // Symptoms, admission reasons, history from the complaint text.
  const txt = r.complaint_text.toLowerCase();
  for (const [k, p] of Object.entries(SYM)) X[`sym_${k}`] = b(p.test(txt));
  for (const a of r.admission_reasons) X[`adm_${a}`] = (X[`adm_${a}`] ?? 0) + 1; // crosstab counts
  X.sym_atypical = b(X.sym_chest === 0 && [X.sym_dyspnea, X.sym_sweat, X.sym_nausea, X.sym_light].some((v) => v === 1));
  for (const [k, p] of Object.entries(HIS)) X[`hx_${k}`] = b(p.test(txt));
  let nComorb = 0;
  for (const c of r.comorbidities) {
    X[`cm_${c}`] = (X[`cm_${c}`] ?? 0) + 1;
    nComorb++;
  }
  X.n_comorb = nComorb;
  X.n_risk = ["hx_cad_ihd", "hx_lipid", "hx_family", "hx_htn", "hx_smoke", "hx_dm"].reduce((s, k) => s + (X[k] ?? 0), 0);
  X.hx_cad_personal = b(CADP.test(txt.replace(/family history[^.;]*/g, " ")));
  X.hx_family_cad = b(/family history[^.;]*(?:coronary|ischemic|ischaemic|heart|\bmi\b|cad|ihd|cardiac)/.test(txt));
  X.dm_x_atypical = b((X.hx_dm ?? 0) + (X.cm_Diabetes ?? 0) > 0) * X.sym_atypical;

  // Other labs: first value per test (sorted by avail_h).
  for (const l of labs) if (l.test !== "troponin" && X[`lab_${l.test}`] === undefined) X[`lab_${l.test}`] = l.value;

  // Vitals: first, max, min per type (sorted by meas_h).
  for (const v of byHours(r.vitals.filter((v) => inWindow(v.hours, nowH)))) {
    X[`v1_${v.type}`] ??= v.value;
    X[`vmax_${v.type}`] = Math.max(X[`vmax_${v.type}`] ?? -Infinity, v.value);
    X[`vmin_${v.type}`] = Math.min(X[`vmin_${v.type}`] ?? Infinity, v.value);
  }

  for (const i of r.imaging) if (inWindow(i.hours, nowH)) X[`img_${i.modality}`] = (X[`img_${i.modality}`] ?? 0) + 1;

  if (X.v1_hr != null && X.v1_sbp != null) X.shock_index = X.v1_hr / X.v1_sbp;

  // CKD-EPI 2021 eGFR from creatinine (µmol/L).
  if (X.lab_creatinine != null) {
    const scr = X.lab_creatinine / 88.4;
    const k = fem ? 0.7 : 0.9;
    const al = fem ? -0.241 : -0.302;
    const egfr = X.age === null ? null : 142 * Math.min(scr / k, 1) ** al * Math.max(scr / k, 1) ** -1.2 * 0.9938 ** X.age * (fem ? 1.012 : 1);
    X.egfr = num(egfr);
    X.egfr_lt60 = X.egfr === null ? null : b(X.egfr < 60);
    X.ckd_x_trop_absrel = mul(absRel, X.egfr_lt60);
    X.ckd_x_trop_ratio = mul(logRatio, X.egfr_lt60);
  }
  X.ischemic_x_trop = mul(logRatio, X.ischemic_count);

  // align(): exactly the model's columns; absent categories -> 0, absent measurements -> null; inf -> null.
  return Object.fromEntries(
    MODEL_COLUMNS.map((c) => [c, num(X[c]) ?? (ZERO_FILL.some((p) => c.startsWith(p)) ? 0 : null)]),
  ) as Features;
}

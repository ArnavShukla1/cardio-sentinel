import type { Ecg, PatientFeatures } from "@/shared/features";
import type { NextTest, Patient } from "@/shared/types";
import { ALERT_THRESHOLD } from "@/shared/risk";
import { withUpdates } from "@/backend/pipeline/updates";
import { predictMany } from "./predict";

/**
 * "Which test next": the test whose result would move the model's MI probability the most.
 *
 * This is the diagnostic model's what-if, not a treatment effect: for each candidate test we score the same record
 * twice, once with a hypothetical abnormal result and once with a normal one, and report both probabilities.
 * It says how much a result would change the model's estimate, not that doing the test changes the patient.
 *
 * Only tests the model reads are candidates: troponin (serial values drive first/peak/last/delta/rate) and the
 * ECG (the model reads the first ECG only, so a repeat ECG cannot move the score and is never suggested).
 */

const WINDOW_H = 6; // the model reads hours 0-6 only
const TROP_REPEAT_H = 3; // 0/3 h serial troponin
const TROP_NORMAL = 10; // ng/L, below the 99th-percentile URL for both sexes (F 16, M 34)
const TROP_HIGH_MIN = 100; // ng/L, clearly above the URL when the last value was normal

/** Latest time in the record, as hours since presentation: the default "now". */
export function latestH(r: PatientFeatures): number {
  const ts = [
    ...r.labs.map((l) => l.available_h ?? l.collected_h),
    ...r.vitals.map((v) => v.measured_h),
    ...r.imaging.map((i) => i.ordered_h),
    r.ecg?.performed_h,
  ];
  return Math.max(0, ...ts.filter((t): t is number => t != null));
}

const NORMAL_ECG: Omit<Ecg, "performed_h"> = { rhythm: "Normal sinus", st_segment: "Normal", t_wave: "Normal", q_wave: "Normal", affected_region: null, conduction_abnormality: null };
const ISCHAEMIC_ECG: Omit<Ecg, "performed_h"> = { ...NORMAL_ECG, st_segment: "Depression", t_wave: "Inverted", affected_region: "Lateral" };

export interface Scenario {
  test: string;
  high: PatientFeatures;
  normal: PatientFeatures;
}

/** The candidate tests for this record at `nowH`, each with its abnormal and normal hypothetical record. */
export function scenarios(r: PatientFeatures, nowH: number): Scenario[] {
  // ponytail: past hour 5 the hypothetical result is placed at the window edge, since the model ignores later data
  const at = Math.min(nowH, WINDOW_H - 1);
  const out: Scenario[] = [];

  const trops = r.labs.filter((l) => l.test === "troponin");
  const last = trops.at(-1);
  // Unknown collection time counts as old: we cannot tell the repeat is already done.
  if (trops.length < 2 || last!.collected_h == null || nowH - last!.collected_h >= TROP_REPEAT_H) {
    const lab = (value: number) => ({ ...r, labs: [...r.labs, { test: "troponin" as const, value, collected_h: at, available_h: at + 1 }] });
    out.push({
      test: trops.length ? "Repeat troponin" : "Troponin",
      high: lab(Math.max(2 * (last?.value ?? 0), TROP_HIGH_MIN)),
      normal: lab(TROP_NORMAL),
    });
  }

  if (!r.ecg) {
    out.push({
      test: "ECG",
      high: { ...r, ecg: { ...ISCHAEMIC_ECG, performed_h: at } },
      normal: { ...r, ecg: { ...NORMAL_ECG, performed_h: at } },
    });
  }
  return out;
}

/** The test whose outcomes straddle the alert threshold, else the widest spread. `probs` = [high, normal] per scenario. */
export function pick(tests: string[], probs: number[]): NextTest | null {
  const options = tests.map((test, i) => ({ test, ifHigh: probs[2 * i], ifNormal: probs[2 * i + 1] }));
  const key = (o: NextTest) => {
    const straddles = Math.min(o.ifHigh, o.ifNormal) < ALERT_THRESHOLD && Math.max(o.ifHigh, o.ifNormal) >= ALERT_THRESHOLD;
    return (straddles ? 1 : 0) + Math.abs(o.ifHigh - o.ifNormal); // spread < 1, so straddling always wins
  };
  return options.sort((a, b) => key(b) - key(a))[0] ?? null;
}

/** Suggested next test for a record, scored by the model service in one batch. Null when no test the model reads is pending. */
export async function nextTestFor(r: PatientFeatures, nowH = latestH(r)): Promise<NextTest | null> {
  const s = scenarios(r, nowH);
  if (!s.length) return null;
  return pick(
    s.map((x) => x.test),
    await predictMany(s.flatMap((x) => [x.high, x.normal])),
  );
}

/** For Analysis.nextTest: the patient's note record plus posted results, as rescore() scores them. */
export async function nextTest(patient: Patient): Promise<NextTest | null> {
  return patient.features ? nextTestFor(withUpdates(patient.features, patient.events)) : null;
}

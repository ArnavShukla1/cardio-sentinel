"""
Feature building and scoring for the Stage 1 MI model, copied from the training notebook (Cell B) so the
app scores patients exactly the way the model was trained. Do not "improve" build(): any change here
breaks parity with training. The regexes and the troponin test name come from the model file itself.

Input is a list of ClinicalRecord dicts (see src/shared/features.ts); records_to_tables() turns them
into the same eight tables the training data had, then build() makes the 128 features.
"""
import re
import numpy as np
import pandas as pd

ZERO_FILL_DEFAULT = ("st_segment_", "t_wave_", "q_wave_", "affected_region_", "conduction_abnormality_", "rhythm_", "adm_", "cm_", "img_")
TROPONIN = "troponin"  # the app's name for the troponin lab; mapped to the dataset's test name from the model file


class Model:
    """Wraps the dict saved by the notebook: {hgb, lr, cols, log_cols, trop_names, SYM, HIS, CADP, tiers, ...}."""

    def __init__(self, M):
        self.M = M
        self.cols = list(M["cols"])
        self.log_cols = list(M.get("log_cols", ["trop_first", "trop_peak", "trop_last"]))
        self.zero_fill = tuple(M.get("zero_fill_prefixes", ZERO_FILL_DEFAULT))
        self.trop_names = list(M["trop_names"])
        self.SYM, self.HIS, self.CADP = M["SYM"], M["HIS"], M["CADP"]
        self.window = float(M.get("window_hours", 6))

    # ------------------------------------------------------------------ build(): verbatim from training
    def build(self, T):
        trop_names, SYM, HIS, CADP = self.trop_names, self.SYM, self.HIS, self.CADP
        E = T["encounters"].drop_duplicates("encounter_num").set_index("encounter_num"); idx = E.index
        xt = lambda df, col: pd.crosstab(df.encounter_num, df[col]).reindex(idx).fillna(0)
        labs = T["labs"][T["labs"].avail_h.between(0, 6)]
        vit = T["vitals"][T["vitals"].meas_h.between(0, 6)]
        img = T["imaging"][T["imaging"].order_h.between(0, 6)]
        ecg_t = T["ecg"][T["ecg"].ecg_h.between(0, 6)]
        fem = (E.sex == "F").values
        X = pd.DataFrame({"age": E.age, "male": (E.sex == "M").astype(int), "hosp": E.hospital_num})
        Tr = labs[labs.test_name.isin(trop_names)].sort_values(["encounter_num", "avail_h"]); g = Tr.groupby("encounter_num")
        tr = pd.DataFrame({"first": g.value.first(), "peak": g.value.max(), "last": g.value.last(), "n": g.size(),
                           "t0": g.coll_h.first(), "t1": g.coll_h.last()}).reindex(idx)
        tr["has"] = tr["first"].notna().astype(int); tr["n"] = tr["n"].fillna(0)
        tr["delta"] = tr["last"] - tr["first"]; tr["rel"] = tr.delta / tr["first"].clip(lower=1); tr["abs_rel"] = tr.rel.abs()
        tr["rate"] = tr.delta / (tr.t1 - tr.t0).replace(0, np.nan)
        tr["ratio"] = tr.peak / np.where(fem, 16, 34); tr["log_ratio"] = np.log(tr.ratio)
        tr["above_url"] = (tr.ratio > 1).astype(float).where(tr.has == 1)
        tr["udmi"] = ((tr.ratio > 1) & (tr.abs_rel >= 0.2)).astype(float).where(tr.n > 1)
        X = X.join(tr.drop(columns=["t0", "t1"]).add_prefix("trop_"))
        G = ecg_t.drop_duplicates("encounter_num").set_index("encounter_num").reindex(idx)
        X["has_ecg"] = G.performed_date_time.notna().astype(int)
        X["ecg_h"] = G["ecg_h"]
        X["trop_minus_ecg_h"] = tr["t0"] - G["ecg_h"]
        for c in ["st_segment", "t_wave", "q_wave", "affected_region", "conduction_abnormality", "rhythm"]:
            X = X.join(pd.get_dummies(G[c], prefix=c, dtype=float))
        X["ischemic_count"] = X.filter(regex="st_segment_(Elevation|Depression)|t_wave_Inverted|q_wave_Pathological").sum(axis=1)
        txt = T["presenting_complaint"].drop_duplicates("encounter_num").set_index("encounter_num").complaint_text.reindex(idx).fillna("").str.lower()
        for k, p in SYM.items(): X[f"sym_{k}"] = txt.str.contains(p).astype(int)
        X = X.join(xt(T["admission_reasons"], "admission_reason").add_prefix("adm_"))
        X["sym_atypical"] = ((X.sym_chest == 0) & X[["sym_dyspnea", "sym_sweat", "sym_nausea", "sym_light"]].max(axis=1).astype(bool)).astype(int)
        for k, p in HIS.items(): X[f"hx_{k}"] = txt.str.contains(p).astype(int)
        com = xt(T["comorbidities"], "comorbidity").add_prefix("cm_"); X = X.join(com)
        X["n_comorb"] = com.sum(axis=1)
        X["n_risk"] = X[["hx_cad_ihd", "hx_lipid", "hx_family", "hx_htn", "hx_smoke", "hx_dm"]].sum(axis=1)
        X["hx_cad_personal"] = txt.str.replace(r"family history[^.;]*", " ", regex=True).str.contains(CADP).astype(int)
        X["hx_family_cad"] = txt.str.contains(r"family history[^.;]*(?:coronary|ischemic|ischaemic|heart|\bmi\b|cad|ihd|cardiac)").astype(int)
        X["dm_x_atypical"] = ((X.hx_dm + X.get("cm_Diabetes", 0)) > 0).astype(int) * X.sym_atypical
        Lb = labs[~labs.test_name.isin(trop_names)].sort_values(["encounter_num", "avail_h"])
        X = X.join(Lb.groupby(["encounter_num", "test_name"]).value.first().unstack().reindex(idx).add_prefix("lab_"))
        Vt = vit.sort_values(["encounter_num", "meas_h"]).groupby(["encounter_num", "vital_type"]).value
        X = X.join(pd.concat([Vt.first().unstack().add_prefix("v1_"), Vt.max().unstack().add_prefix("vmax_"), Vt.min().unstack().add_prefix("vmin_")], axis=1).reindex(idx))
        X = X.join(xt(img, "modality").add_prefix("img_"))
        if {"v1_hr", "v1_sbp"} <= set(X.columns): X["shock_index"] = X.v1_hr / X.v1_sbp
        crc = [c for c in X.columns if c.lower() == "lab_creatinine"]
        if crc:
            scr = X[crc[0]] / 88.4; k = np.where(fem, 0.7, 0.9); al = np.where(fem, -0.241, -0.302)
            X["egfr"] = 142 * np.minimum(scr / k, 1) ** al * np.maximum(scr / k, 1) ** -1.2 * 0.9938 ** E.age * np.where(fem, 1.012, 1.0)
            X["egfr_lt60"] = (X.egfr < 60).astype(float).where(X.egfr.notna())
            X["ckd_x_trop_absrel"] = X.trop_abs_rel * X.egfr_lt60; X["ckd_x_trop_ratio"] = X.trop_log_ratio * X.egfr_lt60
        X["ischemic_x_trop"] = X.trop_log_ratio * X.ischemic_count
        return X.replace([np.inf, -np.inf], np.nan), txt

    def align(self, Xb):
        """Give any patient(s) exactly the model's columns: absent yes/no categories -> 0, absent measurements -> blank."""
        Xb = Xb.reindex(columns=self.cols)
        z = [c for c in self.cols if c.startswith(self.zero_fill)]
        Xb[z] = Xb[z].fillna(0)
        return Xb.astype(float)

    # ------------------------------------------------------------------ predict(): verbatim from training
    @staticmethod
    def _logit(p):
        p = np.clip(p, 1e-6, 1 - 1e-6)
        return np.log(p / (1 - p))

    def _lr_frame(self, Xm):
        Z = Xm.copy(); Z[self.log_cols] = np.log1p(Z[self.log_cols]); return Z

    def components(self, X):
        Xb = self.align(X)
        p_h = np.mean([m.predict_proba(Xb)[:, 1] for m in self.M["hgb"]], axis=0)
        p_l = self.M["lr"].predict_proba(self._lr_frame(Xb))[:, 1]
        return p_h, p_l

    def predict_frame(self, X):
        p_h, p_l = self.components(X)
        return 1 / (1 + np.exp(-(self._logit(p_h) + self._logit(p_l)) / 2)), p_h, p_l

    # ------------------------------------------------------------------ app records -> training tables
    def records_to_tables(self, records, as_of_h=None):
        """ClinicalRecord dicts -> the eight training tables, keeping only data available at as_of_h (hours since presentation)."""
        cut = self.window if as_of_h is None else float(as_of_h)
        trop = self.trop_names[0]
        rows = {k: [] for k in ["encounters", "labs", "vitals", "imaging", "ecg", "presenting_complaint", "admission_reasons", "comorbidities"]}
        for i, r in enumerate(records):
            e = r.get("_id", f"r{i}")
            rows["encounters"].append({"encounter_num": e, "age": r.get("age"), "sex": r.get("sex"), "hospital_num": r.get("hospital")})
            rows["presenting_complaint"].append({"encounter_num": e, "complaint_text": r.get("complaint_text") or ""})
            for a in r.get("admission_reasons") or []: rows["admission_reasons"].append({"encounter_num": e, "admission_reason": a})
            for c in r.get("comorbidities") or []: rows["comorbidities"].append({"encounter_num": e, "comorbidity": c})
            t = available_at(timed(r), cut)
            for lab in t["labs"]:
                rows["labs"].append({"encounter_num": e, "test_name": trop if lab["test"] == TROPONIN else lab["test"], "value": float(lab["value"]),
                                     "coll_h": float(lab["collected_h"]), "avail_h": float(lab["available_h"])})
            for v in t["vitals"]:
                rows["vitals"].append({"encounter_num": e, "vital_type": v["type"], "value": float(v["value"]), "meas_h": float(v["measured_h"])})
            for im in t["imaging"]:
                rows["imaging"].append({"encounter_num": e, "modality": im["modality"], "order_h": float(im["ordered_h"])})
            if t["ecg"]:
                ecg = t["ecg"]
                rows["ecg"].append({"encounter_num": e, "performed_date_time": "performed", "ecg_h": float(ecg["performed_h"]),
                                    **{c: ecg.get(c) for c in ["rhythm", "st_segment", "t_wave", "q_wave", "affected_region", "conduction_abnormality"]}})
        cols = {"encounters": ["encounter_num", "age", "sex", "hospital_num"],
                "labs": ["encounter_num", "test_name", "value", "coll_h", "avail_h"],
                "vitals": ["encounter_num", "vital_type", "value", "meas_h"],
                "imaging": ["encounter_num", "modality", "order_h"],
                "ecg": ["encounter_num", "performed_date_time", "ecg_h", "rhythm", "st_segment", "t_wave", "q_wave", "affected_region", "conduction_abnormality"],
                "presenting_complaint": ["encounter_num", "complaint_text"],
                "admission_reasons": ["encounter_num", "admission_reason"],
                "comorbidities": ["encounter_num", "comorbidity"]}
        T = {k: pd.DataFrame(v, columns=cols[k]) for k, v in rows.items()}
        for k, c in [("labs", "value"), ("labs", "coll_h"), ("labs", "avail_h"), ("vitals", "value"), ("vitals", "meas_h"),
                     ("imaging", "order_h"), ("ecg", "ecg_h"), ("encounters", "age"), ("encounters", "hospital_num")]:
            T[k][c] = pd.to_numeric(T[k][c], errors="coerce")
        for c in ["admission_reason", "comorbidity"]:
            t = "admission_reasons" if c == "admission_reason" else "comorbidities"
            T[t][c] = T[t][c].astype(object)
        return T

    def features(self, records, as_of_h=None):
        recs = [dict(r, _id=f"r{i}") for i, r in enumerate(records)]
        X, _ = self.build(self.records_to_tables(recs, as_of_h))
        return X.loc[[r["_id"] for r in recs]]

    # ------------------------------------------------------------------ vocabulary the model knows (for the schema check)
    def vocab(self):
        pick = lambda pre: sorted(c[len(pre):] for c in self.cols if c.startswith(pre))
        return {"labs": [TROPONIN] + pick("lab_"), "vitals": sorted({c.split("_", 1)[1] for c in self.cols if c.startswith(("v1_", "vmax_", "vmin_"))}),
                "rhythm": pick("rhythm_"), "st_segment": pick("st_segment_"), "t_wave": pick("t_wave_"), "q_wave": pick("q_wave_"),
                "affected_region": pick("affected_region_"), "conduction_abnormality": pick("conduction_abnormality_"),
                "comorbidities": pick("cm_"), "admission_reasons": pick("adm_"), "imaging": pick("img_")}


def timed(record):
    """Copy of the record with every missing time filled in with the typical timing from training, so scoring,
    drivers and the missing-data list all agree on what was available when."""
    r = dict(record)
    given = [l for l in record.get("labs") or [] if l.get("value") is not None]
    labs = []
    for lab in sorted((l for l in given if l["test"] != TROPONIN), key=_lab_order):
        coll = 1.0 if lab.get("collected_h") is None else lab["collected_h"]  # other labs: typically ~1 h in training
        labs.append(dict(lab, collected_h=coll, available_h=coll + 0.9 if lab.get("available_h") is None else lab["available_h"]))
    for lab, coll in zip(trops := [l for l in given if l["test"] == TROPONIN], _troponin_times(trops)):
        labs.append(dict(lab, collected_h=coll, available_h=coll + 0.9 if lab.get("available_h") is None else lab["available_h"]))
    r["labs"] = labs
    r["vitals"] = [dict(v, measured_h=1.2 * j / 5 if v.get("measured_h") is None else v["measured_h"])
                   for j, v in enumerate(record.get("vitals") or []) if v.get("value") is not None]
    r["imaging"] = [dict(i, ordered_h=2.6 if i.get("ordered_h") is None else i["ordered_h"]) for i in record.get("imaging") or []]
    ecg = record.get("ecg")
    r["ecg"] = dict(ecg, performed_h=0.75 if ecg.get("performed_h") is None else ecg["performed_h"]) if ecg else None
    return r


def available_at(record, cut):
    """Only what was available by `cut` hours after presentation (labs by result time). Expects a timed() record."""
    r = dict(record)
    r["labs"] = [l for l in record["labs"] if l["available_h"] <= cut]
    r["vitals"] = [v for v in record["vitals"] if v["measured_h"] <= cut]
    r["imaging"] = [i for i in record["imaging"] if i["ordered_h"] <= cut]
    r["ecg"] = record["ecg"] if record["ecg"] and record["ecg"]["performed_h"] <= cut else None
    return r


def _troponin_times(trops):
    """Collection times for troponins in the order the note lists them. A missing time gets the typical one from
    training (first ~0.9 h, repeats ~2.7 h apart), kept between its neighbours' known times so a series is never
    reordered: "185 (no time), then 342 at 3 h" stays rising, not "342 -> 185"."""
    known = [t.get("collected_h") for t in trops]
    out, prev = [], None
    for i, t in enumerate(known):
        if t is None:
            nxt = next((k for k in known[i + 1:] if k is not None), None)
            t = 0.93 + 2.7 * i
            if prev is not None and t <= prev: t = prev + 2.7
            if nxt is not None and t >= nxt: t = (prev + nxt) / 2 if prev is not None else max(0.0, nxt - 2.7)
        out.append(t)
        prev = t
    return out


def _lab_order(lab):
    h = lab.get("collected_h")
    return (lab.get("test", ""), float("inf") if h is None else h)


# ---------------------------------------------------------------------- drivers
LAB_UNITS = {"troponin": "ng/L", "creatinine": "µmol/L", "haemoglobin": "g/L", "sodium": "mmol/L", "potassium": "mmol/L",
             "glucose": "mmol/L", "urea": "mmol/L", "wbc": "×10⁹/L"}
VITAL_LABELS = {"hr": ("Heart rate", "bpm"), "sbp": ("Systolic BP", "mmHg"), "dbp": ("Diastolic BP", "mmHg"),
                "respiratory_rate": ("Respiratory rate", "/min"), "temperature": ("Temperature", "°C")}
SYM_LABELS = {"chest": "Chest pain or pressure", "radiat": "Pain radiating (arm/jaw)", "exertion": "Symptoms on exertion",
              "sweat": "Sweating", "dyspnea": "Shortness of breath", "nausea": "Nausea or vomiting", "fever_cough": "Fever or cough",
              "light": "Lightheaded or dizzy", "palp": "Palpitations"}
HIS_LABELS = {"cad_ihd": "History of coronary disease", "lipid": "High cholesterol", "family": "Family history",
              "stroke": "Prior stroke or TIA", "htn": "Hypertension", "smoke": "Smoking", "dm": "Diabetes (in note)",
              "ckd": "Kidney disease (in note)", "hf": "Heart failure (in note)", "pvd": "Peripheral vascular disease"}


def _fmt(x):
    return f"{x:.0f}" if abs(x) >= 10 else f"{x:.1f}"


def _without(record, **changes):
    r = dict(record); r.update(changes); return r


def occlusions(model, record):
    """(label, value_text, record_without_it) for each piece of information the record contains."""
    out = []
    labs = record.get("labs") or []
    trop = sorted([l for l in labs if l["test"] == TROPONIN and l.get("value") is not None], key=lambda l: (l.get("collected_h") is None, l.get("collected_h") or 0))
    if trop:
        vals = [l["value"] for l in trop]
        out.append(("Troponin", (" → ".join(_fmt(v) for v in vals[:3]) + " ng/L"), _without(record, labs=[l for l in labs if l["test"] != TROPONIN])))
    for test in sorted({l["test"] for l in labs if l["test"] != TROPONIN and l.get("value") is not None}):
        v = next(l["value"] for l in labs if l["test"] == test and l.get("value") is not None)
        out.append((test.capitalize() if test != "wbc" else "WBC", f"{_fmt(v)} {LAB_UNITS.get(test, '')}".strip(), _without(record, labs=[l for l in labs if l["test"] != test])))
    ecg = record.get("ecg")
    if ecg:
        findings = [f"{k.replace('_', ' ')} {ecg[k]}".replace("st segment", "ST").replace("t wave", "T-wave").replace("q wave", "Q-wave")
                    for k in ["st_segment", "t_wave", "q_wave"] if ecg.get(k) and ecg[k] != "Normal"]
        findings += [ecg[k] for k in ["conduction_abnormality", "rhythm"] if ecg.get(k) and ecg[k] != "Normal sinus"]
        if ecg.get("affected_region"): findings.append(f"{ecg['affected_region'].lower()} leads")
        out.append(("ECG", ", ".join(findings) if findings else "no ischaemic changes", _without(record, ecg=None)))
    vit = record.get("vitals") or []
    for t in sorted({v["type"] for v in vit if v.get("value") is not None}):
        v = next(x["value"] for x in vit if x["type"] == t and x.get("value") is not None)
        name, unit = VITAL_LABELS.get(t, (t, ""))
        out.append((name, f"{_fmt(v)} {unit}".strip(), _without(record, vitals=[x for x in vit if x["type"] != t])))
    for c in record.get("comorbidities") or []:
        out.append((c, "comorbidity", _without(record, comorbidities=[x for x in record["comorbidities"] if x != c])))
    for a in record.get("admission_reasons") or []:
        out.append((a, "admission reason", _without(record, admission_reasons=[x for x in record["admission_reasons"] if x != a])))
    for m in sorted({i["modality"] for i in record.get("imaging") or []}):
        out.append((f"{m} ordered", "imaging order", _without(record, imaging=[i for i in record["imaging"] if i["modality"] != m])))
    if record.get("age") is not None:
        out.append(("Age", f"{record['age']}", _without(record, age=None)))
    text = (record.get("complaint_text") or "").lower()
    for k, p in model.SYM.items():
        if re.search(p, text): out.append((SYM_LABELS.get(k, k), "in note", _without(record, complaint_text=re.sub(p, " ", text))))
    for k, p in model.HIS.items():
        if re.search(p, text): out.append((HIS_LABELS.get(k, k), "in note", _without(record, complaint_text=re.sub(p, " ", text))))
    return out


def explain(model, record, as_of_h=None, top=6):
    """Score one record and attribute it: each driver's effect is the change in log-odds when that information is removed."""
    record = available_at(timed(record), model.window if as_of_h is None else float(as_of_h))  # labels show only what was known then
    occ = occlusions(model, record)
    X = model.features([record] + [r for _, _, r in occ], as_of_h)
    p, p_h, p_l = model.predict_frame(X)
    lo = model._logit(p)
    drivers = [{"feature": lab, "value": val, "shap": round(float(lo[0] - lo[i + 1]), 4)} for i, (lab, val, _) in enumerate(occ)]
    drivers = [d for d in drivers if abs(d["shap"]) >= 0.01]
    drivers.sort(key=lambda d: -abs(d["shap"]))
    return float(p[0]), float(p_h[0]), float(p_l[0]), drivers[:top]


def missing_fields(record, as_of_h=None):
    """Key information the model would use that this record does not have yet (shown as imputed)."""
    record = available_at(timed(record), 6 if as_of_h is None else float(as_of_h))
    tests = {l["test"] for l in record["labs"]}
    miss = [t for t in ["troponin", "creatinine", "haemoglobin", "sodium", "potassium", "glucose", "urea", "wbc"] if t not in tests]
    if not record.get("ecg"): miss.append("ecg")
    if not record.get("vitals"): miss.append("vitals")
    if record.get("age") is None: miss.append("age")
    if record.get("sex") is None: miss.append("sex")
    return miss

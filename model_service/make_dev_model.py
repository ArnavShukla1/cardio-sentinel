"""
Build a DEV model so the app can be developed before the real export arrives:
made-up patients in the real dataset's vocabulary and timing, then the exact training recipe from the notebook.
The numbers it gives are not real. The real model replaces models/mi_model.dev.joblib with models/mi_model.joblib.

  npm run model:dev        (about a minute)
"""
import sys
from pathlib import Path

import joblib, numpy as np, pandas as pd, sklearn
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).parent))
from mi_features import Model  # noqa: E402

TROP = "High-sensitivity troponin I"
LABS = {"haemoglobin": (113, 18), "sodium": (138, 4), "creatinine": (83, 40), "wbc": (8.2, 3), "potassium": (4.2, 0.5), "glucose": (6.3, 2), "urea": (6.7, 3)}
VITALS = {"hr": (84, 15), "sbp": (128, 20), "dbp": (73, 12), "respiratory_rate": (19, 3), "temperature": (36.8, 0.5)}
COMORB = ["Chronic kidney disease", "Hemiplegia or paraplegia", "Congestive heart failure", "Cerebrovascular disease", "Diabetes", "Dementia",
          "Chronic pulmonary disease, including COPD", "Malignancy", "Rheumatic/connective-tissue disease", "Peripheral vascular disease",
          "Moderate or severe liver disease", "AIDS/HIV", "Peptic ulcer disease", "Mild liver disease"]
ADM = ["Chest discomfort", "Shortness of breath", "Sweating", "Palpitations", "Vomiting", "Heartburn", "Nausea", "Diarrhea", "Fatigue or weakness",
       "Reduced exercise tolerance", "Abdominal pain", "Chills", "Lightheadedness", "Reduced urine output", "Feeling feverish", "Cough", "Leg swelling"]
IMG = ["X-ray", "CT", "Ultrasound", "Echocardiography", "MRI"]
SYMS = ["chest discomfort", "chest pain radiating to the left arm", "breathless", "sweating", "nausea", "lightheadedness", "palpitations",
        "fatigue and weakness", "cough and fever", "symptoms on exertion"]
HIST = ["diabetes", "hypertension", "dyslipidemia", "chronic kidney disease", "heart failure", "prior stroke", "coronary artery disease",
        "smoking history", "family history of coronary disease"]

SYM_RE = {"chest": r"chest\s*(?:pain|pressure|tight\w*|discomfort|heaviness)", "radiat": r"radiat\w*|\barm\b|\bjaw\b",
          "exertion": r"exert\w*|exercise", "sweat": r"diaphore\w*|sweat\w*|perspiration|clammy",
          "dyspnea": r"short(?:ness)?\s*of\s*breath|dyspn\w*|\bsob\b|breathless", "nausea": r"nause\w*|vomit\w*",
          "fever_cough": r"fever|cough|chill", "light": r"light.?headed\w*|dizz\w*", "palp": r"palpitat\w*"}
CADP = r"coronary artery|ischemic heart|ischaemic heart|\bihd\b|\bcad\b|angina|prior mi|myocardial infarct|\bpci\b|cabg|stent"
HIS_RE = {"cad_ihd": CADP, "lipid": r"dyslipid\w*|lipid|cholesterol", "family": r"family history", "stroke": r"stroke|\btia\b|cerebrovasc",
          "htn": r"hypertens\w*|high blood pressure", "smoke": r"smok\w*|tobacco|pack.?year", "dm": r"diabet\w*",
          "ckd": r"kidney|renal|ckd", "hf": r"heart failure|chf", "pvd": r"peripheral vascular|peripheral arter"}


def make_tables(n=6000, seed=0):
    rng = np.random.default_rng(seed)
    R = {k: [] for k in ["encounters", "labs", "vitals", "imaging", "ecg", "presenting_complaint", "admission_reasons", "comorbidities"]}
    y = {}
    for i in range(n):
        e = f"D{i:05d}"
        age = int(np.clip(rng.normal(70, 18), 18, 105)); sex = rng.choice(["F", "M"])
        com = list(rng.choice(COMORB, rng.integers(0, 4), replace=False))
        z = -3.6 + 0.03 * (age - 70) + 0.4 * (sex == "M") + 0.8 * ("Chronic kidney disease" in com) + 0.5 * ("Diabetes" in com)
        mi = rng.random() < 1 / (1 + np.exp(-z)); y[e] = int(mi)
        R["encounters"].append({"encounter_num": e, "age": age, "sex": sex, "hospital_num": int(rng.integers(1, 6))})
        R["comorbidities"] += [{"encounter_num": e, "comorbidity": c} for c in com]
        adm = list(rng.choice(ADM, rng.integers(1, 3), replace=False))
        if mi and rng.random() < 0.3: adm = ["Chest discomfort"] + adm[:1]
        R["admission_reasons"] += [{"encounter_num": e, "admission_reason": a} for a in dict.fromkeys(adm)]
        syms = list(rng.choice(SYMS, rng.integers(1, 3), replace=False))
        if mi and rng.random() < 0.35: syms.insert(0, rng.choice(SYMS[:2]))
        hist = list(rng.choice(HIST, rng.integers(0, 3), replace=False))
        R["presenting_complaint"].append({"encounter_num": e, "complaint_text": f"the patient describes {' and '.join(dict.fromkeys(syms))}. medical history includes {', '.join(hist) or 'nothing notable'}."})
        if rng.random() < (0.55 if mi else 0.35):
            base = rng.lognormal(np.log(45 if mi else 10), 1.5)
            t = 0.2 + rng.random() * 1.5
            for k in range(rng.integers(1, 4)):
                v = base * ((1 + rng.random()) ** k if mi else rng.normal(1, 0.25))
                R["labs"].append({"encounter_num": e, "test_name": TROP, "value": max(v, 1.0), "coll_h": t, "avail_h": min(t + 0.9, 6)})
                t += 2.2 + rng.random()
                if t > 5: break
        for name, (mu, sd) in LABS.items():
            if rng.random() < 0.82:
                v = rng.normal(mu, sd) * (1.8 if name == "creatinine" and "Chronic kidney disease" in com else 1)
                ch = 0.5 + rng.random()
                R["labs"].append({"encounter_num": e, "test_name": name, "value": max(v, 0.1), "coll_h": ch, "avail_h": ch + 0.9})
        for k in range(rng.integers(1, 3)):
            h = k * 1.5 + rng.random() * 0.5
            for name, (mu, sd) in VITALS.items():
                R["vitals"].append({"encounter_num": e, "vital_type": name, "value": rng.normal(mu + (8 if mi and name == "hr" else 0), sd), "meas_h": h})
        if rng.random() < 0.9:
            st = rng.choice(["Normal", "Depression", "Elevation"], p=[0.75, 0.17, 0.08] if mi else [0.88, 0.1, 0.02])
            R["ecg"].append({"encounter_num": e, "performed_date_time": "x", "ecg_h": rng.random() * 2,
                             "rhythm": rng.choice(["Normal sinus", "Sinus tachycardia", "Atrial fibrillation", "Sinus bradycardia"], p=[0.7, 0.13, 0.1, 0.07]),
                             "st_segment": st, "t_wave": rng.choice(["Normal", "Nonspecific abnormality", "Inverted", "Peaked"], p=[0.4, 0.2, 0.37, 0.03] if mi else [0.68, 0.17, 0.13, 0.02]),
                             "q_wave": rng.choice(["Normal", "Pathological"], p=[0.8, 0.2] if mi else [0.93, 0.07]),
                             "affected_region": rng.choice(["Anterior", "Inferior", "Lateral", "Diffuse"]) if st != "Normal" else None,
                             "conduction_abnormality": rng.choice(["RBBB", "LBBB"]) if rng.random() < 0.09 else None})
        for m in rng.choice(IMG, rng.integers(0, 3), replace=False, p=[0.5, 0.2, 0.15, 0.08, 0.07]):
            R["imaging"].append({"encounter_num": e, "modality": m, "order_h": 0.2 + rng.random() * 4.8})
    T = {k: pd.DataFrame(v) for k, v in R.items()}
    return T, pd.Series(y)


def skeleton():
    return {"trop_names": [TROP], "SYM": SYM_RE, "HIS": HIS_RE, "CADP": CADP, "cols": [], "window_hours": 6,
            "log_cols": ["trop_first", "trop_peak", "trop_last"],
            "zero_fill_prefixes": ["st_segment_", "t_wave_", "q_wave_", "affected_region_", "conduction_abnormality_", "rhythm_", "adm_", "cm_", "img_"]}


# training recipe, verbatim from the notebook
hgb = lambda s=0: HistGradientBoostingClassifier(max_depth=2, learning_rate=0.03, max_iter=1500, min_samples_leaf=40, l2_regularization=2.0,
                                                 early_stopping=True, validation_fraction=0.15, n_iter_no_change=60, scoring="loss", random_state=s)
lr = lambda: make_pipeline(SimpleImputer(strategy="median", add_indicator=True), StandardScaler(), LogisticRegression(C=0.1, max_iter=3000))


def fit(model, X, y, seeds=5):
    model.M.update({"hgb": [hgb(s).fit(X, y) for s in range(seeds)], "lr": lr().fit(model._lr_frame(X), y), "cols": list(X.columns)})
    model.cols = list(X.columns)
    return model


def main():
    T, y = make_tables()
    base = Model(skeleton())
    X, _ = base.build(T)
    y = y.reindex(X.index).astype(int)
    oof = np.zeros(len(X))
    for a, b in StratifiedKFold(5, shuffle=True, random_state=0).split(X, y):
        m = fit(Model(skeleton()), X.iloc[a], y.iloc[a], seeds=1)
        oof[b] = m.predict_frame(X.iloc[b])[0]
    final = fit(Model(skeleton()), X, y)
    from sklearn.metrics import roc_auc_score
    M = final.M
    M.update({"tiers": {"low_below": float(np.quantile(oof, 0.5)), "high_from": float(np.quantile(oof, 0.9))},
              "metrics": {"cv_auroc": round(roc_auc_score(y, oof), 4), "note": "DEV MODEL on made-up data"},
              "versions": {"python": sys.version.split()[0], "sklearn": sklearn.__version__, "pandas": pd.__version__, "numpy": np.__version__},
              "trop_url_ng_l": {"F": 16, "M": 34}, "dev": True})
    out = Path(__file__).resolve().parent.parent / "models" / "mi_model.dev.joblib"
    joblib.dump(M, out, compress=3)
    print(f"dev model: {len(X.columns)} features, made-up AUROC {M['metrics']['cv_auroc']}, tiers {M['tiers']} -> {out}")


if __name__ == "__main__":
    main()

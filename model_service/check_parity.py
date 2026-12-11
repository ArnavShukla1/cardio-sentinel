"""
Parity check: patients scored through the training path (eight tables -> build) must get exactly the same
probability when sent the way the app sends them (ClinicalRecord JSON -> records_to_tables -> build).
  npm run model:check            (uses models/mi_model.joblib if present, else the dev model)
"""
import sys
from pathlib import Path
import joblib, numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from mi_features import Model, explain, TROPONIN  # noqa: E402
from make_dev_model import make_tables, TROP  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
path = ROOT / "models" / ("mi_model.joblib" if (ROOT / "models" / "mi_model.joblib").exists() else "mi_model.dev.joblib")
model = Model(joblib.load(path))
T, _ = make_tables(n=400, seed=7)

# training path
X_tab, _ = model.build(T)
p_tab = model.predict_frame(X_tab)[0]

# app path: the same patients as ClinicalRecord JSON
def records(T):
    by = lambda t: {k: g for k, g in T[t].groupby("encounter_num")}
    labs, vit, img, ecg, adm, com = (by(t) for t in ["labs", "vitals", "imaging", "ecg", "admission_reasons", "comorbidities"])
    txt = T["presenting_complaint"].set_index("encounter_num").complaint_text
    out = []
    for e in T["encounters"].itertuples():
        g = lambda d: d.get(e.encounter_num)
        ec = g(ecg)
        out.append({
            "age": e.age, "sex": e.sex, "hospital": e.hospital_num, "complaint_text": txt[e.encounter_num],
            "admission_reasons": [] if g(adm) is None else list(g(adm).admission_reason),
            "comorbidities": [] if g(com) is None else list(g(com).comorbidity),
            "labs": [] if g(labs) is None else [{"test": TROPONIN if r.test_name == TROP else r.test_name, "value": r.value, "collected_h": r.coll_h, "available_h": r.avail_h} for r in g(labs).itertuples()],
            "vitals": [] if g(vit) is None else [{"type": r.vital_type, "value": r.value, "measured_h": r.meas_h} for r in g(vit).itertuples()],
            "imaging": [] if g(img) is None else [{"modality": r.modality, "ordered_h": r.order_h} for r in g(img).itertuples()],
            "ecg": None if ec is None else {k: (None if v != v else v) for k, v in ec.iloc[0].drop(["encounter_num", "performed_date_time"]).rename({"ecg_h": "performed_h"}).items()},
        })
    return out

recs = records(T)
p_app = model.predict_frame(model.features(recs))[0]
diff = np.abs(p_app - p_tab).max()
print(f"{path.name}: {len(recs)} patients, max |app - training| = {diff:.2e}")
assert diff < 1e-9, "PARITY FAILED"

# one patient alone == the same patient in a batch; explain() returns the same probability
for i in [0, 5, 17]:
    p1 = model.predict_frame(model.features([recs[i]]))[0][0]
    p, _, _, drivers = explain(model, recs[i])
    assert abs(p1 - p_app[i]) < 1e-9 and abs(p - p_app[i]) < 1e-9
# time awareness: nothing after as_of_h is used
r = recs[int(np.argmax([len(x["labs"]) for x in recs]))]
assert model.predict_frame(model.features([r], as_of_h=0))[0][0] != model.predict_frame(model.features([r]))[0][0]
print("parity check ok")

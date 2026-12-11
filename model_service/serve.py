"""
Stage 1 MI model service. Node calls it over localhost; nothing else should.

  npm run model:setup      # once: venv + pinned packages
  npm run model            # serves http://127.0.0.1:8765

GET  /health              {"ok": true, "dev": bool}
GET  /meta                tiers, metrics, versions, vocabulary the model knows
POST /predict             {"record": ClinicalRecord, "as_of_h"?: number, "top"?: number}
                          -> {probability, tier, components: {boosting, logistic}, topDrivers, imputedFields}
POST /predict_batch       {"records": [ClinicalRecord], "as_of_h"?: number} -> {"probabilities": [...]}  (what-ifs)

Model file: $MODEL_PATH, else models/mi_model.joblib (the real export), else models/mi_model.dev.joblib
(trained on made-up data by make_dev_model.py, for building the app before the export arrives).
"""
import json, os, re, sys, warnings
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import joblib, numpy as np, pandas as pd, sklearn

sys.path.insert(0, str(Path(__file__).parent))
from mi_features import Model, explain, missing_fields  # noqa: E402

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parent.parent
REAL, DEV = ROOT / "models" / "mi_model.joblib", ROOT / "models" / "mi_model.dev.joblib"


def load():
    path = Path(os.environ["MODEL_PATH"]) if os.environ.get("MODEL_PATH") else (REAL if REAL.exists() else DEV)
    if not path.exists():
        sys.exit(f"No model file. Put the export at {REAL}, or build a dev model: npm run model:dev")
    M = joblib.load(path)
    dev = bool(M.get("dev")) or path.name.endswith(".dev.joblib")
    print(f"[model] loaded {path.relative_to(ROOT) if path.is_relative_to(ROOT) else path}{'  (DEV MODEL: made-up data, numbers are NOT real)' if dev else ''}")
    want = M.get("versions", {})
    have = {"sklearn": sklearn.__version__, "pandas": pd.__version__, "numpy": np.__version__}
    for k, v in have.items():
        if want.get(k) and want[k] != v:
            print(f"[model] WARNING {k} {v} here but the model was saved with {want[k]}: pin it in model_service/requirements.txt")
    tiers = M.get("tiers", {})
    print(f"[model] tiers: elevated from {tiers.get('low_below')}, high from {tiers.get('high_from')}")
    risk_ts = (ROOT / "src" / "shared" / "risk.ts").read_text() if (ROOT / "src" / "shared" / "risk.ts").exists() else ""
    for key, ts in [("low_below", "elevatedFrom"), ("high_from", "highFrom")]:
        m = re.search(rf"{ts}:\s*([0-9.]+)", risk_ts)
        if m and tiers.get(key) is not None and abs(float(m.group(1)) - tiers[key]) > 1e-3:
            print(f"[model] WARNING src/shared/risk.ts {ts}={m.group(1)} but this model's {key}={tiers[key]:.4f}: update risk.ts")
    return Model(M), dev


MODEL, DEV_MODEL = load()


def tier(p):
    t = MODEL.M.get("tiers", {})
    if p >= t.get("high_from", 1): return "high"
    if p >= t.get("low_below", 1): return "elevated"
    return "low"


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/health":
            return self._send(200, {"ok": True, "dev": DEV_MODEL})
        if self.path == "/meta":
            M = MODEL.M
            return self._send(200, {"dev": DEV_MODEL, "tiers": M.get("tiers"), "metrics": M.get("metrics"), "versions": M.get("versions"),
                                    "window_hours": MODEL.window, "n_features": len(MODEL.cols), "vocab": MODEL.vocab()})
        self._send(404, {"error": "not found"})

    def do_POST(self):
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            if self.path == "/predict":
                rec = body["record"]
                p, p_h, p_l, drivers = explain(MODEL, rec, body.get("as_of_h"), int(body.get("top", 6)))
                return self._send(200, {"probability": p, "tier": tier(p), "components": {"boosting": p_h, "logistic": p_l},
                                        "topDrivers": drivers, "imputedFields": missing_fields(rec, body.get("as_of_h")), "dev": DEV_MODEL})
            if self.path == "/predict_batch":
                recs = body["records"]
                if not recs: return self._send(200, {"probabilities": []})
                p, _, _ = MODEL.predict_frame(MODEL.features(recs, body.get("as_of_h")))
                return self._send(200, {"probabilities": [float(x) for x in p]})
            self._send(404, {"error": "not found"})
        except (KeyError, TypeError, ValueError, json.JSONDecodeError) as e:
            self._send(400, {"error": f"bad request: {e!r}"})
        except Exception as e:  # keep serving; Node shows the error
            self._send(500, {"error": repr(e)})

    def log_message(self, fmt, *args):
        if os.environ.get("MODEL_LOG"): super().log_message(fmt, *args)


if __name__ == "__main__":
    port = int(os.environ.get("MODEL_PORT", 8765))
    print(f"[model] serving on http://127.0.0.1:{port}")
    # Threaded, with a deep backlog: the board scores every seeded patient at once on first load, and the plain
    # single-threaded server (backlog 5) refused the extra connections, leaving beds stuck on "Scoring...".
    # Prediction only reads the fitted model, so concurrent requests are safe.
    ThreadingHTTPServer.daemon_threads = True
    ThreadingHTTPServer.request_queue_size = 128
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()

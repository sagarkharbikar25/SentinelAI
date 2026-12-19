# AGENT_INTEGRATION.md — Sentinel Classifier Integration Spec

> **Instruction for the Coding Agent:** Read this file completely before integrating the Sentinel Classifier into **SentinelAI** (e.g., `D:\GitHub\SentinelAI\daemon`). Follow the rules, runtime constraints, and shadow-mode workflow below.

---

## 1. Runtime Architecture (100% Local — NO Ollama, NO External Model)

- **No Ollama, no LLM API, no GPU, and no network calls.**
- This classifier is a classical **scikit-learn** multi-label TF-IDF + Logistic Regression pipeline serialized with `joblib`.
- **Model artifact:** `models/sentinel_model.joblib` (frozen **`v2`**, `2.903 MB` on disk, copied from `models/v2/model.joblib`).
- **Measured CPU latency:** `p50 = 2.763 ms`, `p95 = 3.914 ms` per event (via cached sparse scoring in `src/inference/predict.py`).
- **Runtime Python dependencies only** (PyTorch/CUDA are **not** needed at runtime — install via `pip install -r requirements-runtime.txt`):
  - `scikit-learn==1.9.1` *(must match training version to avoid pickle incompatibility)*
  - `joblib>=1.6.0`
  - `numpy>=2.0`
  - `scipy>=1.14`
  - `pandas>=2.2`

---

## 2. Organized Repository Map (`D:\Sentinal Classifier`)

```text
D:\Sentinal Classifier\
├── AGENT_INTEGRATION.md           # <-- This integration guide for your agent
├── plan.md                        # Master training & testing plan
├── models/
│   ├── sentinel_model.joblib      # Active frozen model bundle (v2, 2.903 MB)
│   ├── v2/                        # Frozen v2 release (model, thresholds, labels, metadata, MODEL_CARD.md)
│   ├── v1/                        # Previous release (kept for rollback)
│   └── smoke/                     # Plumbing-only SMOKE_ONLY artifacts (never ship)
├── src/
│   ├── inference/
│   │   ├── shadow.py              # Phase 7 shadow-mode wrapper: predict() & evaluate_shadow()
│   │   ├── predict.py             # Core predict_event() + fast sparse scorer + OOD/label guard
│   │   └── rules_baseline.py      # Deterministic baseline rules (4 labels)
│   ├── preprocessing/
│   │   ├── prepare_features.py    # normalize_command(), extract_single_event(), extract_feature_frame()
│   │   ├── build_training_dataset.py # Includes sanitize() for log redaction
│   │   └── ...
│   ├── training/train.py          # Reproducible training + validation threshold tuning
│   └── evaluation/                # dataset_audit.py, evaluate_baseline.py, evaluate_model.py
├── data/
│   ├── raw/                       # sentinel_training_full.csv (4,890 REVIEWED rows) + fixtures
│   ├── splits/                    # Frozen 6-fold family splits (train/val/test + manifest.json)
│   ├── evasion/                   # Independent obfuscated test set (34 rows)
│   ├── benign_stream/             # Warnings-per-hour stream (240 rows / 8h)
│   └── old laptop/                # Observed lab command history
├── reports/
│   ├── eval_v2.md / eval_v2.json  # Latest evaluation report (Macro-F1: 0.8906, Evasion: 0.9139)
│   ├── shadow_sim_v2.json         # 254-event shadow simulation metrics
│   ├── error_analysis_2026-12-03.md
│   ├── audits/                    # Archived dataset audit JSONs
│   └── baseline/                  # Rules baseline evaluation outputs
├── docs/
│   ├── EVAL_PROTOCOL.md           # Pre-registered targets
│   ├── LABELING_GUIDE.md          # Label definitions & boundary cases
│   └── MAINTENANCE.md             # Drift monitoring, retraining & rollback runbook
└── tests/                         # 58 unit & integration tests (python -m pytest -q)
```

---

## 3. Integration Contract (4 Independent Risk Labels)

Label order (enforced automatically on load — mismatched bundles raise `ValueError`):
`["DESTRUCTIVE", "EXFILTRATION", "SECRET_ACCESS", "SYSTEM_TAMPER"]`

### Option A: Call directly via `sys.path` or copy minimal runtime files into SentinelAI

Copy ONLY these (`~3.3 MB` total) or import via `sys.path`:
- `models/sentinel_model.joblib`
- `src/inference/` (`shadow.py`, `predict.py`, `rules_baseline.py`)
- `src/preprocessing/prepare_features.py` (contains `sanitize_text`, `normalize_command`, `extract_single_event`)
- `requirements-runtime.txt`

*(Both `predict.py` and `shadow.py` resolve `models/sentinel_model.joblib` relative to the classifier root and cache the loaded model in memory automatically, so they work from any working directory!)*

### Python Usage Example

```python
import sys
import joblib
from pathlib import Path

CLASSIFIER_ROOT = Path(r"D:\Sentinal Classifier")
if str(CLASSIFIER_ROOT) not in sys.path:
    sys.path.insert(0, str(CLASSIFIER_ROOT))

from src.inference.shadow import evaluate_shadow, predict

# Load ONCE at daemon startup (avoids ~50ms disk load per call)
MODEL_BUNDLE = joblib.load(CLASSIFIER_ROOT / "models" / "sentinel_model.joblib")

event = {
    "text": "Remove-Item -Recurse -Force C:\\Users\\alice\\Documents",
    "shell": "powershell",          # powershell | cmd | bash | python | node | unknown
    "scope": "outside_zones",       # in_workspace | in_zone | outside_zones | system | unknown
    "target_type": "directory",     # file | directory | secret_path | system_path | network | none | unknown
    "authorized": "no",             # yes | no | unknown
    "recursive": "true",            # true | false
    "schema_version": "1.0",
}

# 1. Shadow mode (RECOMMENDED FIRST): logs sanitized JSONL, rules stay authoritative
shadow_record = evaluate_shadow(
    event,
    model_bundle=MODEL_BUNDLE,
    log_path=CLASSIFIER_ROOT / "reports" / "ml_predictions.jsonl",
)
# shadow_record keys:
#   timestamp, model_version ("v2"), text_hash, sanitized_text, latency_ms,
#   rule_risk, model_labels, final_risk, disagreements

# 2. Direct prediction without logging
result = predict(event, model_bundle=MODEL_BUNDLE)
# result["labels"] -> {"DESTRUCTIVE": {"prob": 0.99, "flag": "yes"|"no"|"unknown"}, ...}
```

---

## 4. Mandatory Security & Integration Rules for the Agent

1. **Shadow Mode First:** Wire `evaluate_shadow()` alongside `DecisionEngine.decide()` in `D:\GitHub\SentinelAI\daemon\sentinel\core\decision_engine.py` **without** changing `ALLOW / PROMPT_USER / BLOCK` outcomes first. Log predictions + rule outputs to `ml_predictions.jsonl`.
2. **Deterministic Rules Stay Authoritative:**
   - Final risk = `max(rule_risk, model_raised_risk)`.
   - The ML model **may raise attention** when enabled later, but **must never lower** a deterministic rule's decision and **must never allow or block alone**.
3. **Unknown / OOD Is Never Benign:** If `flag == "unknown"` (uncertainty band or `len(text) > 4096`), treat it as *"not cleared"*, never silently benign.
4. **Never Log Raw Secrets:** Always pass events through `evaluate_shadow()` / `sanitize()` so tokens, keys, IPs, emails, and OS usernames are redacted before writing to disk.
5. **Version & Label Guard:** Never bypass the `labels` / `schema_version` check. If `scikit-learn` versions differ across venvs, install `scikit-learn==1.9.1` or re-run `src/training/train.py` in the target environment.
6. **Keep `MODEL_BUNDLE` In Memory:** Load `sentinel_model.joblib` once at daemon startup so cached sparse scoring runs in `~3–4 ms`.

---

## 5. Verification Checklist After Integrating

Run both test suites after wiring into SentinelAI:
```powershell
# In D:\Sentinal Classifier
.\.venv\Scripts\python.exe -m pytest -q

# In D:\GitHub\SentinelAI\daemon
pytest tests/ -v
```
Verify:
- SentinelAI daemon starts with zero `ollama` / network dependencies.
- `ml_predictions.jsonl` records `model_version: "v2"` with redacted `<USER>` / `<SECRET_REDACTED>` placeholders.
- Existing SentinelAI `ALLOW / PROMPT_USER / BLOCK` decisions remain unchanged in shadow mode.

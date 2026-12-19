"""Phase 7 SentinelAI shadow-mode integration wrapper and sanitized prediction logger."""

from __future__ import annotations

import hashlib
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.inference.predict import _AUTO_BUNDLE, predict_event
from src.inference.rules_baseline import LABELS
from src.preprocessing.prepare_features import sanitize_text as sanitize

SCHEMA_VERSION = "1.0"
DEFAULT_SHADOW_LOG = ROOT / "reports" / "ml_predictions.jsonl"


def _to_flag(status: str) -> str:
    if status == "HIGH_RISK":
        return "yes"
    if status == "BENIGN":
        return "no"
    return "unknown"


def predict(
    event: dict[str, Any],
    model_bundle: Any = _AUTO_BUNDLE,
    expected_schema_version: str = SCHEMA_VERSION,
) -> dict[str, Any]:
    """Stable SentinelAI inference contract returning per-label prob/flag, version, latency."""
    if not isinstance(event, dict):
        raise TypeError("event must be a dict")
    text = str(event.get("text", ""))
    schema_ver = event.get("schema_version")
    if schema_ver is not None and str(schema_ver) != expected_schema_version:
        raise ValueError(
            f"Schema version mismatch: expected {expected_schema_version}, got {schema_ver}"
        )

    t0 = time.perf_counter()
    raw = predict_event(text, context=event, model_bundle=model_bundle)
    latency_ms = round((time.perf_counter() - t0) * 1000.0, 3)

    version = "rules_only"
    if isinstance(model_bundle, dict):
        version = str((model_bundle.get("metadata") or {}).get("model_version", "unknown"))
    elif model_bundle is not None:
        version = "v2"

    labels_out = {
        label: {
            "prob": raw["decisions"][label]["probability"],
            "flag": _to_flag(raw["decisions"][label]["status"]),
        }
        for label in LABELS
    }
    return {
        "labels": labels_out,
        "model_version": version,
        "latency_ms": latency_ms,
        "raw_decisions": raw["decisions"],
    }


def evaluate_shadow(
    event: dict[str, Any],
    model_bundle: Any = _AUTO_BUNDLE,
    log_path: Optional[Path] = DEFAULT_SHADOW_LOG,
) -> dict[str, Any]:
    """Run model in shadow mode: rules stay authoritative and sanitized logs record disagreements."""
    res = predict(event, model_bundle=model_bundle)
    sanitized_text = sanitize(str(event.get("text", "")))
    text_hash = hashlib.sha256(sanitized_text.encode("utf-8", errors="replace")).hexdigest()[:16]

    thresholds = (model_bundle.get("thresholds") if isinstance(model_bundle, dict) else None) or {}
    bands = (model_bundle.get("uncertainty_bands") if isinstance(model_bundle, dict) else None) or {}

    rule_risk: dict[str, int] = {}
    model_risk: dict[str, str] = {}
    final_risk: dict[str, str] = {}
    disagreements: list[str] = []

    for label in LABELS:
        dec = res["raw_decisions"][label]
        r_flag = 1 if dec["source"] == "RULE" else 0
        rule_risk[label] = r_flag
        prob = dec["probability"]
        if prob is not None and r_flag == 1:
            low, high = bands.get(label, (0.35, 0.65))
            t = float(thresholds.get(label, high))
            m_flag = "yes" if prob >= max(t, high) else ("no" if prob <= low else "unknown")
        else:
            m_flag = res["labels"][label]["flag"]
        model_risk[label] = m_flag
        # Rules stay authoritative: max(rule_risk, model_raised_risk); model never lowers a rule.
        final_risk[label] = "yes" if r_flag == 1 else m_flag
        if (r_flag == 1 and m_flag != "yes") or (r_flag == 0 and m_flag == "yes"):
            disagreements.append(label)

    record = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "model_version": res["model_version"],
        "text_hash": text_hash,
        "sanitized_text": sanitized_text,
        "latency_ms": res["latency_ms"],
        "rule_risk": rule_risk,
        "model_labels": res["labels"],
        "final_risk": final_risk,
        "disagreements": disagreements,
    }
    if log_path is not None:
        log_path = Path(log_path)
        log_path.parent.mkdir(parents=True, exist_ok=True)
        with log_path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(record) + "\n")

    return record

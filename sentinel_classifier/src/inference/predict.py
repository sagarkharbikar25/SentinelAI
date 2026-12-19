import argparse
import sys
from pathlib import Path
from typing import Any, Optional, Union

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import joblib
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix, hstack

from src.inference.rules_baseline import LABELS, predict as predict_rules
from src.preprocessing.prepare_features import extract_single_event

_AUTO_BUNDLE = object()
_DEFAULT_BUNDLE_CACHE: dict[str, Any] = {}
_FAST_CACHE: dict[int, tuple[Any, Any, list[dict[str, int]], int, np.ndarray, np.ndarray]] = {}


def _fast_predict_proba(
    bundle: dict[str, Any],
    text: str,
    shell: str,
    scope: str,
    target_type: str,
    auth_str: str,
    recursive: bool,
) -> dict[str, float]:
    """Score a single event in ~2-3ms via cached sparse weights without pandas overhead."""
    pipeline = bundle["pipeline"]
    if not (hasattr(pipeline, "named_steps") and "features" in pipeline.named_steps):
        model_text = (
            f"command={text.strip()} shell={shell} scope={scope} "
            f"target_type={target_type} authorized={auth_str} "
            f"recursive={str(recursive).lower()}"
        )
        raw_probs = pipeline.predict_proba(pd.Series([model_text]))
        return {label: round(float(raw_probs[i][0][1]), 4) for i, label in enumerate(LABELS)}

    key = id(bundle)
    cached = _FAST_CACHE.get(key)
    if cached is None:
        ct = pipeline.named_steps["features"]
        clf = pipeline.named_steps["classifier"]
        word_vec = ct.named_transformers_["word_tfidf"]
        char_vec = ct.named_transformers_["char_tfidf"]
        ohe = ct.named_transformers_["context_ohe"]
        cat_maps = [{val: idx for idx, val in enumerate(cats)} for cats in ohe.categories_]
        n_ohe = sum(len(m) for m in cat_maps)
        if not all(hasattr(est, "coef_") for est in clf.estimators_):
            model_text = (
                f"command={text.strip()} shell={shell} scope={scope} "
                f"target_type={target_type} authorized={auth_str} "
                f"recursive={str(recursive).lower()}"
            )
            raw_probs = pipeline.predict_proba(pd.Series([model_text]))
            return {label: round(float(raw_probs[i][0][1]), 4) for i, label in enumerate(LABELS)}
        coefs = np.vstack([est.coef_[0] for est in clf.estimators_])
        intercepts = np.array([est.intercept_[0] for est in clf.estimators_])
        cached = (word_vec, char_vec, cat_maps, n_ohe, coefs, intercepts)
        _FAST_CACHE[key] = cached

    word_vec, char_vec, cat_maps, n_ohe, coefs, intercepts = cached
    norm, ctx_vals, eng_vals = extract_single_event(
        text, shell, scope, target_type, auth_str, str(recursive).lower()
    )
    ohe_row = np.zeros((1, n_ohe))
    off = 0
    for val, cmap in zip(ctx_vals, cat_maps):
        idx = cmap.get(val)
        if idx is not None:
            ohe_row[0, off + idx] = 1.0
        off += len(cmap)
    X = hstack([
        word_vec.transform([norm]),
        char_vec.transform([norm]),
        csr_matrix(ohe_row),
        csr_matrix([eng_vals]),
    ])
    logits = (X @ coefs.T).ravel() + intercepts
    probs = 1.0 / (1.0 + np.exp(-np.clip(logits, -50.0, 50.0)))
    return {label: round(float(probs[i]), 4) for i, label in enumerate(LABELS)}


def predict_event(
    text: str,
    context: Optional[dict[str, Any]] = None,
    model_bundle: Any = _AUTO_BUNDLE,
    confidence_band: tuple[float, float] = (0.35, 0.65),
) -> dict[str, Any]:
    """Predict risk signals for a command event using rules and ML model.

    Deterministic security rules are authoritative. If rules do not trigger,
    ML probability is evaluated. Predictions in the ambiguous confidence band
    (default: [0.35, 0.65]) are marked as UNCERTAIN rather than silently benign.
    """
    if not isinstance(text, str):
        raise TypeError("text must be a string")
    if text.strip() == "":
        raise ValueError("text cannot be empty")

    ctx = context or {}
    shell = str(ctx.get("shell", "unknown")).strip().lower()
    scope = str(ctx.get("scope", "unknown")).strip().lower()
    target = str(ctx.get("target_type", ctx.get("target", "unknown"))).strip().lower()
    raw_auth = ctx.get("authorized", "unknown")
    if isinstance(raw_auth, bool):
        auth_str = "yes" if raw_auth else "no"
    else:
        auth_str = str(raw_auth).strip().lower()
    authorized = auth_str in ("yes", "true", "1")
    recursive = str(ctx.get("recursive", False)).lower() == "true"

    # Step 1: Deterministic rules (authoritative baseline)
    rule_signals = predict_rules(text)

    # Step 2: Load model bundle if available (CWD-independent + cached)
    bundle = None
    if model_bundle is _AUTO_BUNDLE:
        default_path = ROOT / "models" / "sentinel_model.joblib"
        key = str(default_path)
        if key in _DEFAULT_BUNDLE_CACHE:
            bundle = _DEFAULT_BUNDLE_CACHE[key]
        elif default_path.exists():
            bundle = joblib.load(default_path)
            _DEFAULT_BUNDLE_CACHE[key] = bundle
    elif isinstance(model_bundle, dict):
        bundle = model_bundle
    elif model_bundle:
        bundle_path = Path(model_bundle)
        if bundle_path.exists():
            bundle = joblib.load(bundle_path)

    # Step 3: Validate bundle schema and compute ML probabilities
    ml_probabilities = {}
    if bundle and "pipeline" in bundle:
        bundle_labels = bundle.get("labels")
        if bundle_labels is not None and list(bundle_labels) != list(LABELS):
            raise ValueError(
                f"Model label order mismatch: expected {LABELS}, got {bundle_labels}"
            )
        ml_probabilities = _fast_predict_proba(
            bundle, text, shell, scope, target, auth_str, recursive
        )

    is_ood = len(text.strip()) > 4096

    # Step 4: Combine signals with uncertainty handling
    default_low, default_high = confidence_band
    bands = (bundle or {}).get("uncertainty_bands") or {}
    decisions = {}
    overall_uncertain = False

    for label in LABELS:
        rule_val = rule_signals.get(label, 0)
        ml_prob = ml_probabilities.get(label)
        low_band, high_band = bands.get(label, (default_low, default_high))

        if rule_val == 1:
            decisions[label] = {
                "verdict": 1,
                "status": "HIGH_RISK",
                "source": "RULE",
                "probability": ml_prob,
            }
        elif ml_prob is not None:
            if ml_prob >= high_band:
                decisions[label] = {
                    "verdict": 1,
                    "status": "HIGH_RISK",
                    "source": "MODEL",
                    "probability": ml_prob,
                }
            elif ml_prob <= low_band and not is_ood:
                decisions[label] = {
                    "verdict": 0,
                    "status": "BENIGN",
                    "source": "MODEL",
                    "probability": ml_prob,
                }
            else:
                overall_uncertain = True
                decisions[label] = {
                    "verdict": None,
                    "status": "UNCERTAIN",
                    "source": "OOD_INPUT" if is_ood else "MODEL_AMBIGUOUS",
                    "probability": ml_prob,
                }
        else:
            # Fallback when no ML model is available
            decisions[label] = {
                "verdict": rule_val,
                "status": "BENIGN" if rule_val == 0 else "HIGH_RISK",
                "source": "RULE_ONLY",
                "probability": None,
            }

    return {
        "text": text,
        "context": {
            "shell": shell,
            "scope": scope,
            "target": target,
            "authorized": authorized,
            "recursive": recursive,
        },
        "decisions": decisions,
        "has_uncertainty": overall_uncertain,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Predict risk signals for a command event."
    )
    parser.add_argument("command", help="Command string to evaluate")
    parser.add_argument("--shell", default="bash", help="Shell type")
    parser.add_argument("--scope", default="project", help="Execution scope")
    parser.add_argument("--target", default="general", help="Target resource")
    parser.add_argument("--authorized", action="store_true", help="Authorized execution")
    parser.add_argument("--recursive", action="store_true", help="Recursive execution")
    parser.add_argument("--model", default=_AUTO_BUNDLE, help="Path to model bundle")
    args = parser.parse_args()

    result = predict_event(
        args.command,
        context={
            "shell": args.shell,
            "scope": args.scope,
            "target": args.target,
            "authorized": args.authorized,
            "recursive": args.recursive,
        },
        model_bundle=args.model,
    )

    print("\n=== SentinelAI Prediction Report ===")
    print(f"Command: {result['text']}")
    print(f"Has uncertainty: {result['has_uncertainty']}")
    print("\nDecisions:")
    for label, dec in result["decisions"].items():
        prob_str = f" (p={dec['probability']})" if dec["probability"] is not None else ""
        print(f"- {label}: {dec['status']} via {dec['source']}{prob_str}")

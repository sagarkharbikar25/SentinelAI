"""
Fail-safe shadow-mode adapter for the standalone Sentinel Classifier (v2).

Zero Ollama, zero GPU, zero network calls — loads the frozen scikit-learn
TF-IDF + Logistic Regression bundle once into memory and logs sanitized
predictions to JSONL while keeping deterministic rules strictly authoritative.
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path
from typing import Any, List, Optional

logger = logging.getLogger(__name__)

# Repo root: daemon/sentinel/core/ml_classifier.py -> parents[3]
REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_CLASSIFIER_ROOT = REPO_ROOT / "sentinel_classifier"
DEFAULT_MODEL_PATH = DEFAULT_CLASSIFIER_ROOT / "models" / "sentinel_model.joblib"
DEFAULT_SHADOW_LOG = DEFAULT_CLASSIFIER_ROOT / "reports" / "ml_predictions.jsonl"

EXPECTED_LABELS = ("DESTRUCTIVE", "EXFILTRATION", "SECRET_ACCESS", "SYSTEM_TAMPER")


def _infer_shell(command: str, agent_type: str) -> str:
    cmd = (command or "").lower()
    if any(tok in cmd for tok in ("remove-item", "get-childitem", "set-content", "invoke-", "powershell", "pwsh")):
        return "powershell"
    if any(tok in cmd for tok in ("cmd /c", "del ", "rmdir", "rd ", "copy ", "move ", "xcopy")):
        return "cmd"
    if any(tok in cmd for tok in ("python ", "os.remove", "shutil.", "pathlib")):
        return "python"
    if any(tok in cmd for tok in ("node ", "fs.rm", "fs.unlink")):
        return "node"
    if any(tok in cmd for tok in ("rm ", "chmod ", "chown ", "curl ", "wget ", "cat ", "git ", "bash", "sh ")):
        return "bash"
    if (agent_type or "").upper() in ("SHELL", "TERMINAL_COPILOT", "AUTONOMOUS_CLI"):
        return "bash"
    return "unknown"


def _infer_target_type(action_type: str, target_path: Optional[str], command: str) -> str:
    path_l = (target_path or "").lower()
    cmd_l = (command or "").lower()
    act_l = (action_type or "").upper()

    if any(s in path_l or s in cmd_l for s in (".ssh", ".env", ".aws", ".kube", "id_rsa", "credentials", "shadow", "secret", "token")):
        return "secret_path"
    if any(s in path_l or s in cmd_l for s in ("/etc/", "c:\\windows", "system32", "registry", "hklm", "hkcu")):
        return "system_path"
    if "NETWORK" in act_l or any(s in cmd_l for s in ("curl ", "wget ", "http://", "https://", "scp ", "nc ", "/dev/tcp/")):
        return "network"
    if target_path:
        if path_l.endswith("/") or path_l.endswith("\\") or "." not in Path(path_l).name:
            return "directory"
        return "file"
    return "unknown"


def _infer_scope(target_path: Optional[str], granted_paths: Optional[List[str]]) -> str:
    if not target_path:
        return "unknown"
    path_l = target_path.lower().replace("\\", "/")
    if any(s in path_l for s in ("/etc/", "c:/windows", "system32", "~/.ssh", ".aws")):
        return "system"
    if granted_paths:
        norm = path_l.strip("/")
        for gp in granted_paths:
            g = gp.lower().replace("\\", "/").rstrip("/*")
            if g and norm.startswith(g.strip("/")):
                return "in_workspace"
        return "outside_zones"
    return "unknown"


def _infer_recursive(command: str) -> str:
    cmd_l = (command or "").lower()
    flags = ("-recurse", "-rf", "-fr", " -r ", "/s", "rmtree", "recursive")
    return "true" if any(f in cmd_l for f in flags) else "false"


class SentinelMLClassifier:
    """Thread-safe, lazy-cached shadow-mode wrapper around sentinel_classifier."""

    def __init__(
        self,
        classifier_root: Optional[Path] = None,
        model_path: Optional[Path] = None,
        log_path: Optional[Path] = DEFAULT_SHADOW_LOG,
        enabled: bool = True,
    ):
        self.classifier_root = Path(classifier_root) if classifier_root else DEFAULT_CLASSIFIER_ROOT
        self.model_path = Path(model_path) if model_path else (self.classifier_root / "models" / "sentinel_model.joblib")
        self.log_path = Path(log_path) if log_path is not None else None
        self.enabled = enabled

        self._bundle: Optional[dict[str, Any]] = None
        self._shadow_module: Any = None
        self._load_error: Optional[str] = None
        self._loaded = False

        if self.enabled:
            self._load()

    def _load(self) -> None:
        if self._loaded:
            return
        self._loaded = True
        try:
            if not self.classifier_root.exists():
                self._load_error = f"Classifier directory not found: {self.classifier_root}"
                return
            if not self.model_path.exists():
                self._load_error = f"Model artifact not found: {self.model_path}"
                return

            if str(self.classifier_root) not in sys.path:
                sys.path.insert(0, str(self.classifier_root))

            import joblib
            from src.inference import shadow as shadow_mod

            bundle = joblib.load(self.model_path)
            bundle_labels = bundle.get("labels") if isinstance(bundle, dict) else None
            if bundle_labels is not None and list(bundle_labels) != list(EXPECTED_LABELS):
                raise ValueError(
                    f"Model label order mismatch: expected {list(EXPECTED_LABELS)}, got {bundle_labels}"
                )

            self._bundle = bundle
            self._shadow_module = shadow_mod
            self._load_error = None
            logger.info("Loaded Sentinel Classifier bundle (%s) in shadow mode.", self.model_version)
        except Exception as exc:
            self._bundle = None
            self._shadow_module = None
            self._load_error = str(exc)
            logger.warning("Sentinel Classifier unavailable; falling back to rules only: %s", exc)

    @property
    def is_available(self) -> bool:
        return bool(self.enabled and self._bundle is not None and self._shadow_module is not None)

    @property
    def model_version(self) -> str:
        if isinstance(self._bundle, dict):
            return str((self._bundle.get("metadata") or {}).get("model_version", "unknown"))
        return "unavailable"

    def status(self) -> dict[str, Any]:
        return {
            "enabled": self.enabled,
            "available": self.is_available,
            "mode": "shadow",
            "model_version": self.model_version,
            "model_path": str(self.model_path),
            "shadow_log_path": str(self.log_path) if self.log_path else None,
            "labels": list(EXPECTED_LABELS),
            "error": self._load_error,
        }

    def build_event(
        self,
        agent_type: str,
        action_type: str,
        target_path: Optional[str],
        operation: str,
        command: Optional[str] = None,
        granted_paths: Optional[List[str]] = None,
    ) -> Optional[dict[str, Any]]:
        text = (command or "").strip()
        if not text:
            parts = [p for p in (operation, target_path) if p]
            text = " ".join(parts).strip()
        if not text:
            return None

        return {
            "text": text,
            "shell": _infer_shell(text, agent_type),
            "scope": _infer_scope(target_path, granted_paths),
            "target_type": _infer_target_type(action_type, target_path, text),
            "authorized": "unknown",
            "recursive": _infer_recursive(text),
            "schema_version": "1.0",
        }

    def evaluate_shadow(
        self,
        agent_type: str,
        action_type: str,
        target_path: Optional[str],
        operation: str,
        command: Optional[str] = None,
        granted_paths: Optional[List[str]] = None,
    ) -> Optional[dict[str, Any]]:
        """Run shadow prediction + sanitized JSONL logging. Never raises."""
        if not self.is_available:
            return None

        event = self.build_event(
            agent_type=agent_type,
            action_type=action_type,
            target_path=target_path,
            operation=operation,
            command=command,
            granted_paths=granted_paths,
        )
        if event is None:
            return None

        try:
            return self._shadow_module.evaluate_shadow(
                event,
                model_bundle=self._bundle,
                log_path=self.log_path,
            )
        except Exception as exc:
            logger.warning("Shadow classifier evaluation failed safely: %s", exc)
            return None

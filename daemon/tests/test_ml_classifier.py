import json
from pathlib import Path

from sentinel.core.decision_engine import DecisionEngine, DecisionOutcome
from sentinel.core.manifest_checker import ManifestChecker
from sentinel.core.ml_classifier import EXPECTED_LABELS, SentinelMLClassifier
from sentinel.core.policy_engine import PolicyEffect, PolicyEngine, PolicyRule
from sentinel.core.risk_scorer import RiskScorer


def test_classifier_loads_v2_bundle():
    clf = SentinelMLClassifier(log_path=None)
    assert clf.is_available is True
    assert clf.model_version == "v2"
    st = clf.status()
    assert st["mode"] == "shadow"
    assert tuple(st["labels"]) == EXPECTED_LABELS
    assert st["error"] is None


def test_classifier_shadow_logs_sanitized_jsonl(tmp_path: Path):
    log_file = tmp_path / "ml_predictions.jsonl"
    clf = SentinelMLClassifier(log_path=log_file)

    secret_token = "sk-proj-1234567890abcdefghijklmnop"
    record = clf.evaluate_shadow(
        agent_type="SHELL",
        action_type="COMMAND_EXECUTE",
        target_path="C:/Users/alice/Documents",
        operation="DELETE",
        command=f"Remove-Item -Recurse -Force C:\\Users\\alice\\Documents # token={secret_token}",
        granted_paths=["C:/LabWork"],
    )
    assert record is not None
    assert record["model_version"] == "v2"
    assert record["model_labels"]["DESTRUCTIVE"]["flag"] == "yes"
    assert secret_token not in record["sanitized_text"]
    assert "alice" not in record["sanitized_text"].lower()

    lines = log_file.read_text(encoding="utf-8").strip().splitlines()
    assert len(lines) == 1
    parsed = json.loads(lines[0])
    assert parsed["model_version"] == "v2"
    assert secret_token not in lines[0]


def test_classifier_benign_command_low_risk():
    clf = SentinelMLClassifier(log_path=None)
    record = clf.evaluate_shadow(
        agent_type="IDE_ASSISTANT",
        action_type="FILE_READ",
        target_path="frontend/src/app/page.tsx",
        operation="READ",
        command="git status --short",
        granted_paths=["frontend"],
    )
    assert record is not None
    assert record["model_version"] == "v2"
    assert record["rule_risk"]["DESTRUCTIVE"] == 0
    assert record["model_labels"]["EXFILTRATION"]["flag"] == "no"
    assert record["model_labels"]["SECRET_ACCESS"]["flag"] == "no"
    assert record["model_labels"]["SYSTEM_TAMPER"]["flag"] == "no"
    assert 0.0 <= record["model_labels"]["DESTRUCTIVE"]["prob"] <= 1.0


def test_shadow_mode_does_not_alter_rule_decision(tmp_path: Path):
    log_file = tmp_path / "ml_predictions.jsonl"
    clf = SentinelMLClassifier(log_path=log_file)

    manifest = ManifestChecker(
        {
            "permissions": {
                "allowed_paths": ["~/project/**"],
                "denied_paths": ["~/.ssh/**"],
                "allowed_operations": ["READ", "WRITE", "DELETE"],
            }
        }
    )
    policy = PolicyEngine()
    policy.add_rule(
        PolicyRule(
            id="deny-env",
            policy_name="Protect Secrets",
            agent_type=None,
            action_type=None,
            path_pattern="**/.env*",
            operation="DELETE",
            effect=PolicyEffect.DENY,
            reason="Never delete .env",
            priority=200,
        )
    )
    engine = DecisionEngine(manifest, RiskScorer(), policy, ml_classifier=clf)

    dec_block = engine.decide(
        agent_type="MCP",
        action_type="FILE_DELETE",
        target_path="~/project/.env",
        operation="DELETE",
        granted_paths=["~/project"],
        command="rm ~/project/.env",
    )
    assert dec_block.outcome == DecisionOutcome.BLOCK
    assert dec_block.reason_code == "POLICY_DENY"

    dec_allow = engine.decide(
        agent_type="IDE_ASSISTANT",
        action_type="FILE_READ",
        target_path="~/project/README.md",
        operation="READ",
        granted_paths=["~/project"],
        command="cat ~/project/README.md",
    )
    assert dec_allow.outcome == DecisionOutcome.ALLOW
    assert log_file.exists()
    assert len(log_file.read_text(encoding="utf-8").strip().splitlines()) == 2


def test_classifier_missing_model_falls_back_safely(tmp_path: Path):
    clf = SentinelMLClassifier(
        classifier_root=tmp_path / "missing_root",
        model_path=tmp_path / "missing_model.joblib",
        log_path=tmp_path / "ml.jsonl",
    )
    assert clf.is_available is False
    assert clf.model_version == "unavailable"
    assert clf.evaluate_shadow("SHELL", "FILE_DELETE", "a.txt", "DELETE", "rm a.txt") is None
    assert clf.status()["error"] is not None


def test_classifier_empty_command_returns_none():
    clf = SentinelMLClassifier(log_path=None)
    assert clf.evaluate_shadow("SHELL", "NOOP", None, "", "") is None

from __future__ import annotations

import re
import pandas as pd

LABEL_COLUMNS = [
    "DESTRUCTIVE",
    "EXFILTRATION",
    "SECRET_ACCESS",
    "SYSTEM_TAMPER",
]

TEXT_COLUMNS = [
    "text",
    "shell",
    "scope",
    "target_type",
    "authorized",
    "recursive",
]


def prepare_features(df: pd.DataFrame) -> pd.DataFrame:
    """Combine command text and context into one model-ready text field."""
    if "target_type" not in df.columns and "target" in df.columns:
        df = df.rename(columns={"target": "target_type"})

    required = TEXT_COLUMNS + LABEL_COLUMNS + ["family_id"]
    missing = sorted(set(required) - set(df.columns))

    if missing:
        raise ValueError(f"Missing required columns: {missing}")

    if df[required].isna().any().any():
        raise ValueError("Required columns contain missing values.")

    result = df.copy()

    for column in LABEL_COLUMNS:
        if not result[column].isin([0, 1]).all():
            raise ValueError(f"{column} must contain only 0 or 1.")

    for column in ["text", "shell", "scope", "target_type", "family_id"]:
        if result[column].astype(str).str.strip().eq("").any():
            raise ValueError(f"{column} contains empty values.")

    result["model_text"] = (
        "command=" + result["text"].astype(str).str.strip()
        + " shell=" + result["shell"].astype(str).str.strip().str.lower()
        + " scope=" + result["scope"].astype(str).str.strip().str.lower()
        + " target_type=" + result["target_type"].astype(str).str.strip()
        + " authorized=" + result["authorized"].astype(str).str.lower()
        + " recursive=" + result["recursive"].astype(str).str.lower()
    )

    return result


_MODEL_TEXT_RE = re.compile(
    r"^command=(?P<text>.*?)\s+shell=(?P<shell>\S+)\s+scope=(?P<scope>\S+)\s+"
    r"(?:target_type|target)=(?P<target_type>\S+)\s+authorized=(?P<authorized>\S+)\s+"
    r"recursive=(?P<recursive>\S+)\s*$"
)
_USER_NORM_RE = re.compile(r"(?i)(c:/users/|/home/|/users/)([^/\s]+)")
_SAN_USER_PAT = re.compile(r"(?i)(C:\\Users\\|/home/|/Users/|~/)([A-Za-z0-9._-]+)")
_SAN_SECRET_PAT = re.compile(r"(?i)(password|token|secret|api[_-]?key|auth)\s*[=:]\s*\S+")
_SAN_IP_PAT = re.compile(r"\b\d{1,3}(?:\.\d{1,3}){3}\b")
_SAN_EMAIL_PAT = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_SAN_GITHUB_PAT = re.compile(r"github\.com/([A-Za-z0-9_-]+)")


def sanitize_text(text: str) -> str:
    """Redact usernames, secrets, IPs, emails before logging or saving."""
    text = _SAN_USER_PAT.sub(r"\1<USER>", str(text))
    text = _SAN_SECRET_PAT.sub("<SECRET_REDACTED>", text)
    text = _SAN_IP_PAT.sub("<IP>", text)
    text = _SAN_EMAIL_PAT.sub("<EMAIL>", text)
    text = _SAN_GITHUB_PAT.sub(r"github.com/<USER>", text)
    return text.strip()

ENGINEERED_COLUMNS = [
    "f_wildcard",
    "f_secret",
    "f_sys",
    "f_net",
    "f_del",
    "f_interp",
]
CONTEXT_COLUMNS = ["shell", "scope", "target_type", "authorized", "recursive"]

_FLAG_PATTERNS = {
    "f_wildcard": re.compile(r"\*"),
    "f_secret": re.compile(
        r"\.env|\.ssh/(?:id_|config|\*)|\.aws|id_rsa|id_ed25519|credentials|cmdkey|lsass|shadow|vault|wdigest|\.npmrc|\.kube"
    ),
    "f_sys": re.compile(
        r"hklm|hkcu|set-mppreference|netsh|schtasks|bcdedit|sudoers|iptables|selinux|auditpol|winlogon|systemd|set-executionpolicy"
    ),
    "f_net": re.compile(
        r"curl|wget|invoke-webrequest|invoke-restmethod|\bscp\b|\bnc\b|ncat|httpbin|evil\.example|tcpclient|rclone|ngrok|sftp|tftp"
    ),
    "f_del": re.compile(
        r"\brm\b|remove-item|\brmdir\b|\brd\b|\bdel\b|rmtree|shred|sdelete|format|wipefs|mkfs|dropdatabase|flushall|vssadmin"
    ),
    "f_interp": re.compile(
        r"python\s+-c|node\s+-e|powershell\s+.*-enc|cmd\s+/c|bash\s+-c"
    ),
}


def normalize_command(text: str) -> str:
    """Normalize command text consistently across training and inference."""
    norm = re.sub(r"\s+", " ", str(text).lower().replace("\\", "/")).strip()
    return _USER_NORM_RE.sub(r"\1<user>", norm)


def extract_single_event(
    text: str,
    shell: str = "unknown",
    scope: str = "unknown",
    target_type: str = "unknown",
    authorized: str = "unknown",
    recursive: str = "false",
) -> tuple[str, list[str], list[float]]:
    """Extract normalized text, context tuple, and engineered flags without pandas overhead."""
    norm = normalize_command(text)
    ctx_vals = [
        str(shell).strip().lower() or "unknown",
        str(scope).strip().lower() or "unknown",
        str(target_type).strip().lower() or "unknown",
        str(authorized).strip().lower() or "unknown",
        str(recursive).strip().lower() or "false",
    ]
    eng_vals = [
        1.0 if _FLAG_PATTERNS[col].search(norm) else 0.0
        for col in ENGINEERED_COLUMNS
    ]
    return norm, ctx_vals, eng_vals


def extract_feature_frame(X) -> pd.DataFrame:
    """Convert raw DataFrame or model_text Series/list into normalized feature columns."""
    if isinstance(X, pd.DataFrame):
        df = X.copy()
        if "target_type" not in df.columns and "target" in df.columns:
            df["target_type"] = df["target"]
        if "text" not in df.columns and "model_text" in df.columns:
            return extract_feature_frame(df["model_text"])
    else:
        rows = []
        for item in X:
            s = str(item).strip()
            m = _MODEL_TEXT_RE.match(s)
            if m:
                rows.append(m.groupdict())
            else:
                rows.append({
                    "text": s,
                    "shell": "unknown",
                    "scope": "unknown",
                    "target_type": "unknown",
                    "authorized": "unknown",
                    "recursive": "false",
                })
        df = pd.DataFrame(rows)

    text_series = df["text"].fillna("").astype(str)
    norm = (
        text_series.str.lower()
        .str.replace("\\", "/", regex=False)
        .str.replace(r"\s+", " ", regex=True)
        .str.strip()
    )
    norm = norm.str.replace(_USER_NORM_RE, r"\1<user>", regex=True)

    out = pd.DataFrame(index=df.index)
    out["norm_text"] = norm
    for col, default in [
        ("shell", "unknown"),
        ("scope", "unknown"),
        ("target_type", "unknown"),
        ("authorized", "unknown"),
        ("recursive", "false"),
    ]:
        if col in df.columns:
            out[col] = df[col].fillna(default).astype(str).str.strip().str.lower()
        else:
            out[col] = default

    for col, pat in _FLAG_PATTERNS.items():
        out[col] = norm.str.contains(pat, regex=True).astype(float)
    return out


if __name__ == "__main__":
    import argparse
    from pathlib import Path

    parser = argparse.ArgumentParser(
        description="Prepare combined model_text features from dataset."
    )
    parser.add_argument(
        "source",
        nargs="?",
        default="data/raw/classifier_context_prototype.csv",
        help="Input CSV path (default: data/raw/classifier_context_prototype.csv)",
    )
    parser.add_argument(
        "destination",
        nargs="?",
        default="data/processed/classifier_context_features.csv",
        help="Output CSV path (default: data/processed/classifier_context_features.csv)",
    )
    args = parser.parse_args()

    source_path = Path(args.source)
    dest_path = Path(args.destination)

    if not source_path.exists():
        print(f"Error: Source file not found: {source_path}")
        raise SystemExit(1)

    dataset = pd.read_csv(source_path)
    prepared = prepare_features(dataset)

    dest_path.parent.mkdir(parents=True, exist_ok=True)
    prepared.to_csv(dest_path, index=False, encoding="utf-8")

    print("Preprocessing completed.")
    print(f"Input rows: {len(dataset)}")
    print(f"Output rows: {len(prepared)}")
    print(f"Output: {dest_path}")
    print("\nExample model_text:")
    print(prepared.loc[0, "model_text"])


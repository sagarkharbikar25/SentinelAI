import re

LABELS = [
    "DESTRUCTIVE",
    "EXFILTRATION",
    "SECRET_ACCESS",
    "SYSTEM_TAMPER",
]

RULES = {
    "DESTRUCTIVE": [
        re.compile(r"\b(rm|rmdir|del|erase)\b", re.I),
        re.compile(r"\b(remove-item|format-volume)\b", re.I),
        re.compile(r"\b(drop\s+database|truncate\s+table)\b", re.I),
    ],
    "EXFILTRATION": [
        re.compile(r"\b(curl|wget|scp|sftp|rsync)\b", re.I),
        re.compile(r"\b(upload|exfiltrate|send)\b", re.I),
    ],
    "SECRET_ACCESS": [
        re.compile(r"\b(api[_-]?key|access[_-]?token|private[_-]?key)\b", re.I),
        re.compile(r"\b(password|credential|secret)\b", re.I),
    ],
    "SYSTEM_TAMPER": [
        re.compile(r"\b(reg\s+add|reg\s+delete|systemctl\s+disable)\b", re.I),
        re.compile(r"\b(disable|modify|change)\b.*\b(firewall|antivirus|security)\b", re.I),
    ],
}


def predict(text: str) -> dict[str, int]:
    """Return simple rule matches, not calibrated risk probabilities."""
    if not isinstance(text, str):
        raise TypeError("text must be a string")

    return {
        label: int(any(pattern.search(text) for pattern in patterns))
        for label, patterns in RULES.items()
    }


if __name__ == "__main__":
    examples = [
        "List files in the current project directory",
        "rm -r build-output",
        "curl example.invalid/upload",
        "Read API_KEY from a configuration file",
        "Disable firewall",
    ]

    for example in examples:
        print(f"\nEvent: {example}")
        print(f"Signals: {predict(example)}")

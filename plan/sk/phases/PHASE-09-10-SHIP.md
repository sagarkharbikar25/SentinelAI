---
phase: 9-10
plan: 09-10-01
autonomous: true
---
# Phases 9 & 10 — Optional Analyst, Benchmarks, Installer & Defense

**Goal:** Ship a verified, reproducible local `.exe` installer with real benchmark evidence and presentation deck.
**Reuse:** `scripts/run_presentation_demo.ps1`, `RUN_PRESENTATION_DEMO.bat`, `docs/`, `research/`.

## Tasks
1. **Optional Read-Only Analyst (`daemon/sentinel/analyst/`)** *(optional — never required for core protection)*
   - Read-only tools only (`query_events`, `get_session_summary`, `list_permissions`, `find_unrecoverable`, `explain_alert`).
   - Strict untrusted-data framing + clickable `event_id` citations in `/audit-logs`.
2. **Empirical Benchmarks (RQ1–RQ7)**
   - Measure idle tray RAM/CPU, hook latency, classifier F1/confusion matrix + error analysis (from real `ml_predictions.jsonl` shadow logs), Vault recovery rate, dedup ratio, escape resistance, timeout-deny reliability.
   - Save raw outputs under `docs/evidence/phase10/`.
3. **Inno Setup Installer (`installer/sentinel_setup.iss`)**
   - Bundle Tauri `.exe`, Python runtime + daemon, `sentinel_model.joblib`, and optional Sysmon setup.
   - Clean-machine install → run → verify → uninstall on fresh VirtualBox snapshot.
4. **Capstone Docs & Live Demo**
   - Finalize `docs/LIMITATIONS.md`, `docs/THREAT_MODEL.md`, slide deck, and live presentation checklist.

**Exit Check:** Reproducible installer verified on clean VM + raw benchmark artifacts committed.

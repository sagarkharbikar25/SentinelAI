---
phase: 2
plan: 02-01
autonomous: true
---
# Phase 2 — Hardened Core (Named Pipes & Tamper-Evident DB)

**Goal:** Eliminate open TCP `8765` in production, lock down SQLite audit rows with triggers, and anchor root hashes in Windows Event Log.
**Reuse:** `daemon/sentinel/db/database.py`, `models.py`, `core/hash_chain.py`, `tools/verify_log.py`, `api/routes.py`.

## Tasks
1. **SQLite WAL + Immutability Triggers**
   - Enable `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;` in `database.py`.
   - Add `BEFORE UPDATE` & `BEFORE DELETE` triggers on `audit_logs` raising `ABORT` (`Tamper-Evident Log Violation`).
   - Add `ml_predictions` table (`id`, `input_hash`, `model_version`, `labels_json`, `latency_ms`, `created_at`).
   - **Verify:** pytest tries `UPDATE` & `DELETE` on `audit_logs` and asserts `IntegrityError` / `OperationalError`.
2. **Authenticated Windows Named Pipes (`daemon/sentinel/core/ipc_named_pipe.py`)**
   - Create `\\.\pipe\SentinelAI_Ingest` (write-only, max 1 MB JSON) and `\\.\pipe\SentinelAI_Control` (read/write, reject remote clients).
   - Move FastAPI HTTP port `8765` behind `--enable-dev-http` (off by default in prod mode).
   - **Verify:** `netstat -ano | findstr 8765` returns empty in default prod launch; bad JSON & oversize payloads rejected.
3. **Windows Event Log Root Anchor (`daemon/sentinel/core/event_log_anchor.py`)**
   - Periodically write head `row_hash` + row count to Windows Application Event Log (fallback gracefully if non-admin source unregistered).
   - Wire into `daemon/sentinel/tools/verify_log.py`.
   - **Verify:** `python -m sentinel.tools.verify_log` exits `0` on clean DB and non-zero on altered row.

**Exit Check:** `pytest daemon/tests/ -v` passes + tamper negative test passes.

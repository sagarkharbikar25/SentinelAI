---
phase: 3
plan: 03-01
autonomous: true
---
# Phase 3 — 3-Layer Real-Time Encrypted Backup Vault

**Goal:** Track real file changes automatically and guarantee instant, verified recovery of agent-deleted/overwritten files.
**Reuse:** `daemon/sentinel/vault/storage.py`, `scopes.py`, `restore.py`, `watchdog` (already in `daemon/pyproject.toml`).

## Tasks
1. **AES-256-GCM + DPAPI Key Protection (`vault/storage.py`)**
   - Encrypt blobs at rest (96-bit random nonce + GCM tag) using Python `cryptography` (or add single dep `cryptography` if absent).
   - Wrap master key with Windows DPAPI (`CryptProtectData` via stdlib `ctypes` — zero extra package).
   - Flip `VaultEntry.encrypted = True` and verify SHA-256 on decrypt/restore.
   - **Verify:** raw `.blob` bytes on disk do not contain plaintext; restore matches original SHA-256.
2. **Layer 1 — Real-Time Zone Watcher (`vault/watcher.py`)**
   - Use already-installed `watchdog` Observer on configured `scopes` (`protection_level = BACKUP`), pruning ignores via `scopes.is_excluded()`.
   - Snapshot on create/modify/rename/pre-delete (cap 50 MB/file, 10 GB total quota with 80%/95% warning).
   - **Verify:** deleting a file with PowerShell `Remove-Item` and Python `os.remove` leaves a decryptable copy in Vault.
3. **Layer 2 — Pre-Action Snapshot in Intercept Path**
   - Before `/daemon/intercept` returns `ALLOW` on `WRITE`/`DELETE`/`OVERWRITE`, call `vault.backup_file(target_path)` if file exists.
   - **Verify:** pre-action copy recorded with matching `action_id`.
4. **Layer 3 — Deep Protect Config & Sysmon Event ID 23 Hook (`core/deep_protect.py`)**
   - Ship minimal Sysmon XML generator (`FileDelete` Event ID 23) + Event Log subscriber stub that pulls archived files when PID matches an agent tree.
   - **Verify:** unit test feeds mock Event ID 23 XML and verifies Vault ingestion + ledger entry.
5. **Safe Restore & Session Restore Points (`vault/restore.py`)**
   - Default to safe side-copy (`{name}.restored.{ts}`); overwrite requires explicit flag.
   - **Verify:** `pytest daemon/tests/test_vault.py -v` covers encrypt, watch, restore, quota, and missing-blob error.

**Exit Check:** Real file delete in watched zone recovers byte-identically (SHA-256 match).

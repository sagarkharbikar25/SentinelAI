# SentinelAI — SK Solo Master Plan (Unified Phased Roadmap)

* **Owner:** `sk` (Solo Full-Stack Lead)
* **Dedicated Branch:** `sk` (branched from `test`)
* **Target Machine:** ASUS TUF Gaming A16 (`FA607NUG`) · AMD Ryzen 7 7445HS · 16 GB RAM · NVIDIA RTX 4050 (6 GB VRAM) · 954 GB SSD · **Windows 11 Home Single Language (26H2, Build 26300.10251, x64)**
* **Reference Plans (retained intact in `plan/`):**
  * `plan/final plan.md` (Master Plan v5 — Reality-Gated)
  * `plan/PLAN-MEMBER1-BACKEND-MODEL.md` & `plan/PLAN-MEMBER1-SEM5-BACKEND-PHASES.md`
  * `plan/PLAN-MEMBER2-DATABASE-STORAGE.md` & `plan/PLAN-MEMBER2-SEM5-DATABASE-PHASES.md`
  * `plan/PLAN-MEMBER3-SANDBOX-ISOLATION.md` & `plan/PLAN-MEMBER3-SEM5-SANDBOX-PHASES.md`
  * `plan/PLAN-MEMBER4-UI-DESKTOP.md` & `plan/PLAN-MEMBER4-SEM5-UI-PHASES.md`
  * `plan/PLAN-MEMBER5-TESTING-RESEARCH-PPT.md`
* **Companion Security Spec:** [`plan/sk/SECURITY.md`](./SECURITY.md)

> **Why this file exists:** Instead of splitting work across 5 inactive member tracks, this document merges **all 5 member master plans** into **one sequential, solo-developer phased roadmap** built around **Windows 11 Home**, **Tauri v2 (Rust)**, a **standalone pure-Python classifier**, a **3-layer real-time Vault**, and a **real OS-level SentinelBox sandbox**. A phase is only marked `[x]` when its exit criteria are verified with real evidence (`docs/evidence/<phase>/`), never by assumption.

---

## 1. Architecture Decision Summary (Locked for `sk`)

| Layer | Technology | Responsibility | Why this is the best solo design |
| :--- | :--- | :--- | :--- |
| **Desktop `.exe` & System Tray** | **Rust (Tauri v2)** + existing **Next.js 14** UI | Native Windows `.exe` shell, **silent animated system tray** with on-demand flyout, always-on-top Ask Permission Dialog, daemon lifecycle supervisor, Named Pipe IPC client, and optional native `notify` file watcher | ~5–15 MB binary (vs 150+ MB Electron), minimal idle RAM when minimized to tray, native OS notifications/tray, direct access to Windows APIs |
| **Core Security Daemon** | **Python 3.11** (existing `daemon/sentinel/`) | Policy Engine, Risk Scorer, Burst Detector, Canary Manager, Decision Engine (fail-closed Ask + 30s `TIMEOUT_DENY`), Agent Adapters (Claude Code hooks, MCP proxy, shell shims), Sysmon Deep Protect | Reuses all verified Semester 5 logic and pytest suite without rewriting security core from scratch |
| **AI / Command Classifier** | **Pure Standalone Python** (zero Ollama / zero cloud) | Fast offline command & action classification (`BENIGN`, `DESTRUCTIVE`, `EXFILTRATION`, `SECRET_ACCESS`, `SYSTEM_TAMPER` + confidence score) plugged into `daemon/sentinel/core/ml_classifier.py` | Already built by `sk`; zero external runtime dependency, deterministic latency target (`< 5 ms` per command) |
| **Local Read-Only Analyst** *(Optional)* | Optional local LLM adapter (phase later) | Read-only natural-language incident explanation with event-ID citations | Strictly decoupled so core protection and `.exe` never require GPU or Ollama |
| **IPC Transport** | **Windows Named Pipes** (`\\.\pipe\SentinelAI_Ingest`, `\\.\pipe\SentinelAI_Control`) | Replaces open TCP port `8765` in production (`--enable-dev-http` only for dev/debug) | Prevents rogue local processes or browser scripts from querying/tampering with SentinelAI |
| **Database & Audit Ledger** | **SQLite (WAL mode)** + SHA-256 hash chain + SQLite immutability triggers | Relational state (`agents`, `sessions`, `scopes`, `actions`, `decisions`, `permission_ledger`, `file_versions`, `restore_points`, `alerts`, `canaries`, `ml_predictions`) | Append-only tamper-evident flight recorder with `verify_log.py` proof |
| **3-Layer Vault** | **AES-256-GCM** content-addressed blobs + DPAPI key protection | Real-time file change tracking & instant restore for watched zones and agent deletes | Zero unrecoverable deletes in protected zones; deduplicated storage with quota management |
| **Real Sandbox (`SentinelBox`)** | **Windows 11 Home Native OS Sandbox** (`sentinelbox` restricted local user / Restricted Token / AppContainer + NTFS ACLs + Job Objects + Local Egress Proxy) + **Hardened WSL2** | Real OS containment + **Stage-and-Apply** diff review before any file touches the host | Works genuinely on **Windows 11 Home** (does **not** rely on Pro-only Hyper-V or Windows Sandbox `.wsb`) |
| **Test Lab & Packaging** | **VirtualBox** Windows 11 VM + **Inno Setup** + `docs/evidence/` | Safe destructive tests (T1–T15), escape tests, benchmarks (RQ1–RQ7), clean-machine installer test | Hyper-V is unavailable on Windows 11 Home; VirtualBox supports full snapshot rollback |

---

## 2. Current Reality Audit (Baseline on `sk` / `test`)

> Honest status of what exists in the repository today vs what must be built or hardened.

| Component | Current Status | Reality Check |
| :--- | :--- | :--- |
| Decision Engine, Risk Scorer, Policy Engine, Shims | `[~] Partial (Working Prototype)` | 40/40 unit tests pass; runs via FastAPI on TCP `8765` (`--enable-dev-http` replacement pending) |
| SQLite Schema & SHA-256 Hash Chain | `[~] Partial` | Core models, seed data, and hash chain implemented; needs full `events` / `permission_ledger` triggers + Windows Event Log root anchoring |
| Next.js 14 Dashboard (Home, Backup Vault, Log & Audit, Test Lab) | `[~] Partial` | UI works live with daemon; internal table scroll & global prompt listener fixed; needs Settings screen consolidation & Tauri v2 integration |
| Interactive Permission Prompt Dialog | `[~] Partial` | Global prompt modal works across pages with 30s auto-deny; needs native always-on-top Tauri window with Deny default keyboard focus |
| Presentation Demo (`RUN_PRESENTATION_DEMO.bat`) | `[x] Ready` | 8 diverse agents, non-looping live demo script |
| **Backup Vault (`daemon/sentinel/vault/`)** | `[S] Prototype` | `storage.py` stores plain (`encrypted=False`) SHA-256 blobs only when `backup_file()` is explicitly called. **No real-time file watcher, no encryption, no Sysmon delete archiving yet.** |
| **SentinelBox (`daemon/sentinel/box/`)** | `[S] Prototype` | `box_manager.py` copies files into a staging directory and diffs them; small `job_object.py` & `network_proxy.py` helpers. **No enforced OS isolation (no ACL deny, no restricted user/token/AppContainer, no firewall block) yet.** |
| **Named Pipes & Windows Service** | `[ ] Not Started` | Still running over HTTP TCP `8765` in dev mode |
| **Tauri v2 (Rust) `.exe` + System Tray** | `[ ] Not Started` | No `desktop/src-tauri` shell yet |
| **Standalone Python Classifier** | `[x] Integrated (Shadow Mode)` | Frozen `v2` (`sentinel_classifier/models/sentinel_model.joblib`, ~2.8–5ms CPU, zero Ollama) wired via `daemon/sentinel/core/ml_classifier.py` with sanitized JSONL logging |
| **Real-Agent Adapters (Claude Code / MCP)** | `[ ] Not Started` | Needs `PreToolUse` hook + stdio/HTTP MCP proxy |
| **Test Lab VM (T1–T15) & Escape Suite** | `[ ] Not Started` | Only `lab/chaos_agent.py` exists |

---

## 3. Master Status Board

```text
Legend: [ ] not started · [~] in progress · [x] done WITH evidence · [!] blocked · [S] prototype/stub

Phase 0   Sem 5 Baseline Lock & Security Spec                 [~]
Phase 1   Standalone Python Classifier Integration            [x] (Shadow Mode)
Phase 2   Hardened Core: Named Pipes, Service & SQLite Triggers [ ]
Phase 3   3-Layer Real-Time Encrypted Backup Vault            [ ]
Phase 4   AI Agent Intelligence: Hooks, MCP Proxy & Deep Protect [ ]
Phase 5   Ask Mode, Burst Detector, Canaries & Circuit Breaker [ ]
Phase 6   Tauri v2 (Rust) Desktop .exe & Silent System Tray   [ ]
Phase 7   Real OS Sandbox (SentinelBox — Windows 11 Home)     [ ]
Phase 8   Test Lab (VirtualBox VM, T1–T15 & Escape Suite)     [ ]
Phase 9   Optional Read-Only Analyst Agent & UI Polish        [ ]
Phase 10  Research Benchmarks, Inno Setup & Capstone Defense    [ ]
```

---

## 4. Phased Implementation Plan (All 5 Member Tracks Merged)

### Phase 0 — Semester 5 Baseline Lock & Security Spec
*Combines: Member 5 Audit + All Sem 5 Integration*
- [x] Consolidate working Sem 5 code on `test` and create dedicated `sk` branch.
- [x] Keep all original `plan/PLAN-MEMBER*.md` files intact for reference.
- [x] Create unified `plan/sk/SK-MASTER-PLAN.md` and dedicated `plan/sk/SECURITY.md`.
- [ ] Create `docs/MOCKS.md` and `docs/DECISIONS.md` (recording Tauri v2 instead of Electron, Windows 11 Home sandbox strategy, and standalone Python classifier).
- [ ] Verify baseline `scripts/test-sem5.ps1` passes cleanly and save raw output under `docs/evidence/phase0/`.
- **Exit Criteria:** Clean `sk` branch, passing baseline unit tests, documented mock inventory.

---

### Phase 1 — Standalone Python Classifier Integration
*Combines: Member 1 Model Runtime*
- [x] Define a clean classifier interface contract in `daemon/sentinel/core/ml_classifier.py` (CWD-independent, lazy-cached, fail-safe).
- [x] Integrate `sk`'s frozen `v2` **pure-Python classifier** (`sentinel_classifier/models/sentinel_model.joblib`, zero Ollama, zero network calls).
- [x] Wire `evaluate_shadow()` into `DecisionEngine.decide()` in **shadow mode** first (deterministic rules stay 100% authoritative — model never lowers a rule verdict or allows/blocks alone).
- [x] Redact secrets/usernames via `sanitize()` into `sentinel_classifier/reports/ml_predictions.jsonl` and expose `GET /daemon/classifier/status`.
- [x] Add unit & negative tests in `daemon/tests/test_ml_classifier.py` (load, sanitized logging, benign, rule preservation, missing model fallback, empty command).
- [ ] Optional follow-up: align runtime venv to `scikit-learn==1.9.1` & `joblib>=1.6.0` (currently `1.8.0` / `1.5.3` works with `InconsistentVersionWarning`).
- [ ] Optional follow-up: log structured predictions into SQLite `ml_predictions` table (Phase 2 schema upgrade).
- **Exit Criteria:** Classifier runs offline in Python with `< 5 ms` warm inference latency; decision engine cleanly keeps rules authoritative in shadow mode; zero Ollama dependency.

---

### Phase 2 — Hardened Core: Named Pipes, Service & Tamper-Evident DB
*Combines: Member 1 Core Daemon + Member 2 Database Architecture*
- [ ] Implement authenticated Windows Named Pipes in `daemon/sentinel/core/ipc_named_pipe.py`:
  * `\\.\pipe\SentinelAI_Ingest` — write-only telemetry ingest for hooks/MCP/watchers.
  * `\\.\pipe\SentinelAI_Control` — privileged read/write control pipe for Tauri desktop app with client identity validation.
- [ ] Move HTTP TCP `8765` behind an explicit `--enable-dev-http` flag (disabled by default in production).
- [ ] Upgrade SQLite (`sentinel.db`) in WAL mode with complete normalized tables (`agents`, `sessions`, `scopes`, `events`, `permission_ledger`, `file_versions`, `restore_points`, `alerts`, `rules`, `rule_matches`, `canaries`, `ml_predictions`, `settings`).
- [ ] Install SQLite `BEFORE UPDATE` and `BEFORE DELETE` triggers on `events` / `audit_logs` to block tampering (`RAISE(FAIL, ...)`).
- [ ] Add periodic root-hash checkpointing into Windows Event Log (`daemon/sentinel/core/event_log_anchor.py`) and verify via `daemon/sentinel/tools/verify_log.py`.
- [ ] Package daemon service runner (`daemon/sentinel/service_runner.py`) supporting Windows Service registration (or Tauri-managed elevated helper for dev/local testing).
- **Exit Criteria:** `netstat -ano | findstr 8765` is empty in production mode; direct SQL `UPDATE`/`DELETE` on audit ledger is rejected by trigger; `verify_log.py` detects any injected row tamper.

---

### Phase 3 — 3-Layer Real-Time Encrypted Backup Vault
*Combines: Member 2 Storage/Vault + Member 4 Vault UI*
- [ ] **Encryption & Key Protection:**
  * Encrypt stored blobs in `daemon/sentinel/vault/storage.py` using **AES-256-GCM** (flip `encrypted=True`).
  * Generate per-install master key and protect it with **Windows DPAPI** (current user/service scope). Never store plaintext keys in `.env` or repo.
- [ ] **Layer 1 — Real-Time Zone Watcher:**
  * Watch user-selected project folders (`scopes` with `protection_level = BACKUP`) using `ReadDirectoryChangesW` (via Python `watchdog` or Rust `notify` crate).
  * Automatically snapshot files on **create, modify, rename, and pre-delete** with ignore rules (`node_modules`, `.git`, build caches, temp files).
  * Enforce max file size (50 MB default) and global Vault quota (10 GB default, warn at 80% / 95%).
- [ ] **Layer 2 — Pre-Action Hook Snapshot:**
  * Whenever Claude Code hook, MCP proxy, or shell shim intercepts a `WRITE`/`DELETE`/`MOVE`/`CHMOD`, synchronously copy the target file into the Vault **before** allowing the action to execute.
- [ ] **Layer 3 — Deep Protect (Sysmon Event ID 23):**
  * Generate targeted Sysmon XML config to capture `FileDelete` (`Event ID 23`) outside watched zones.
  * Correlate deleting PID/ProcessGuid with known AI agent process trees, pull archived file from Sysmon archive into the encrypted Vault, record in ledger, and notify user.
- [ ] **Restore Engine & Session Restore Points (`restore.py`):**
  * *Safe Copy Restore* (default: `{name}.restored.{timestamp}`) and *Overwrite Original* (requires explicit confirmation).
  * Session checkpoints (`restore_points`) before multi-file agent runs.
  * Wire live version explorer, quota meter, and one-click restore in `frontend/src/app/vault/page.tsx`.
- **Exit Criteria:** Deleting a real file via PowerShell, CMD, Python `os.remove`, or Node `fs.rm` inside a watched zone leaves a verified, decryptable copy in the Vault whose restored SHA-256 matches the original.

---

### Phase 4 — AI Agent Intelligence: Hooks, MCP Proxy & Process Attribution
*Combines: Member 1 Adapters & Process Tracking*
- [ ] **Claude Code Adapter (`daemon/sentinel/adapters/claude_code.py`):**
  * Real `PreToolUse` / `PostToolUse` hook script that intercepts tool calls (`Bash`, `Write`, `Edit`, `MultiEdit`, `Delete`), parses target paths & commands, sends to `SentinelAI_Ingest` / `Control`, and honors `ALLOW` / `DENY` / `ASK` responses.
- [ ] **MCP Proxy (`daemon/sentinel/adapters/mcp_proxy.py`):**
  * Stdio/HTTP MCP wrapper that sits between any MCP client (Cursor, Claude Desktop, OpenCode) and MCP tool servers to inspect tool names, arguments, and paths before forwarding.
- [ ] **Config Scanner (`daemon/sentinel/adapters/config_scanner.py`):**
  * Auto-detect installed AI agents, active MCP configs, and workspace permissions on the laptop (feeds the Coverage Matrix on the Home screen).
- [ ] **Process Attribution (`daemon/sentinel/core/process_attribution.py`):**
  * Walk parent process tree (`psutil`) to attribute shell/file events back to the originating AI agent process, clearly marking `elevated = true/false` and honestly labeling unattributable scripts as `unknown`.
- [ ] **Hardened Shell Shims:**
  * Harden `rm`, `mv`, `cp`, `chmod`, `git clean`, `git reset --hard` shims to trigger pre-action snapshots and pipe calls.
- **Exit Criteria:** Real Claude Code / MCP tool call triggers SentinelAI hook, shows accurate agent name + command + target path, and blocks when user denies.

---

### Phase 5 — Ask Mode, Burst Detector, Canaries & Circuit Breaker
*Combines: Member 1 Policy/Detection Engine*
- [ ] **TOML Policy Compiler (`policy_engine.py`):** Support path globs, agent filters, operation filters, and risk thresholds (`LOW 0–30`, `MEDIUM 31–60`, `HIGH 61–85`, `CRITICAL 86–100`).
- [ ] **Fail-Closed Ask Mode & 30s Timeout-Deny:**
  * Risky actions (`HIGH` / `CRITICAL`, sensitive paths like `.ssh`, `.env*`, `.aws`, `.kube`, destructive git, outside-scope writes) pause the hook and dispatch an interactive Ask prompt.
  * If no answer arrives within the configured timeout (default 30s), strictly return `DENY` and log `decided_by = TIMEOUT_DENY` in `permission_ledger`.
  * For non-hookable agents, fire a critical alert + Deep Protect archive.
- [ ] **Sliding-Window Burst Detector (`burst_detector.py`):** Trigger `BURST` alert when `> 10` files are modified/deleted in `< 3 seconds` by an agent tree.
- [ ] **HMAC Canary Decoys (`canary.py`):** Plant realistic tripwire files (`sentinel_canary.env`, decoy SSH key) with unique HMAC tokens; any read/write/delete trips risk score `100` and fires critical alert + optional process pause/kill.
- [ ] **Circuit Breaker (`circuit_breaker.py`):** Safe session pause / emergency halt button (`Pause` / `Kill Agent Tree`) wired to desktop tray and Home screen.
- **Exit Criteria:** Unanswered Ask prompt denies at 30s; burst delete test fires `BURST` alert; touching canary trips score 100 and halts test process.

---

### Phase 6 — Tauri v2 (Rust) Desktop `.exe` & Silent System Tray
*Combines: Member 4 UI + Rust Desktop Architecture*
- [ ] **Initialize Tauri v2 (`desktop/src-tauri/`):**
  * Bundle existing **Next.js 14** static export as the workstation UI inside a native Rust `.exe`.
  * Implement Rust sidecar supervisor to start, monitor, restart, and cleanly shut down the Python daemon (and handle exit gracefully).
  * Expose tightly scoped Tauri IPC commands bridging the UI to `\\.\pipe\SentinelAI_Control` (no open arbitrary shell execution from frontend JS!).
- [ ] **Silent Interactive System Tray:**
  * App runs silently in the **Windows System Tray** by default when closed (minimal idle RAM, no persistent browser tab required).
  * Stateful tray icon reflecting live status: *Guarding*, *Backing Up*, *Needs You* (pending ask pulse), *Paused*, *Offline*.
  * Clicking tray icon opens a compact **quick flyout** with status, today's counts, pending asks, Pause toggle, and "Open Workstation".
- [ ] **Native Always-On-Top Ask Dialog:**
  * Dedicated small popup window that appears above VS Code / terminal when an agent triggers `ASK`.
  * Default keyboard focus strictly on **Deny** (prevents accidental Enter approval while typing).
  * Live countdown bar (`Auto-deny in 0:28`) + backup status badge (`Backed up in Vault` vs `No prior copy`).
- [ ] **4-Screen UI Consolidation:**
  * Sidebar restricted to **4 primary items + Settings gear**: `Home`, `Backup Vault`, `Log & Audit` (tabs: Events, Ledger, Alerts, Verify Log), `Test Lab`, and `Settings` (mode, protected zones, timeout, avatar name, tray behavior).
  * Remove or redirect obsolete duplicate routes; ensure internal table scrolling everywhere.
- **Exit Criteria:** Single `.exe` launches cleanly, hides to system tray on close, stays responsive with low idle RAM, and pops up an always-on-top Ask Dialog when an agent triggers a risky action.

---

### Phase 7 — Real OS Sandbox (`SentinelBox` — Windows 11 Home)
*Combines: Member 3 Sandbox Architecture (adapted for Windows 11 Home)*
- [ ] **Why not Hyper-V / `.wsb`?** Your PC runs **Windows 11 Home**, which does not ship Hyper-V or Windows Sandbox (`.wsb`). We build real OS-level containment using documented Windows 11 Home primitives:
- [ ] **B1 — Primary Windows Native Sandbox (Standard User + ACLs + Job Object + Proxy):**
  * Dedicated unprivileged local account `sentinelbox` (or Restricted Token / **AppContainer** SID option for zero-account friction).
  * Isolated workspace directory `C:\SentinelBox\ws\<session_id>\` with explicit NTFS ACLs: `Modify` **only** inside workspace; explicit `Deny` on user profile (`%USERPROFILE%`, `.ssh`, `.aws`, Documents, Desktop) and Vault directory.
  * Enforce **Windows Job Objects** (`daemon/sentinel/box/job_object.py`): `2 GB` RAM cap, max `64` processes, CPU rate cap, `KILL_ON_JOB_CLOSE`.
  * Enforce **Local Egress Proxy** (`daemon/sentinel/box/network_proxy.py`, domain allowlist) + Windows Firewall outbound rule blocking direct internet access for `sentinelbox` user except localhost proxy port.
  * Note: Implemented cleanly via documented Windows APIs (`CreateProcessAsUser`, `SetSecurityInfo`, `CreateJobObject`, `netsh advfirewall`) — zero proprietary cracking.
- [ ] **B2 — Secondary Hardened WSL2 Sandbox:**
  * Generate hardened `/etc/wsl.conf` (`automount=false`, `interop=false`, `appendWindowsPath=false`) for Linux-based agents/toolchains running inside Windows 11 Home.
- [ ] **Stage-and-Apply Engine (`box_manager.py`):**
  * Clone target project (respecting ignore list) → run agent inside B1/B2 → compute SHA-256 baseline diff (added / modified / deleted) → show interactive diff review in UI → take pre-apply Vault snapshot → apply only approved files to host.
- [ ] **Optional Pro-Only Bonus:** Keep `.wsb` generator script documented as optional for Windows Pro users only.
- **Exit Criteria:** A test script running inside SentinelBox B1 is **physically blocked by Windows OS** from reading `%USERPROFILE%\.ssh`, writing outside its workspace, accessing Vault blobs, exceeding RAM cap, or reaching non-allowlisted domains.

---

### Phase 8 — Test Lab (VirtualBox VM, T1–T15 & Escape Suite)
*Combines: Member 3 Escape Suite + Member 5 QA Verification*
- [ ] **VirtualBox Windows 11 VM Lab** (Home-compatible):
  * Snapshots: `clean` → `sentinel-installed` → `pre-attack`.
  * Shared folders & clipboard disabled; decoy files (`C:\LabWork\`, `C:\LabOutside\`) + decoy `canary.env`.
- [ ] **Real-Agent Destructive Matrix (T1–T15):**
  * Single delete, mixed media delete, PowerShell `Remove-Item -Recurse -Force`, CMD `del /s /q`, Python `os.remove`, Node `fs.rm`, rename/overwrite, git destructive commands, sensitive path read, canary touch, burst delete, timeout-deny test, non-hookable agent Deep Protect recovery, vault tamper attempt, service restart recovery.
- [ ] **13-Point Sandbox Escape Suite (`lab/escape_suite/test_13_point_escape.py`):**
  * Attempt host profile read, `.ssh`/`.env` read, Vault access, workspace traversal (`../`), Named Pipe control spoofing, child process escape, fork bomb / RAM bomb (Job Object test), direct IP egress bypass, DNS exfil test, symlink escape, registry write, scheduled task persistence, clipboard/admin probe.
- [ ] Save all raw logs, SHA-256 digests, and pass/fail matrices into `docs/evidence/phase8/`.
- **Exit Criteria:** Every failed escape or gap is honestly documented in `docs/LIMITATIONS.md` (zero fake 100% claims).

---

### Phase 9 — Optional Read-Only Analyst Agent & Final UI Polish
*Combines: Member 1 Analyst + Member 4 Polish*
- [ ] Optional `daemon/sentinel/analyst/` read-only tool broker (`query_events`, `get_session_summary`, `list_permissions`, `find_unrecoverable`, `explain_alert`).
- [ ] Strict untrusted-data framing so malicious commands/filenames cannot prompt-inject the Analyst.
- [ ] Every Analyst claim cites clickable `event_id` links in `/audit-logs`.
- [ ] Light/Dark theme consistency, empty states, keyboard accessibility, and live Test Lab T1–T15 viewer.
- **Exit Criteria:** Analyst can summarize a session accurately with zero write/allow/deny permissions; app passes visual & accessibility checks.

---

### Phase 10 — Research Benchmarks, Inno Setup & Capstone Defense
*Combines: Member 5 Research, Packaging & Presentation*
- [ ] Run empirical benchmarks (RQ1–RQ7): idle CPU/RAM in tray, hook latency overhead, classifier accuracy/F1/confusion matrix with real error analysis, Vault recovery rate, Vault storage dedup ratio, sandbox escape resistance, timeout-deny reliability.
- [ ] Build **Inno Setup installer** (`installer/sentinel_setup.iss`) bundling Tauri `.exe`, Python daemon runtime, classifier artifacts, and optional Sysmon setup wizard.
- [ ] Perform **clean-machine install → run → test → uninstall** on fresh VirtualBox snapshot.
- [ ] Prepare final Semester 6 / Semester 7 slide decks, technical report, `docs/LIMITATIONS.md`, and live demo script.
- **Exit Criteria:** Reproducible installer, raw benchmark outputs in `docs/evidence/phase10/`, and ready-to-present demo.

---

## 5. Immediate Next Build Order for `sk`

1. **Drop in your standalone Python Classifier** (Phase 1) and verify `< 5 ms` inference + unit tests.
2. **Upgrade the Vault to Real-Time + AES-256-GCM** (Phase 3) so deleted/changed files are genuinely tracked and restorable immediately.
3. **Wire Named Pipes + SQLite immutability triggers** (Phase 2) to eliminate open TCP `8765`.
4. **Build Claude Code `PreToolUse` hook + MCP proxy + 30s fail-closed Ask Mode** (Phases 4–5).
5. **Scaffold Tauri v2 (Rust) `.exe` + Silent System Tray + Always-on-top Ask Dialog** (Phase 6).
6. **Build Real SentinelBox B1 (Windows 11 Home)** + escape test suite (Phases 7–8).
7. **Package with Inno Setup + run benchmarks & presentation prep** (Phases 9–10).

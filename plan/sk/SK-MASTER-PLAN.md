# SentinelAI — SK Solo Master Plan (Unified Edition)

> **Owner:** SK (Solo Full-Stack, Security & AI Architect)  
> **Branch:** `sk` (branched from `test`)  
> **Target Environment:** ASUS TUF Gaming A16 `FA607NUG` · AMD Ryzen 7 7445HS · 16 GB RAM (15.3 GB usable) · NVIDIA RTX 4050 (6 GB VRAM) · 954 GB SSD · **Windows 11 Home Single Language (26H2, Build 26300.10251)**  
> **Desktop Shell:** **Rust + Tauri v2** (replaces Electron; silent native system tray + on-demand Next.js 14 WebView2 UI)  
> **Classifier Engine:** **Standalone Pure-Python Model** (already built by SK; zero Ollama, zero cloud dependency)  
> **Companion Spec:** [`plan/sk/SECURITY.md`](./SECURITY.md) (local `.exe` hardening, IPC, AI-agent hook intelligence, threat model)  
> **Master Reference:** [`../final plan.md`](../final%20plan.md)

---

## 0. Why This Unified Plan Exists

Previously, SentinelAI was split across 5 separate member plans (`PLAN-MEMBER1` through `PLAN-MEMBER5`). Because SK is building and completing the project solo, this document consolidates **all 5 member scopes into one coherent phased roadmap** with 5 integrated **Sub-Plans (A–E)** inside a single folder: `plan/sk/`.

### Key Architectural Decisions Locked for `sk`

| Decision | Choice & Reason |
| :--- | :--- |
| **Desktop `.exe` Shell** | **Rust + Tauri v2** instead of Electron (~10–20 MB binary, low idle RAM, native Windows APIs via `windows` crate, WebView2 created on demand so tray mode stays lightweight) |
| **System Tray Experience** | **Native Rust Tray Icon** running silently in background with stateful animations (*Guarding*, *Backing Up*, *Needs You*, *Paused*, *Offline*), compact click flyout, and instant fail-closed **Ask Permission** prompt (default focus on **Deny**, 30s auto-deny) |
| **Backend & Intelligence Split** | **Rust** handles shell, tray, Named Pipe IPC, real-time `notify` file watcher, Job Objects / Restricted Token sandbox launcher. **Python** handles Policy Engine, Burst Detector, Canary Manager, Decision Engine, SQLite Hash Chain, Agent Adapters, and the **standalone pure-Python Classifier** |
| **Classifier Model** | **Ready & pure Python** — no Ollama, no external API, no cloud. Plugs directly into `daemon/sentinel/core/ml_classifier.py` with `< 5 ms` inference target |
| **Vault Recovery** | **3-Layer Real-Time Vault** — (1) real-time zone file watcher, (2) pre-action hook/shim snapshots before `DELETE`/`WRITE`, (3) optional Sysmon Event ID 23 (**Deep Protect**) for laptop-wide agent deletes |
| **Sandbox (`SentinelBox`)** | **Real OS-level isolation built for Windows 11 Home** — dedicated non-admin local user (`sentinelbox`) / Restricted Token + AppContainer + NTFS ACL deny rules + Windows Job Objects + loopback domain-allowlisting proxy + Stage-and-Apply. Secondary: hardened **WSL2** for Linux agents. *(Hyper-V and Windows Sandbox `.wsb` are NOT assumed because Windows 11 Home lacks them)* |
| **Test Lab VM** | **VirtualBox** Windows 11 VM with snapshots (`clean` → `sentinel-installed` → `pre-attack`) for destructive real-agent testing (T1–T15) |
| **Frontend UI** | Keep existing Next.js 14 **4-screen workstation** (*Home*, *Backup Vault*, *Log & Audit*, *Test Lab*) + *Settings* gear, exported/served inside Tauri v2 WebView2 |

---

## 1. Honest Current Baseline (Audit from `test` Branch)

Per the *Real vs Stub* contract (`plan/final plan.md` Section 3), a feature is only **Done** when backed by real working behavior and evidence — never assumed from file names.

| Subsystem | Current Codebase Location | Honest Status | Notes |
| :--- | :--- | :--- | :--- |
| Decision Engine, Policy Engine, Risk Scorer, Manifest Checker | `daemon/sentinel/core/` | `[~]` Working (Sem 5) | 40 unit tests pass; needs TOML rule expansion & burst integration |
| SHA-256 Hash Chain & SQLite Models | `daemon/sentinel/core/hash_chain.py`, `daemon/sentinel/db/` | `[~]` Working (Sem 5) | Appends chained rows; needs SQL `BEFORE UPDATE/DELETE` triggers + Event Log anchoring |
| FastAPI Local Server (TCP 8765) | `daemon/sentinel/api/routes.py` | `[~]` Working (Dev) | Must be replaced/gated behind Windows Named Pipes for production `.exe` |
| Next.js 14 4-Screen Dashboard | `frontend/src/app/` | `[~]` Working (Sem 5) | Internal table scroll + global `GlobalPromptListener` fixed; needs Tauri v2 packaging & live Vault/Lab bindings |
| Live Presentation Demo | `RUN_PRESENTATION_DEMO.bat`, `scripts/run_presentation_demo.ps1` | `[x]` Ready | 8 distinct agents, sequential once, real risk scores |
| **Standalone Python Classifier** | Pending drop-in (`daemon/sentinel/core/ml_classifier.py`) | `[ ]` Ready offline | SK already built it; needs drop-in integration + tests |
| **Vault Storage (`storage.py`, `restore.py`)** | `daemon/sentinel/vault/` | `[S]` Partial | Content-addressed SHA-256 blobs exist, **but `encrypted=False` and no live filesystem watcher** (only backs up when manually called) |
| **SentinelBox Sandbox (`box/`)** | `daemon/sentinel/box/` | `[S]` Prototype | `box_manager.py` copies & diffs a staging dir; `job_object.py` & `network_proxy.py` are small helpers. **Not yet real enforced OS isolation** |
| **Rust Tauri v2 Desktop `.exe` & Tray** | Not yet created (`src-tauri/`) | `[ ]` Not started | Replaces Electron / PyQt6 plan |
| **Windows Named Pipes IPC** | Not yet enforced | `[ ]` Not started | Required to replace unauthenticated TCP port 8765 |
| **Deep Protect (Sysmon Event ID 23)** | Not yet wired | `[ ]` Not started | Required for laptop-wide agent delete recovery |
| **VirtualBox Test Lab + T1–T15 Matrix** | `lab/chaos_agent.py` only | `[ ]` Not started | Needs real VM + decoy dataset + evidence logs |

Legend: `[x]` verified done · `[~]` working baseline, needs hardening · `[S]` partial/prototype/stub · `[ ]` not started

---

## 2. Sub-Plan Architecture (All 5 Former Member Plans Consolidated)

Every former member plan lives here as an integrated **Sub-Plan** owned by SK:

| Sub-Plan | Former Member Plan | Scope | Primary Locations |
| :--- | :--- | :--- | :--- |
| **Sub-Plan A** | Member 1 — Backend & Model | Windows Service, Named Pipes, Policy/Burst/Canary Engine, Ask Mode state machine, Deep Protect (Sysmon), Agent Adapters (Claude Code, MCP, Cursor), **Standalone Python Classifier** | `daemon/sentinel/core/`, `daemon/sentinel/api/`, `daemon/sentinel/adapters/`, `daemon/sentinel/models/` |
| **Sub-Plan B** | Member 2 — Database & Vault | Normalized SQLite schema (WAL mode), SQL anti-tamper triggers, Windows Event Log anchoring, AES-256-GCM **3-Layer Real-Time Vault** (zone watcher + pre-action snapshot + Sysmon archive), safe restore | `daemon/sentinel/db/`, `daemon/sentinel/vault/`, `src-tauri/src/watcher.rs` |
| **Sub-Plan C** | Member 3 — Sandbox (`SentinelBox`) | Real Windows 11 Home OS isolation (`sentinelbox` local user / Restricted Token / AppContainer, NTFS ACLs, Job Objects, egress proxy), Stage-and-Apply, hardened WSL2 backend, 13-point escape suite | `src-tauri/src/sandbox/`, `daemon/sentinel/box/`, `lab/escape_suite/` |
| **Sub-Plan D** | Member 4 — UI & Desktop | **Rust Tauri v2 `.exe`**, silent native **System Tray** with animated status icon & flyout, fail-closed **Ask Permission Dialog**, 4-screen Next.js 14 workstation (Home, Backup Vault, Log & Audit, Test Lab, Settings) | `src-tauri/`, `frontend/src/` |
| **Sub-Plan E** | Member 5 — QA, Research & Packaging | VirtualBox Win11 Test Lab, T1–T15 destructive real-agent matrix, RQ1–RQ7 metrics, evidence archive (`docs/evidence/`), Tauri/NSIS/WiX or Inno Setup installer, Sem 6 & 7 PPT/thesis | `lab/`, `research/`, `docs/evidence/`, `installer/` |

---

## 3. Master Phased Roadmap (Semester 6 → Semester 7)

### Phase 0 — Baseline Lock & Security Spec *(Sub-Plan E + Security)*
**Goal:** Lock the working Sem 5 baseline, establish honest tracking, and document the complete security design before modifying runtime internals.
- [x] Branch `sk` created from `test`
- [x] Consolidate all 5 member plans into `plan/sk/SK-MASTER-PLAN.md`
- [x] Write dedicated `plan/sk/SECURITY.md`
- [ ] Create `docs/MOCKS.md` (explicitly mark current plain vault, staging box, and dev HTTP port 8765)
- [ ] Create `docs/DECISIONS.md` (record Rust Tauri v2 instead of Electron, Windows 11 Home sandbox strategy, standalone pure-Python classifier)
- [ ] Run baseline `scripts/test-sem5.ps1` and save raw output in `docs/evidence/phase-0/`
- **Exit Criteria:** Clean baseline test log committed; no untracked junk or undocumented stubs.

---

### Phase 1 — Rust + Tauri v2 Desktop Shell & Interactive System Tray *(Sub-Plan D)*
**Goal:** Replace Electron/browser-only workflow with a real lightweight local Windows `.exe` that runs silently in the system tray and feels fast and interactive.
- [ ] Initialize Tauri v2 project (`src-tauri/`) wrapping the static-exported Next.js 14 frontend (`frontend/` → `out/`)
- [ ] Configure single-instance lock so launching `.exe` twice focuses the existing window instead of spawning duplicates
- [ ] Build **Native Windows System Tray**:
  - Stateful tray icon frames: *Guarding*, *Backing Up*, *Needs You*, *Paused*, *Offline*
  - Left-click opens compact interactive flyout (status, mode badge, today's counts, pending ask preview, quick actions)
  - Right-click menu: Open Dashboard, Pause/Resume Guard, Verify Audit Log, Settings, Quit
- [ ] Close-to-tray behavior: closing the main window destroys the heavy WebView2 instance and keeps only the lightweight Rust host + Python daemon running
- [ ] Sidecar/lifecycle manager in Rust: automatically starts/monitors/stops the Python security daemon cleanly on exit (no orphaned processes)
- [ ] Wire native desktop notification + always-on-top **Ask Permission Dialog** window triggered by real pending asks (default keyboard focus strictly on **Deny**, 30s countdown, `TIMEOUT_DENY` fail-closed)
- **Exit Criteria:** Built `.exe` launches silently into the system tray, opens all 4 screens cleanly, survives window close/reopen, and cleanly terminates its child daemon on Quit.

---

### Phase 2 — Named Pipe IPC & Secure Daemon Core *(Sub-Plan A + Sub-Plan B)*
**Goal:** Eliminate unauthenticated TCP port 8765 exposure and harden the SQLite audit ledger. *(See [`SECURITY.md`](./SECURITY.md) Section 2 & 3.)*
- [ ] Implement Windows Named Pipes (`\\.\pipe\SentinelAI_Ingest` write-only for telemetry, `\\.\pipe\SentinelAI_Control` ACL-restricted for desktop/admin control)
- [ ] Bridge Rust Tauri commands (`invoke(...)`) directly to `SentinelAI_Control` (with client impersonation checks for destructive/admin calls)
- [ ] Gate FastAPI HTTP port 8765 behind an explicit `--enable-dev-http` debug flag only (OFF by default in `.exe`)
- [ ] Add SQLite WAL mode + `BEFORE UPDATE` and `BEFORE DELETE` anti-tamper triggers on `audit_logs` / `events`
- [ ] Expand DB tables to cover `permission_ledger` (`decided_by`: `USER`, `TIMEOUT_DENY`, `AUTO_RULE`), `file_versions`, `restore_points`, `canaries`, `ml_predictions`
- [ ] Add periodic root-hash checkpoint anchoring to Windows Event Log (`event_log_anchor.py`)
- **Exit Criteria:** `netstat -ano | findstr 8765` is empty in normal `.exe` mode; SQL `UPDATE`/`DELETE` on audit ledger raises a trigger error; tamper test detects a modified DB row.

---

### Phase 3 — 3-Layer Real-Time Encrypted Vault *(Sub-Plan B)*
**Goal:** Guarantee that **real file changes** are tracked automatically so if an AI agent deletes or corrupts a file, the user can restore the exact original bytes.
- [ ] **Layer 1 — Real-Time Zone Watcher (Rust `notify` / `ReadDirectoryChangesW`):**
  - Watch user-selected project zones continuously (respecting ignore globs: `node_modules`, `.git`, build caches, temp files)
  - On create/modify/rename/delete → immediately snapshot previous content-addressed blob into Vault (`blobs/ab/<sha256>.blob`) and record `file_versions`
  - Enforce storage quota bar (default 10 GB, warns at 80%, alerts at 95%)
- [ ] **Layer 2 — Pre-Action Hook/Shim Snapshots:**
  - Before any hooked `FILE_DELETE` or `FILE_WRITE` (Claude Code hook, MCP proxy, shell shims) executes, copy the target file into the Vault and link `action_id`
- [ ] **Layer 3 — Deep Protect (Optional Sysmon Event ID 23):**
  - Targeted Sysmon XML config archiving deletes outside watched zones
  - Subscribe to `Microsoft-Windows-Sysmon/Operational` Event ID 23; correlate `ProcessId` / `ProcessGuid` to AI-agent process trees; move archived copy into Vault and emit alert
- [ ] **Encryption at Rest:** Enable **AES-256-GCM** encryption in `vault/storage.py` (`encrypted=True`) with key protected via Windows **DPAPI** (`CryptProtectData`) — zero plaintext keys on disk
- [ ] **Safe Restore UI & Engine (`/vault`):**
  - *Restore to Safe Copy* (default: `file.restored.<timestamp>`) and *Overwrite Original* (with explicit confirmation)
  - Session restore points (`restore_points`)
- **Exit Criteria:** Delete a real tracked file via Explorer, PowerShell `Remove-Item`, Python `os.remove`, and an AI agent → verify restored file matches original SHA-256 byte-for-byte.

---

### Phase 4 — Standalone Pure-Python Classifier Integration *(Sub-Plan A)*
**Goal:** Plug SK's already-built, completely independent Python classifier into the live decision pipeline with zero Ollama/cloud dependency.
- [ ] Drop SK's classifier artifact/module into `daemon/sentinel/models/` and wire the adapter in `daemon/sentinel/core/ml_classifier.py`
- [ ] Enforce deterministic fusion contract in `DecisionEngine`:
  - **Rules always win for hard blocks** (canaries, `.ssh`, `.env`, system paths, out-of-scope manifest denies)
  - **Classifier adds an independent risk signal** (label + confidence + latency) recorded in `ml_predictions`
  - An ML prediction can **escalate** an ambiguous action to `PROMPT_USER` (Ask), never silently bypass a `DENY` rule
- [ ] Benchmark inference latency on CPU (target `< 5 ms` per command) and validate graceful fallback to pure deterministic rules if model file is missing/corrupted
- [ ] Negative test: prompt-injection strings embedded in commands/filenames do not flip a `DENY` into `ALLOW`
- **Exit Criteria:** Live pipeline logs real classifier scores + labels on every intercepted event with `< 5 ms` p95 latency and zero external process dependencies.

---

### Phase 5 — Intelligent AI Agent Adapters & Ask Mode *(Sub-Plan A + D)*
**Goal:** Make SentinelAI smart enough to intercept, understand, and question real AI coding agents like Claude Code, Cursor, OpenCode, and MCP tools directly inside their workflow. *(See [`SECURITY.md`](./SECURITY.md) Section 4.)*
- [ ] **Claude Code Pre-Tool Hook Adapter:** Intercept tool calls (`Bash`, `Edit`, `Write`, `Delete`, `MultiEdit`) synchronously over `\\.\pipe\SentinelAI_Ingest` / wait for verdict
- [ ] **MCP Proxy Router (stdio & HTTP):** Wrap MCP servers, inspect tool name + arguments + target paths, inject decision & pre-action snapshot
- [ ] **Shell Guard Shims:** Hardened shims for `rm`, `mv`, `cp`, `chmod`, `git clean`, `git reset --hard`, PowerShell `Remove-Item`
- [ ] **Process Attribution (`process_attribution.py`):** Correlate non-hooked agents (e.g., scripts, terminal tools) via parent process tree (`psutil` + `windows` crate)
- [ ] **Burst Detector & Canaries:** Sliding-window detector (`> 10` files in `< 3s` → instant `BURST` alert / pause) + HMAC-signed decoy files (`sentinel_canary.env`, `decoy_id_rsa`)
- [ ] **Ask Mode Context Enrichment:** Show *why* the agent is asking (exact command, git-tracked status, vault backup status `✓ Backed Up` vs `⚠ Permanent Delete`, classifier label & confidence, risk breakdown)
- **Exit Criteria:** Running a real risky command from Claude Code or MCP triggers the native Tauri Ask dialog; unanswered timeout strictly returns `DENY` (`TIMEOUT_DENY`) and blocks execution.

---

### Phase 6 — Real OS Sandbox: `SentinelBox` (Windows 11 Home) *(Sub-Plan C)*
**Goal:** Upgrade the current staging prototype (`daemon/sentinel/box/`) into a **real enforced OS-level sandbox** using documented Windows 11 Home primitives (no Hyper-V / `.wsb` required).
- [ ] **Backend B1 (Native Windows 11 Home — Default):**
  - Dedicated non-administrator local Windows account (`sentinelbox`) provisioned safely (with uninstall cleanup)
  - Spawn sandboxed agent process using restricted security token (`CreateProcessAsUser` / `LogonUser` or AppContainer) — **never inherits user's admin or personal profile token**
  - **NTFS ACL Enforcement:** Deny `sentinelbox` read/write access to `C:\Users\<sk>\.ssh`, `.aws`, `.env*`, browser profiles, Documents/Desktop; allow Modify **only** inside `C:\SentinelBox\ws\<session>\`
  - **Windows Job Object Limits (`src-tauri/src/sandbox/job_object.rs`):** Hard memory cap (e.g. 2 GB), max active process count (64), CPU rate control, and `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` (zero orphan child processes)
  - **Loopback Network Egress Proxy:** Default deny outbound for `sentinelbox` via Windows Firewall rule bound to local user SID; allow only domain-allowlisted traffic through SentinelAI's local proxy
- [ ] **Backend B2 (Hardened WSL2 — Optional for Linux agents):**
  - Enforce `/etc/wsl.conf` with `automount=false`, `interop=false`, `appendWindowsPath=false`
- [ ] **Stage-and-Apply Review Engine:**
  - Upgrade `box_manager.py` to generate real baseline-vs-staged unified diffs (both old and new file contents, binary detection, symlink/junction traversal protection)
  - User inspects diff inside the UI → approves selected files → Vault snapshots host originals → applies safely
- [ ] **13-Point Escape Test Suite (`lab/escape_suite/`):**
  - Attempt reading host `.ssh`/`.env`/Documents, writing outside workspace, path traversal (`..\`), symlink escape, fork bomb, memory exhaustion, bypassing proxy directly to internet, spawning elevated child, reading Vault blobs, killing SentinelAI daemon
  - Document every barrier that **holds** and every honest **limit** in `docs/LIMITATIONS.md`
- **Exit Criteria:** Escape test suite runs inside the real `sentinelbox` user boundary with raw pass/fail logs saved in `docs/evidence/phase-6/`.

---

### Phase 7 — Live 4-Screen Workstation Polish & Bindings *(Sub-Plan D)*
**Goal:** Replace every remaining static placeholder with live backend data over the Named Pipe bridge.
- [ ] **Home (`/`):** Live daemon health, pending asks card, today's activity counters, agent coverage matrix (Full Hook vs Deep Protect vs Alert-Only), emergency Pause toggle
- [ ] **Backup Vault (`/vault`):** Live version explorer, SHA-256 display, safe-copy vs overwrite restore, session restore points, quota bar
- [ ] **Log & Audit (`/audit-logs`):** 3 tabs (*Events*, *Permission Ledger*, *Alerts*), live **Verify Log** cryptographic chain check, classifier predictions column, CSV/JSON export
- [ ] **Test Lab (`/lab`):** Guided VirtualBox test workflow + live T1–T15 verification matrix
- [ ] **Settings (`/settings`):** Mode selector (*Observe*, *Ask*, *Strict*), watched zone Protection Map, Ask timeout slider (15–120s, default 30s), Vault quota, tray avatar preferences
- **Exit Criteria:** Zero mock data remaining in UI; `npx tsc --noEmit` and production static build pass cleanly.

---

### Phase 8 — VirtualBox Test Lab, T1–T15 Matrix & Benchmarks *(Sub-Plan E)*
**Goal:** Prove everything empirically on an isolated Windows 11 VM without risking SK's real laptop files.
- [ ] Set up VirtualBox Windows 11 VM (8 GB RAM, 4 vCPU, shared folders & clipboard OFF, NAT)
- [ ] Create snapshots: `clean` → `sentinel-installed` → `pre-attack`
- [ ] Generate decoy dataset (`C:\LabWork\`, `C:\LabOutside\`: 50+ mixed `.png`, `.pdf`, `.docx`, `.zip`, `.py`, `.json` + canary files)
- [ ] Execute **T1–T15 destructive real-agent test matrix** (single delete, mixed media, PowerShell `Remove-Item -Recurse`, CMD `del /s /q`, Python `os.remove`, Node `fs.rm`, rename+overwrite, mass burst, canary access, `.ssh`/`.env` access, unanswered timeout-deny, symlink trick, kill daemon attempt, unrecoverable file honest reporting, clean uninstall)
- [ ] Record raw latency, CPU%, RAM MB (idle tray vs active dashboard), Vault dedup ratio, and recovery SHA-256 match proofs in `docs/evidence/phase-8/`
- **Exit Criteria:** All T1–T15 runs documented with raw logs (honest pass/fail + error analysis, no cherry-picking).

---

### Phase 9 — Packaging, Clean-Machine Release & Capstone Defense *(Sub-Plan E)*
**Goal:** Deliver a shippable, signed-hash Windows installer and final presentation materials.
- [ ] Build final **Tauri v2 Windows installer** (`.exe` / `.msi` bundling Rust shell + Next.js static UI + embedded Python runtime/daemon + classifier model)
- [ ] Clean-machine test on fresh VirtualBox `clean` snapshot: install → register service/tray → run demo → uninstall cleanly (verify no orphan processes or leftover `sentinelbox` account)
- [ ] Update `README.md`, `docs/LIMITATIONS.md`, `docs/THREAT_MODEL.md`, `docs/MOCKS.md`
- [ ] Prepare Semester 6 / Semester 7 slide decks, demo script (`RUN_PRESENTATION_DEMO.bat`), and recorded live attack-and-restore video
- **Exit Criteria:** Fresh VM install-to-uninstall succeeds end-to-end with zero manual fixes.

---

### Phase 10 (Optional Extension) — Read-Only Local Analyst Agent *(Sub-Plan A)*
**Goal:** Optional post-core upgrade leveraging the **RTX 4050 (6 GB VRAM)** for natural-language incident summaries without giving any LLM decision authority.
- [ ] Small local read-only model with strictly read-only tools (`query_events`, `get_session_summary`, `list_permissions`, `find_unrecoverable`, `explain_alert`)
- [ ] All command/path strings wrapped as untrusted data (prompt-injection isolated)
- [ ] Every claim must cite valid `event_id`s from the hash-chained ledger
- [ ] Zero ability to allow, deny, restore, delete, or change settings

---

## 4. Sub-Plan Quick Checklists (Consolidated Scope Trace)

- **Sub-Plan A (Backend & Classifier):** Named pipes → TOML policy engine → Burst detector → Canaries → Ask timeout-deny → Deep Protect (Sysmon) → Claude Code & MCP adapters → **Pure-Python Classifier integration**.
- **Sub-Plan B (Database & Vault):** WAL SQLite → Anti-tamper triggers → Event Log root hash anchoring → **3-layer real-time Vault** → DPAPI + AES-256-GCM encryption → Safe-copy restore & session restore points.
- **Sub-Plan C (`SentinelBox` Sandbox):** Windows 11 Home `sentinelbox` local user / Restricted Token → NTFS ACL deny list → Job Objects → Loopback egress proxy → Stage-and-Apply diff engine → WSL2 backend → 13-point escape suite.
- **Sub-Plan D (Rust Desktop & UI):** Tauri v2 `.exe` → Silent animated native System Tray + flyout → On-demand Next.js 14 WebView2 → Fail-closed Ask dialog → Live 4-screen bindings.
- **Sub-Plan E (QA, Research & Release):** `MOCKS.md` & `DECISIONS.md` → VirtualBox Win11 Lab → T1–T15 matrix → Performance & RQ metrics → Clean-machine installer → Demo & Defense deck.

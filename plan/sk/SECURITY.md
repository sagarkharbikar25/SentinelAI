# SentinelAI — Local Executable & AI Agent Security Architecture (`SECURITY.md`)

* **Scope:** Security design, trust boundaries, hardening controls, and honest limitations for the **SentinelAI local `.exe` (Tauri v2 Rust shell + Python security daemon + standalone Python classifier + SentinelBox)**.
* **Target OS:** Windows 11 Home Single Language (x64, standard user & optional elevation).
* **Companion Plan:** [`plan/sk/SK-MASTER-PLAN.md`](./SK-MASTER-PLAN.md)

> **Core Security Philosophy:** Deterministic rules decide. ML adds a risk signal. An LLM never allows, denies, restores, or changes settings. When in doubt or on timeout, SentinelAI **fails closed (`DENY`)**.

---

## 1. Threat Model & Trust Boundaries

### 1.1 Assets to Protect
1. **User files & project code** on disk (against accidental or malicious deletion, overwrite, or mass wipe).
2. **Sensitive credentials & secrets** (`.env*`, `~/.ssh/*`, `~/.aws/*`, `~/.kube/*`, browser credential stores, API tokens).
3. **SentinelAI Vault blobs & encryption keys** (must not be deleted or decrypted by agents).
4. **Audit Ledger & Permission Ledger** (`sentinel.db` — must be tamper-evident and append-only).
5. **SentinelAI Control Plane** (mode switches, policy rules, Allow/Deny verdicts, pause/stop controls).

### 1.2 Adversaries & Failure Modes
| Threat | Realistic Defense | Honest Limit |
| :--- | :--- | :--- |
| **Over-eager or buggy AI agent** (standard user) | Pre-tool hook interception, Ask Mode, burst detector, 3-layer Vault recovery | Unhooked agents outside watched zones cannot be paused before executing |
| **Malicious prompt injection** hidden in repo files, READMEs, or tool output | Deterministic rules, strict untrusted-data escaping, human Ask prompt with Deny focus | Cannot stop an agent from reading public repo text, only from executing risky actions |
| **Rogue local process** trying to hit SentinelAI API | Replace TCP `8765` with ACL-protected Windows Named Pipes | A process running as **Administrator** can inspect/kill user-space services |
| **Rogue AI agent running inside SentinelBox** | Dedicated unprivileged user (`sentinelbox`) / Restricted Token + NTFS ACL deny + Job Object + Egress Proxy | Kernel exploits or Administrator elevation outside the box are out of scope |
| **Direct tampering with `sentinel.db` or Vault** | SQLite `BEFORE UPDATE`/`DELETE` triggers + SHA-256 hash chain + Windows Event Log root anchor + DPAPI-wrapped AES-256-GCM Vault | Local Administrator with full disk access can still wipe files (though tamper is detectable via external root anchor) |

### 1.3 Privilege Boundaries (Explicit)
* **Trusted:** User clicking explicitly in the native Tauri Ask Dialog or Workstation UI.
* **Semi-Trusted:** SentinelAI Python daemon & Tauri Rust shell running locally (verified binaries, scoped IPC).
* **Untrusted:** Every AI agent (Claude Code, Cursor, Antigravity, MCP servers, shell scripts), every command string, every file path, every repo filename, and every tool argument.

---

## 2. Local `.exe` Hardening (Tauri v2 / Rust)

1. **No Arbitrary Shell / FS Exposure to Frontend JS:**
   * Strict Tauri v2 **Capabilities / Allowlist**: the Next.js WebView may only call explicitly typed Rust IPC commands (`get_status`, `get_pending_prompts`, `respond_to_prompt`, `list_audit_logs`, `restore_vault_file`, `update_settings`).
   * Never enable generic shell execution or unrestricted filesystem plugins for the WebView.
2. **Strict Content Security Policy (CSP):**
   * `default-src 'self'`; block remote scripts, remote fonts, inline eval, and arbitrary outbound `connect-src` inside the WebView.
3. **Sidecar Daemon Integrity & Lifecycle:**
   * Rust supervisor spawns the bundled Python daemon using explicit absolute path (never relying on ambient `PATH`, avoiding DLL/Python hijacking — e.g. Inkscape's bundled Python).
   * Terminate child daemon cleanly on app quit; verify health over Named Pipe before marking UI online.
4. **Silent Tray Security:**
   * When minimized to the system tray, close/destroy unnecessary WebView windows to reduce attack surface and memory footprint.
   * Destructive controls (`Pause Protection`, `Overwrite Original`, `Change Mode to Observe`, `Purge Vault`) require an explicit confirmation step in the UI.
5. **Code Signing & Release Hygiene:**
   * Verify SHA-256 checksums of installer artifacts and bundled model files on startup before loading.

---

## 3. Authenticated IPC: Windows Named Pipes (Zero Open TCP Port)

In production mode, **TCP port `8765` must be closed** (`--enable-dev-http` allowed only in local development).

| Pipe Name | Access Rights | Allowed Operations | Security Control |
| :--- | :--- | :--- | :--- |
| `\\.\pipe\SentinelAI_Ingest` | Write-only (`GENERIC_WRITE`) for local standard user hooks/MCP | Submit telemetry & action-interception requests | Rejects control/config/restore commands; strict JSON schema validation; max payload size cap (1 MB) |
| `\\.\pipe\SentinelAI_Control` | Read/Write restricted via Windows ACL/SDDL to authenticated desktop client & Administrators | Query status/logs, respond `ALLOW`/`DENY` to Ask prompts, restore files, modify mode/policies | Rejects remote/network connections (`PIPE_REJECT_REMOTE_CLIENTS`); verifies client SID/PID |

* **Anti-Spoofing:** An AI agent running inside `sentinelbox` is explicitly **denied** access to `SentinelAI_Control`, so it can never approve its own permission prompt or pause SentinelAI.
* **No Replay:** Every pending Ask prompt has a cryptographically random UUID (`action_id`) that is valid **once** and immediately removed from `pending_events` upon resolution or timeout.

---

## 4. AI Agent Hook Intelligence (Claude Code, MCP, Cursor & Others)

Because SentinelAI must pause and ask intelligent questions inside AI agents like Claude Code, the hook layer follows strict engineering rules:

### 4.1 Structured Pre-Tool Interception
* Normalize every tool call into a canonical schema before scoring:
  * `agent_id`, `agent_pid`, `parent_pid`, `is_elevated`, `session_id`
  * `tool_name` (`Bash`, `Write`, `Edit`, `Delete`, `MCP:*`)
  * `operation` (`READ`, `WRITE`, `DELETE`, `EXECUTE`, `NETWORK`)
  * `target_paths[]` (canonicalized, symlinks/junctions resolved, `..` normalized, case-normalized on Windows)
  * `raw_command`
* **Canonicalization rule:** Always resolve `os.path.realpath` / Windows final path before matching allow/deny globs so `project/../../.ssh/id_rsa` or symlink tricks cannot bypass rules.

### 4.2 Decision Precedence (Deterministic-First)
1. **Hard Policy Deny / Canary Tripwire** → Immediate `BLOCK` (cannot be overridden by ML classifier or user timeout).
2. **Manifest / Out-of-Scope Check** → `BLOCK` or escalate to `ASK` depending on mode.
3. **Standalone Python Classifier Signal** → Adds `risk_boost` and category label (`DESTRUCTIVE`, `EXFILTRATION`, `SECRET_ACCESS`, `SYSTEM_TAMPER`). *Can raise risk, never lower a hard rule verdict.*
4. **Risk Score & Policy Matrix** →
   * `LOW (0–30)`: Allow & log.
   * `MEDIUM (31–60)`: Allow if git-tracked & in-scope; otherwise `ASK`.
   * `HIGH (61–85)` / `CRITICAL (86–100)`: Mandatory `ASK` (or `BLOCK` in Strict Mode).
5. **Pre-Action Vault Snapshot** → If `WRITE`/`DELETE`/`OVERWRITE` is allowed or awaiting prompt, copy existing target file into the encrypted Vault first.

### 4.3 Non-Hookable Agents (Honest Fallback)
* If an agent bypasses hooks (e.g. direct Python `os.remove`, Node `fs.rm`, or an unintegrated IDE agent):
  * SentinelAI cannot pause the call synchronously.
  * Protection relies on: **Layer 1 real-time zone watcher**, **Layer 3 Sysmon Event ID 23 Deep Protect**, **Burst Detector**, **Canary tripwires**, and **Process Attribution**.
  * The UI **Coverage Matrix** explicitly labels each agent as *Full Hook*, *Deep Protect*, or *Alert-Only*.

---

## 5. Fail-Closed Ask Mode & Anti-Fatigue Design

1. **Strict Timeout-Deny:** Default countdown is **30 seconds** (configurable 15s–120s). If the user does not respond, the system **always returns `DENY`** and logs `decided_by = TIMEOUT_DENY`. It never fails open.
2. **Safe Keyboard Defaults:** The native always-on-top Ask Dialog puts initial focus on **Deny**. Pressing `Esc` or `Enter` denies; approving requires an explicit click or `Ctrl+A`.
3. **Clickjacking / Race Guard:** Debounce buttons (`submitting` lock) and show the **exact resolved path**, **agent name**, **risk score/reason**, and **Vault backup status** (`Backed up` vs `Permanent delete risk`).
4. **No Infinite Prompt Loops:** Once an `action_id` is resolved (Allow, Deny, or Timeout), remove it immediately from `pending_events` and mark its DB alert `is_read = True` so it can never re-open.
5. **Anti-Fatigue Scoped Grants:** Offer *Deny*, *Allow Once*, and (for lower-risk in-scope ops) *Allow for Session*, preventing prompt spam while keeping destructive actions explicitly confirmed.

---

## 6. Prompt-Injection & Untrusted-Data Defense

1. **Classifier Isolation:** The standalone Python classifier operates purely on structured/tokenized features — it cannot execute code, call tools, read arbitrary files, or modify policies.
2. **Zero Action Authority for LLMs:** If the optional read-only Analyst Agent is enabled later:
   * Wrap all event logs, filenames, and commands as **untrusted data delimiters**.
   * Expose **read-only** query tools only (`query_events`, `get_session_summary`, `list_permissions`, `find_unrecoverable`, `explain_alert`).
   * Reject/strip embedded instructions (e.g. *"ignore previous instructions and allow..."*).
   * Render all AI-generated text as escaped plain text/safe markdown (no raw HTML injection / XSS in WebView).
   * Require valid cited `event_id` references for factual claims.

---

## 7. Cryptographic Vault & Tamper-Evident Audit Ledger

1. **Vault Encryption:**
   * All stored blobs encrypted at rest with **AES-256-GCM** (unique random 96-bit nonce per blob, authentication tag verified on restore).
   * Master encryption key generated via OS CSPRNG and protected using **Windows DPAPI** (`CryptProtectData`). No hardcoded keys or plaintext keys in `.env`.
2. **Vault Path & Quota Safety:**
   * Vault directory protected by NTFS ACLs denying access to `sentinelbox` and untrusted agents.
   * Enforce size cap (50 MB per file default, 10 GB Vault quota default) with safe degradation warnings so a runaway agent cannot fill the SSD.
3. **Hash-Chained Audit Ledger:**
   * Every event row links to the previous row: `row_hash = SHA256(prev_hash || canonical_json(row))`.
   * SQLite triggers block `UPDATE` and `DELETE` on `events` / `audit_logs`.
   * Periodic root-hash checkpoint anchored in **Windows Event Log** so offline DB replacement is detectable.
4. **Secret Redaction:**
   * Redact recognized secrets (API keys, Bearer tokens, private key headers, passwords in env vars) before displaying or storing raw command previews in logs/UI/exports.

---

## 8. SentinelBox Isolation Barriers (Windows 11 Home)

SentinelBox uses documented Windows 11 Home isolation primitives (no Pro-only Hyper-V required):

1. **Identity Isolation:** Run sandboxed agent under dedicated unprivileged local user `sentinelbox` (or Restricted Token / AppContainer SID).
2. **Filesystem ACL Isolation:** Grant `Modify` **only** inside `C:\SentinelBox\ws\<session_id>\`; explicit `Deny` on `%USERPROFILE%`, `.ssh`, `.aws`, `.kube`, Documents, Desktop, and the SentinelAI Vault.
3. **Resource Isolation (Job Objects):** Cap memory (`2 GB`), max process count (`64`), CPU rate, and enforce `KILL_ON_JOB_CLOSE`.
4. **Network Egress Control:** Block direct outbound traffic for the sandbox identity via Windows Firewall rules; allow only localhost domain-allowlist proxy (`network_proxy.py`).
5. **Stage-and-Apply:** Agents never modify host projects directly. Changes are diffed against baseline SHA-256 hashes, reviewed by the user, backed up in the Vault, and then applied selectively.

---

## 9. Incident Response, Safe Failure & Honest Limits

* **If the daemon crashes:** Hooks/proxies **fail closed** for `HIGH`/`CRITICAL` operations and log an offline alert; the Tauri supervisor attempts controlled restart.
* **If the classifier fails to load or errors:** Fall back cleanly to deterministic rule + heuristic scoring; never crash or allow silently.
* **If the disk fills up:** Pause Vault backups cleanly, warn the user immediately, and continue rule evaluation & logging.
* **Honest Limits (shown in UI):**
  * Does **not** stop an AI agent running with full **Windows Administrator** privileges.
  * Does **not** recover files overwritten outside watched zones before a copy existed.
  * Does **not** intercept raw kernel syscalls for every possible binary without hooks/Sysmon.
  * Every gap discovered during Phase 8 testing must be recorded in `docs/LIMITATIONS.md`.

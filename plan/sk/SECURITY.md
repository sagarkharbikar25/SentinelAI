# SentinelAI — Security Architecture & Agent Intelligence Specification (`sk`)

> **Scope:** Security design for the **local Windows `.exe` (Rust Tauri v2 + Python daemon)**, **IPC**, **3-Layer Real-Time Vault**, **SentinelBox OS sandbox (Windows 11 Home)**, and **intelligent AI-agent interception** (Claude Code, Cursor, OpenCode, MCP tools, shell scripts).  
> **Companion Plan:** [`plan/sk/SK-MASTER-PLAN.md`](./SK-MASTER-PLAN.md)

---

## 1. Threat Model & Honest Trust Boundaries

### What SentinelAI Protects Against
1. **Unintended destructive agent actions:** accidental recursive delete (`rm -rf`, `Remove-Item -Recurse`, `git clean -fd`), mass file corruption/overwrite bursts, wrong-directory edits.
2. **Secret & credential exfiltration:** agent reading/sending `.env*`, `~/.ssh/*`, `~/.aws/*`, `~/.kube/*`, browser credential stores, API keys.
3. **Indirect prompt injection inside files/repos:** malicious instructions hidden in READMEs, code comments, or tool outputs trying to trick an AI agent into running destructive commands.
4. **Tampering by non-admin agent processes:** an agent attempting to delete/edit SentinelAI's audit logs, Vault blobs, policies, or stop the service as a standard user.
5. **Localhost hijacking (post-Phase 2):** random browser pages or local scripts probing TCP ports to approve their own actions.

### Honest Non-Goals (Documented Limits)
1. **Not an antivirus / kernel rootkit defense.**
2. **Cannot stop an agent running as Administrator.** An elevated process can kill the service, remove ACLs, or disable Sysmon. SentinelAI explicitly detects and warns when an agent/session is running elevated (`is_elevated = true`).
3. **In-place overwrites outside watched zones** are alert-only if no prior copy exists in the Vault.
4. **Sandbox reduces blast radius; it is not mathematically escape-proof.** Every tested barrier and known limit is recorded in `docs/LIMITATIONS.md`.

---

## 2. Hardening the Local `.exe` (Rust Tauri v2 + Python Daemon)

Because SentinelAI runs as a **local executable on Windows 11 Home**, its own attack surface must be tightly locked:

### 2.1 Process & Privilege Separation
- **UI Process (Tauri v2 WebView2):** Runs as the logged-in standard user. Unprivileged. Created on demand and destroyed when minimized/closed to tray.
- **Tray Host (Rust):** Minimal memory footprint, single-instance mutex (`Global\SentinelAI_Tray_Instance`). Validates child daemon binary path and SHA-256 checksum on launch.
- **Security Core Daemon (Python):** Runs locally, spawned strictly by the Rust host (or registered Windows Service in release mode). Never exposes public HTTP endpoints in production.
- **Sandboxed Agent Process (`sentinelbox`):** Runs under a dedicated **non-admin local user** / Restricted Token with **zero** access to user profile secrets, Vault directory, or Control pipe.

### 2.2 Tauri v2 WebView2 Hardening
- Strict **Content Security Policy (CSP)**: `default-src 'self'; script-src 'self'; connect-src 'none'` (all data flows through typed Tauri Rust IPC `invoke(...)`, never arbitrary `fetch` from WebView2).
- Minimal Tauri capabilities/permissions allowlist: no unrestricted `shell:execute`, no arbitrary `fs:write` exposed to frontend JS.
- Disable remote URL loading inside WebView2.
- All user-displayed strings (agent commands, file paths, explanations) are strictly HTML-escaped / rendered as plain text (zero `dangerouslySetInnerHTML`) so a malicious filename like `<img src=x onerror=...>` cannot execute JS inside the Ask dialog.

### 2.3 Binary & Config Integrity
- Release installer generates SHA-256 manifest for daemon scripts, policy files, and the standalone Python classifier artifact.
- On startup, Rust host verifies critical files have not been tampered with inside the install directory; warns loudly if mismatch occurs.

---

## 3. IPC Security: Windows Named Pipes (Replacing TCP 8765)

An open `127.0.0.1:8765` TCP port allows **any** process (including rogue agents or browser scripts via SSRF/CSRF) to send fake `/user-response` approvals. Production `.exe` mode **disables TCP port 8765** and uses two Windows Named Pipes with explicit DACLs:

| Pipe Name | Direction / Mode | Allowed Callers (DACL) | Allowed Operations |
| :--- | :--- | :--- | :--- |
| `\\.\pipe\SentinelAI_Ingest` | Telemetry & interception requests | `BUILTIN\Users` (`GENERIC_WRITE` + restricted reply) | Submit action events, hook queries, heartbeat. **Cannot** approve prompts, modify rules, pause guard, or purge Vault. |
| `\\.\pipe\SentinelAI_Control` | Admin & UI control plane | `SYSTEM`, `Administrators`, current authenticated desktop owner SID only | Read logs/vault, answer Ask prompts (`USER_ALLOW` / `USER_DENY`), change mode, restore files, verify hash chain. |

### Mandatory IPC Rules
1. **No self-approval:** An event submitted on `SentinelAI_Ingest` can **never** approve itself. Only the authenticated interactive user via `SentinelAI_Control` (Rust Tauri UI / Tray) can resolve a `PROMPT_USER` action.
2. **Client impersonation & SID check:** Control pipe calls sensitive actions (mode change, pause, vault delete/overwrite, sandbox apply) verify the caller SID matches the authorized owner and is **not** `sentinelbox`.
3. **Strict schema & size limits:** Reject malformed JSON, oversized payloads (`> 1 MB`), invalid UTF-8, and unknown fields cleanly with fail-closed behavior.
4. **Correlation nonce:** Every Ask prompt gets a cryptographically random UUID + expiration timestamp; stale/replayed/already-resolved IDs are rejected immediately.

---

## 4. Intelligent AI-Agent Interception (Claude Code, MCP & Beyond)

For SentinelAI to intelligently *question* agents like Claude Code instead of blindly blocking everything (alert fatigue) or blindly allowing everything (useless security), every interception passes through a **4-stage deterministic + ML pipeline**:

```
Agent Tool Call (Claude Code Hook / MCP Proxy / Shell Shim / File Watcher)
        │
        ▼
[Stage 1] Manifest & Scope Checker
        │   • Is target path inside session-granted scope?
        │   • Normalize path: resolve symlinks, junctions, `..`, 8.3 short names, case-folding
        ▼
[Stage 2] Hard Policy & Canary Rules (DETERMINISTIC — Always Wins)
        │   • Canary tripwire touched? ───────────────► HARD BLOCK (100) + Halt + Alert
        │   • Denied secret path (.ssh, .env, .aws)? ─► HARD BLOCK (95)
        │   • Burst rate (>10 files / 3s)? ───────────► PAUSE + BURST ALERT
        │   • Explicit TOML DENY rule matched? ───────► BLOCK
        ▼
[Stage 3] Risk Scorer + Standalone Python Classifier (Advisory Signal)
        │   • Deterministic score (0–100): operation severity, git-tracked?, path sensitivity, scope
        │   • Standalone Python Classifier: label (BENIGN/DESTRUCTIVE/EXFIL/SECRET/TAMPER) + confidence
        │   • Fusion Rule: ML can ESCALATE (ALLOW → PROMPT_USER), NEVER downgrade (DENY → ALLOW)
        ▼
[Stage 4] Verdict & Fail-Closed Ask Protocol
            • LOW (0–30)    ──► ALLOW + Log
            • MEDIUM (31–60) ─► Git-tracked? ALLOW + Log · Untracked? PROMPT_USER
            • HIGH (61–85)  ──► PROMPT_USER (30s countdown)
            • CRITICAL (86+) ─► BLOCK or PROMPT_USER (depending on mode: Observe / Ask / Strict)
```

### 4.1 Anti-Bypass Path Normalization Rules
Before *any* policy or scope check runs, normalize every path strictly:
- Resolve `~`, `%USERPROFILE%`, environment variables, relative paths against actual working directory.
- Resolve **symlinks, NTFS junctions, and hardlinks** (`GetFinalPathNameByHandleW`) so an agent cannot link `project/safe.txt → C:\Users\sk\.ssh\id_rsa` and read it.
- Reject/flag **path traversal** (`..`, mixed `/` and `\`, trailing spaces/dots on Windows, alternate data streams like `file.txt:hidden`).
- Case-insensitive matching on Windows NTFS (`ENV` vs `.env`).

### 4.2 Fail-Closed Ask Mode Protocol (Human-in-the-Loop)
When an action requires asking the user:
1. **Pause synchronously** (for hook/proxy-capable agents like Claude Code & MCP) — the tool does **not** run until a verdict returns.
2. **Focus on Deny by default:** The Rust Ask dialog sets initial keyboard focus to **Deny** so accidentally hitting `Enter` or `Space` while typing never approves a dangerous command.
3. **Rich context displayed (never vague):**
   - Exact requesting agent name & process PID/elevated flag
   - Exact operation + normalized target path + raw command string
   - **Backup status badge:** `✓ Backed up in Vault (SHA-256 verified)` or `⚠ No prior copy — deletion is permanent`
   - Deterministic risk breakdown + **Python Classifier** label & confidence
   - Git tracked/untracked status
4. **Strict Timeout-Deny (`TIMEOUT_DENY`):** If unanswered after 30 seconds (configurable 15–120s), or if the UI crashes/disconnects, the daemon **always returns `DENY`**. Never fail-open.
5. **Non-holdable agent fallback:** If an agent has no synchronous pre-tool hook, SentinelAI immediately fires a high-priority tray alert + relies on the **3-Layer Vault / Deep Protect** so the file remains recoverable.

### 4.3 Prompt-Injection Defense
When analyzing commands, filenames, or tool arguments (by regex rules, the Python classifier, or the optional Phase 10 Analyst):
- Treat **all** agent payloads, file contents, command strings, and URLs as **untrusted data**.
- Never concatenate untrusted strings into executable shell commands (use argument arrays, never `shell=True`).
- Never allow instructions inside a command/filename (e.g., `# sentinel: auto-allow safe`) to override rule evaluation or classifier fusion.
- For the optional Phase 10 Analyst LLM: strictly read-only tools, zero access to control pipe, outputs require `event_id` citations.

---

## 5. Vault & Audit Log Security

### 5.1 3-Layer Real-Time Vault Hardening
- **Encryption at Rest:** AES-256-GCM authenticated encryption for every blob stored under `VAULT_DIR/blobs/`.
- **Key Protection:** Vault master key sealed with Windows **DPAPI** (`CryptProtectData`, tied to the current Windows user/machine scope) — never hardcoded in source or plaintext `.env`.
- **Integrity Verification:** SHA-256 verified both on write and on restore (`pre-hash == post-hash`).
- **ACL Protection:** Vault directory denies write/delete access to `sentinelbox` and restricts direct browsing by untrusted agent processes.
- **Restore Safety:** Default restore mode writes to `{filename}.restored.{timestamp}` (safe copy) so a restore never silently clobbers newer work.

### 5.2 Tamper-Evident Audit Ledger
- Append-only SQLite table with WAL mode:
  `row_hash = SHA256(prev_hash || canonical_json(row_fields))`
- SQLite `BEFORE UPDATE` and `BEFORE DELETE` triggers abort modifications at the database engine level.
- Periodic root-hash anchoring to **Windows Event Log** makes wholesale database replacement/truncation detectable.
- Verify command checks every link sequentially from genesis to head and pinpoints the exact first corrupted row ID.

---

## 6. `SentinelBox` Sandbox Security Model (Windows 11 Home)

Since **Windows 11 Home** does not include Hyper-V or Windows Sandbox (`.wsb`), `SentinelBox` enforces defense-in-depth using native Windows OS controls:

| Barrier | Enforcement Mechanism | What It Stops |
| :--- | :--- | :--- |
| **Identity Isolation** | Dedicated non-admin local user `sentinelbox` (or Restricted Token / AppContainer) | Prevents access to SK's user token, admin privileges, saved passwords, DPAPI keys |
| **Filesystem Isolation** | Explicit NTFS ACL deny on `C:\Users\<sk>\`, Vault, DB, install dir; Modify **only** on `C:\SentinelBox\ws\<session>\` | Prevents reading `.ssh`/`.env`/Documents or destroying real projects |
| **Resource Limits** | Windows **Job Object** (2 GB RAM cap, 64 processes max, CPU rate cap, `KILL_ON_JOB_CLOSE`) | Stops fork bombs, OOM crashes, and lingering background child processes |
| **Network Isolation** | Outbound Windows Firewall rule blocking `sentinelbox` SID except loopback local domain-allowlisting proxy | Prevents arbitrary data exfiltration and reverse shells |
| **Safe Host Merge** | **Stage-and-Apply** diff review + symlink rejection + pre-apply Vault backup | Prevents rogue staged changes or symlink attacks from overwriting host files |

---

## 7. Security Verification Checklist (Required Before Marking Complete)

Every control above must have a **negative test** proving it fails safely, with raw output stored in `docs/evidence/`:

- [ ] **IPC Lock:** Unprivileged/external client cannot connect to `SentinelAI_Control` or approve a prompt; TCP port 8765 is closed in default `.exe` mode.
- [ ] **Fail-Closed Timeout:** Unanswered Ask dialog strictly returns `DENY` (`TIMEOUT_DENY`) at 30s; killed UI returns `DENY`.
- [ ] **Path Traversal & Symlink Escape:** `../.env`, junction links, and NTFS alternate data streams are normalized and blocked.
- [ ] **Classifier Safety:** Malicious payload attempting prompt injection or rule bypass cannot downgrade a `DENY` rule to `ALLOW`.
- [ ] **XSS in Ask Dialog:** Filename/command containing `<script>` or HTML tags renders literally as plain text inside WebView2.
- [ ] **Audit Tamper Proof:** Direct SQL `UPDATE`/`DELETE` fails via trigger; offline file byte edit is caught by `verify_log`.
- [ ] **Vault Recovery Proof:** Original file deleted by agent/PowerShell/Python restores with exact matching SHA-256; Vault blob is AES-256-GCM encrypted (unreadable as plaintext on disk).
- [ ] **Sandbox 13-Point Escape Suite:** `sentinelbox` process cannot read host `.ssh`/`.env`, cannot escape workspace, cannot bypass proxy, cannot exhaust RAM/PIDs, cannot kill SentinelAI.
- [ ] **Elevation Honesty:** Launching an elevated terminal triggers a clear warning that admin processes can bypass user-level protections.

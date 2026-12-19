---
phase: 6
plan: 06-01
autonomous: false
---
# Phase 6 — Unslopped 4-Screen UI & Tauri v2 (Rust) Desktop `.exe`

**Goal:** Redesign UI under `/unslop` and wrap existing Next.js 14 app into a lightweight native Rust (Tauri v2) `.exe` with a silent interactive system tray.
**Reuse:** `frontend/src/app/` (`page.tsx`, `vault/`, `audit-logs/`, `lab/`), `PermissionPromptDialog.tsx`, `GlobalPromptListener.tsx`.

## Checkpoint First
- **WAIT for `sk` approval** of the `/unslop` direction and reference images before editing frontend components.

## Tasks
1. **Unslop Pass (Spacing → Color → Icons → Copy → Type → Layout → Details → Motion)**
   - Quiet graphite ramp (`#111214` / `#18191C`), 1px hairline borders, single cobalt accent (`#3B82F6`), semantic status dots only.
   - Remove gradients, glows, emoji icons, pulsing non-live badges, uppercase tracked labels.
   - Keep `Inter` + `JetBrains Mono` (`tabular-nums`), sentence case, 4px grid.
   - Consolidate sidebar to strictly 4 items + Settings: `Home`, `Backup vault`, `Log & audit`, `Test lab`, `Settings`.
   - **Verify:** `npx tsc --noEmit` + `npm run build` pass with 0 errors.
2. **Tauri v2 Rust Shell (`desktop/src-tauri/`)**
   - Static-export Next.js 14 frontend into Tauri v2.
   - Strict CSP + scoped Rust IPC commands bridging to `\\.\pipe\SentinelAI_Control` (no open shell plugin).
   - Python daemon sidecar supervisor with explicit Python path (no `PATH` hijacking) and clean shutdown.
3. **Silent Interactive System Tray**
   - Minimize/close hides to Windows System Tray with stateful icon (*Guarding*, *Backing up*, *Needs you*, *Paused*, *Offline*).
   - Compact click flyout: status, today's counts, pending asks, Pause toggle, Open Workstation.
4. **Native Always-On-Top Ask Permission Dialog**
   - Pops above VS Code/terminals on `ASK`.
   - Default focus on **Deny** (`Esc` = Deny, `Ctrl+A` = Allow), live countdown bar, Vault backup badge.

**Exit Check:** `.exe` builds cleanly, runs silently in tray with low idle RAM, and pops native Ask Dialog on risky agent event.

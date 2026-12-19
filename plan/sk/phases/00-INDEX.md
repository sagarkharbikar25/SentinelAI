# SentinelAI `sk` — Phase-Wise Execution Index

Lean, atomic, `/executor`-ready plans derived from [`../SK-MASTER-PLAN.md`](../SK-MASTER-PLAN.md) and [`../SECURITY.md`](../SECURITY.md).
**Rules:** `/ponytail` (reuse existing code, shortest working diff, zero speculative bloat) · `/unslop` (quiet graphite chrome, 4px grid, no glow/emoji/slop) · `/executor` (one task = one commit + empirical check).

| Phase | File | Status | Key Output |
| :--- | :--- | :--- | :--- |
| 0 | Baseline (`test` -> `sk`) | `[x]` | Clean `sk` branch, 40/40 baseline pytest, `plan/sk/` docs |
| 1 | Classifier v2 Shadow Mode | `[x]` | `sentinel_classifier/` + `ml_classifier.py` (46/46 pytest) |
| 2 | [`PHASE-02-HARDENED-CORE.md`](./PHASE-02-HARDENED-CORE.md) | `[ ]` | Named Pipes, SQLite triggers, Event Log anchor |
| 3 | [`PHASE-03-REALTIME-VAULT.md`](./PHASE-03-REALTIME-VAULT.md) | `[ ]` | AES-256-GCM + DPAPI Vault, live zone watcher, Sysmon 23 |
| 4–5 | [`PHASE-04-05-AGENTS-AND-ASK.md`](./PHASE-04-05-AGENTS-AND-ASK.md) | `[ ]` | Claude Code hook, MCP proxy, burst, canary, 30s timeout-deny |
| 6 | [`PHASE-06-TAURI-UI-UNSLOP.md`](./PHASE-06-TAURI-UI-UNSLOP.md) | `[ ]` | Unslopped 4-screen UI + Tauri v2 (Rust) `.exe` + system tray |
| 7–8 | [`PHASE-07-08-SANDBOX-AND-LAB.md`](./PHASE-07-08-SANDBOX-AND-LAB.md) | `[ ]` | Real Windows 11 Home SentinelBox + VirtualBox T1–T15 & escape tests |
| 9–10 | [`PHASE-09-10-SHIP.md`](./PHASE-09-10-SHIP.md) | `[ ]` | Optional Analyst, benchmarks, Inno Setup, defense |

**Note:** Do not start Phase 6 UI edits until `sk` approves the UI redesign direction & reference images.

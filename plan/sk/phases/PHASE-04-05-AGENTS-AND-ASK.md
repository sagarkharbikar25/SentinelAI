---
phase: 4-5
plan: 04-05-01
autonomous: true
---
# Phases 4 & 5 — AI Agent Hooks, Ask Mode, Burst & Canaries

**Goal:** Give SentinelAI real-time control inside AI agents (Claude Code, MCP, shells) with fail-closed 30s Timeout-Deny.
**Reuse:** `core/decision_engine.py`, `policy_engine.py`, `risk_scorer.py`, `core/canary.py`, `core/ml_classifier.py`.

## Tasks
1. **Claude Code `PreToolUse` Hook (`daemon/sentinel/adapters/claude_code.py`)**
   - Parse stdin JSON (`Bash`, `Write`, `Edit`, `Delete`), canonicalize paths (`os.path.realpath`), send to SentinelAI pipe/dev-HTTP, return exit code/decision honoring `ALLOW` / `DENY`.
   - **Verify:** unit test feeds destructive `rm` and safe `git status` JSON payloads and asserts deny/allow + canonical traversal catch (`project/../../.ssh/id_rsa`).
2. **Minimal MCP Stdio Proxy (`daemon/sentinel/adapters/mcp_proxy.py`)**
   - Forward JSON-RPC tool calls to target MCP server only after SentinelAI check.
   - **Verify:** blocked tool call never reaches downstream mock server.
3. **Process Attribution (`core/process_attribution.py`)**
   - Walk parent PIDs via `psutil` to tag originating agent & `is_elevated`; unknown scripts labeled honestly as `unknown`.
4. **Burst Detector & Circuit Breaker (`core/burst_detector.py`, `core/circuit_breaker.py`)**
   - Sliding window (`> 10` files in `< 3s` → `BURST` alert).
   - Pause/Kill session trigger wired to control pipe.
   - **Verify:** 12 rapid events trigger `BURST`; canary touch triggers score `100` + `BLOCK`.
5. **Fail-Closed 30s Timeout-Deny**
   - Audit `routes.py` & `decision_engine.py` to guarantee timeout always returns `DENY`, logs `TIMEOUT_DENY`, and never re-opens resolved prompts.
   - **Verify:** 1s test timeout returns `BLOCK` + `PROMPT_TIMEOUT_AUTO_BLOCK` + `alert.is_read == True`.

**Exit Check:** `pytest` passes for hooks, traversal, burst, canary, and timeout-deny.

---
phase: 7-8
plan: 07-08-01
autonomous: true
---
# Phases 7 & 8 — Real SentinelBox (Windows 11 Home) & Test Lab

**Goal:** Replace staging prototype with enforced Windows 11 Home OS isolation and prove everything empirically in a VirtualBox VM.
**Reuse:** `daemon/sentinel/box/box_manager.py`, `job_object.py`, `network_proxy.py`, `lab/chaos_agent.py`.

## Phase 7 — Real OS Sandbox (Windows 11 Home)
1. **B1 Native Isolation (`box_manager.py` + `job_object.py` + `network_proxy.py`)**
   - Dedicated unprivileged user `sentinelbox` (or Restricted Token / AppContainer option).
   - Explicit NTFS ACLs (`icacls` / Windows Security API): `Modify` **only** in `C:\SentinelBox\ws\<session>\`; `Deny` on `%USERPROFILE%`, `.ssh`, `.aws`, Documents, Desktop, and Vault dir.
   - Enforce Windows Job Object: 2 GB RAM, 64 processes max, CPU cap, `KILL_ON_JOB_CLOSE`.
   - Enforce Windows Firewall outbound block for `sentinelbox` except localhost egress proxy (`network_proxy.py` domain allowlist).
2. **B2 Hardened WSL2 Runner (`lab/sandbox/launch_wsl2_sandbox.sh`)**
   - `/etc/wsl.conf`: `automount=false`, `interop=false`, `appendWindowsPath=false`.
3. **Stage-and-Apply Flow**
   - Baseline SHA-256 diff review → pre-apply Vault snapshot → selective apply to host.

## Phase 8 — VirtualBox Test Lab & Escape Suite
1. **VirtualBox VM Setup (Windows 11 Home compatible)**
   - Snapshots: `clean` → `sentinel-installed` → `pre-attack`; disable shared folders/clipboard.
2. **Real-Agent Destructive Matrix (T1–T15)** & **13-Point Escape Suite (`lab/escape_suite/test_13_point_escape.py`)**
   - Record raw logs, SHA-256 digests, and honest failures in `docs/evidence/phase8/` and `docs/LIMITATIONS.md`.

**Exit Check:** Sandbox physically blocks `.ssh` read, outside-workspace write, Vault access, RAM bomb, and non-allowlisted outbound traffic.

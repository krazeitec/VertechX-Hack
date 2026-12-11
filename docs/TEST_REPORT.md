# ZeroLeak (GHOST PAPER) — Test Report

**Date:** 2026-12-10  
**Runner:** `tsx --test backend/tests/*.test.ts` (Node.js v22.15.1) & `tsc --noEmit && vite build frontend`

---

## 1. Build & Type-Check

| Check | Command | Result | Duration |
|---|---|---|---|
| TypeScript & Vite Production Build | `npm.cmd run build` (`tsc --noEmit && vite build frontend`) | **PASS** (0 errors, 33 modules) | 905 ms |

---

## 2. Automated Unit & Integration Tests (`npm.cmd test`)

**Summary:** 7 / 7 tests passed, 0 failed, 0 skipped (1383.42 ms total).

| # | Test Suite & Case | Verified Behavior | Result | Duration |
|---|---|---|---|---|
| 1 | `backend/tests/engine.test.ts` — `fixed seed bank and all 500 assignments satisfy independent distribution and Rasch checks` | 3,000 distinct questions, 40 setters × 75 Qs, deterministic generation of 500 unique papers × 90 Qs, 9 Qs/topic, ≤ 6 Qs/setter, mean difficulty spread ≤ 0.15, Rasch score spread ≤ 0.5 at abilities `[-1, 0, +1]`, fails on incomplete bank | **PASS** | 388.08 ms |
| 2 | `backend/tests/engine.test.ts` — `signed offline token fits 200 bytes and enforces binding, expiry and ciphertext integrity` | 146-byte base64url Ed25519 token (≤ 200 B), AES-256-GCM unlock, rejects early/expired timestamps, wrong centre, tampered ciphertext, truncated token | **PASS** | 7.87 ms |
| 3 | `backend/tests/engine.test.ts` — `investigation retains evidence, edited words, mixed sources and uncertainty` | Exact (`confirmed text match`), edited (`probable`), decoy (`inconclusive`), mixed-source greedy cover (2 sources), explicit uncertainty string | **PASS** | 2.25 ms |
| 4 | `backend/tests/gate.test.ts` — `assignment authenticator binds centre, content and schedule` | HMAC-SHA256 `assignmentMac` changes on any modification to centre, hash, or releaseTime | **PASS** | 4.08 ms |
| 5 | `backend/tests/gate.test.ts` — `assignment, independent centre credential and snapshot digest are mandatory` | Rejects missing assignment (403), wrong centre credential (403), modified snapshot (409) | **PASS** | 0.98 ms |
| 6 | `backend/tests/gate.test.ts` — `trusted-time gate requires quorum and rejects a veto` | Requires ≥ 3 approvals, 0 rejections, and `now >= releaseTime` | **PASS** | 0.83 ms |
| 7 | `backend/tests/portal.test.ts` — `downloaded portal consumes server bundle and token using Web Crypto without network access` | Executes `frontend/offline-template.html` script in isolated VM with Web Crypto (`Ed25519` + `AES-GCM` + `SHA-256`), zero network calls, verifies valid unlock and rejection of invalid token | **PASS** | 26.51 ms |

---

## 3. Live API & Browser Verification

- `GET http://localhost:4000/api/health` → `200 {"status":"ok","database":"connected","timestamp":"..."}`
- `POST http://localhost:4000/api/login` (`admin`) → `200` with JWT and `{ name: "admin", role: "admin" }`
- `POST http://localhost:4000/api/audit/verify` → `200 {"papersChecked":0,"papersValid":0,"papersInvalid":0,"affectedCentres":[],"auditChecked":6,"auditValid":true,"brokenAuditIds":[],"durationMs":1516}`
- **Browser UI (`http://127.0.0.1:5173/`):**
  - Landing page (`index.html`) loaded with HTTP 200, 0 console errors, 0 failed requests.
  - Workspace login (`workspace.html`), Overview (`questions: 3000`, `centres: 500`, `papers: 0`, `decisions: 0`), and Question bank (100 rows rendered) all passed with 0 console/network errors after fixing the `127.0.0.1:5173` CORS origin in `backend/src/server.ts`.

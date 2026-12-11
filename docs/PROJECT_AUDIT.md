# ZeroLeak (GHOST PAPER) — Project Audit

**Audit Date:** 2026-12-10  
**Workspace:** `c:\Users\Lenovo\OneDrive\Desktop\VertechX`  
**Authoritative Requirements:** `docs/checklist.md`, `docs/api.md`, `docs/security.md` (derived from `VertechX14_problem statement.pptx` and architecture brief), alongside the VertechX 14 Master Prompt.

## Executive Summary

The repository already contains a remarkably cohesive, security-conscious implementation of **ZeroLeak** (implementing the GHOST PAPER brief) using **React 18 + TypeScript + Vite 6** on the frontend and **Express 4 + TypeScript (`tsx`) + PostgreSQL (`pg`)** on the backend.

### Authoritative Brief vs. Master Prompt Discrepancies
Per instruction, existing problem-statement documents (`docs/checklist.md`) take precedence over generic prompt defaults:
1. **Difficulty Scale & Fairness Metric:** The official brief specifies **Rasch item difficulty** in `[-3, +3]` (rather than `1.0–5.0`) and evaluates both mean difficulty spread (`≤ 0.15`) and Rasch expected score spread (`≤ 0.50`) at ability levels `[-1, 0, +1]` (`shared/config.ts`).
2. **Database Client:** The project connects directly to PostgreSQL via `pg` (`backend/db.ts`) using the private `zeroleak` schema with RLS enabled and no public/client policies, rather than exposing `@supabase/supabase-js` to the application layer.
3. **API Contract:** Endpoints are mounted under `/api` (e.g., `/api/login`, `/api/questions`, `/api/generate`, `/api/vote`, `/api/retrieve`, `/api/bundle`, `/api/investigate`, `/api/audit`) returning direct JSON payloads with `{ error }` on failure (`docs/api.md`), rather than `{ success, data }` wrappers.
4. **Repository Structure:** The codebase uses a lean, flat modular layout (`backend/engine.ts`, `backend/gate.ts`, `backend/offline.ts`, `backend/src/routes/*.ts`, `frontend/src/pages/Workspace.tsx`) rather than nested `modules/` or `adapters/` folders.

---

## Feature-by-Feature Audit

### 1. Database Schema & Full-Scale Seeding
- **Expected functionality:** `zeroleak` schema with users, topics, centres, questions, versions, examinations, papers, paper_questions, votes, reports, and audit tables; seeded with 40 setters, 75 questions/setter (3,000 total across 10 topics), 5 trustees, 500 centres (400 online, 100 offline), 1 admin, 1 investigator.
- **Existing implementation:** Implemented in `database/migrations/001.sql`, `database/setup.ts`, `database/seed-data.ts`. RLS enabled on all tables; `revoke all on schema zeroleak from public`.
- **Relevant file paths:** `database/migrations/001.sql`, `database/setup.ts`, `database/seed-data.ts`, `shared/config.ts`
- **Verification performed:** Live PostgreSQL query verified `users: 547`, `questions: 3000`, `centres: 500`, `exams: 0`, `papers: 0`, `votes: 0`, `audit: 4`. `backend/tests/engine.test.ts` verified deterministic fixture invariants.
- **Current status:** `IMPLEMENTED_AND_VERIFIED`
- **Security concerns:** Schema owner connection string must remain server-side in `.env`.
- **Missing functionality:** None for core brief.
- **Required corrective action:** Preserve existing implementation.

### 2. Authentication & Role-Based Access Control
- **Expected functionality:** Five roles (`admin`, `setter`, `trustee`, `centre`, `investigator`), password hashing, JWT auth, session revocation on logout, strict role checks.
- **Existing implementation:** `scrypt` with 16-byte random salt + `timingSafeEqual` (`backend/db.ts`); HS256 JWT with 1h expiry + per-user `session` counter (`backend/src/http.ts`, `backend/src/routes/auth.ts`); rate limiting (`15/min` on `/login`, `180/min` global); `helmet`, `cors`, `Cache-Control: no-store`.
- **Relevant file paths:** `backend/db.ts`, `backend/src/http.ts`, `backend/src/routes/auth.ts`, `backend/src/server.ts`
- **Verification performed:** `POST /api/login` tested live against `http://localhost:4000/api/login` with `admin` credentials (returned 200 + JWT). Code inspection confirmed role checks on every route.
- **Current status:** `IMPLEMENTED_AND_VERIFIED`
- **Security concerns:** `jwt.verify` validates signature and expiry; `issuer`/`audience` claims are not set (low risk for single-service JWT, acceptable for prototype).
- **Missing functionality:** `GET /api/health` endpoint for operational health & DB connectivity check.
- **Required corrective action:** Add `GET /api/health` without exposing secrets.

### 3. Question Bank & Setter Isolation
- **Expected functionality:** Setters submit/edit own questions (up to 75 quota), version history preserved on edit, frozen once assigned to a paper, admin approves pending questions.
- **Existing implementation:** `GET /api/questions` scopes setters to `u.id`; `POST /api/questions` uses advisory lock per setter, checks quota `C.perSetter`, blocks edits if in `paper_questions`, logs old version in `versions`, sets `status='pending'`; `POST /api/approve` transitions `pending` to `approved`.
- **Relevant file paths:** `backend/src/routes/questions.ts`, `backend/src/routes/directory.ts`
- **Verification performed:** Code inspection + `backend/tests/journey.mjs` assertions reviewed.
- **Current status:** `IMPLEMENTED_AND_VERIFIED`
- **Security concerns:** None observed; parameterized SQL and Zod `.strict()` schemas used throughout.
- **Missing functionality:** None.
- **Required corrective action:** Preserve existing implementation.

### 4. Adaptive Paper Generation Engine & Fairness Validation
- **Expected functionality:** Generate 500 distinct papers × 90 questions (9 per topic, ≤ 6 per setter), mean difficulty spread ≤ 0.15, Rasch expected score spread ≤ 0.5 at abilities `[-1, 0, +1]`, atomic DB persistence with immutable snapshots and assignment MACs.
- **Existing implementation:** `generate()` in `backend/engine.ts` uses HMAC-SHA256 deterministic sampling across 9 difficulty strata per topic, enforces setter cap, uniqueness key, and Rasch + mean spread limits. `POST /api/generate` verifies bank integrity hashes, persists `examinations`, `papers` (with `snapshot`, `hash`, `assignment_mac`), and `paper_questions` in one transaction.
- **Relevant file paths:** `backend/engine.ts`, `backend/src/routes/generation.ts`, `shared/config.ts`
- **Verification performed:** `npm test` (`backend/tests/engine.test.ts` test 1) passed all 500-paper constraint and Rasch checks in ~343ms.
- **Current status:** `IMPLEMENTED_AND_VERIFIED`
- **Security concerns:** None; generation uses `pg_advisory_xact_lock(8000)` and `lock table questions in share mode`.
- **Missing functionality:** Fairness Studio currently displays spread table on Generation page (`Results.tsx`); could be enhanced with clear pass/fail badges and explanation of Rasch approximation.
- **Required corrective action:** Enhance `Results.tsx` fairness display with pass/fail indicators while keeping existing API contract.

### 5. Multi-Authority Release Gate
- **Expected functionality:** 3-of-5 distinct trustee approvals, veto on rejection, server-side `release_time` enforcement.
- **Existing implementation:** `mayRelease()` in `backend/gate.ts`; `GET /api/release` and `POST /api/vote` in `backend/src/routes/release.ts` backed by composite PK `(exam, trustee)` in `votes`.
- **Relevant file paths:** `backend/gate.ts`, `backend/src/routes/release.ts`
- **Verification performed:** `backend/tests/gate.test.ts` passed all quorum, veto, and time-gate assertions.
- **Current status:** `IMPLEMENTED_AND_VERIFIED`
- **Security concerns:** Server UTC clock is trusted; no client time accepted.
- **Missing functionality:** Live countdown / quorum status polish on the Release desk UI.
- **Required corrective action:** Add clear release eligibility & countdown display in frontend Release desk.

### 6. Online & Offline Centre Distribution + ≤200-Byte Token
- **Expected functionality:** 400 online centres retrieve JSON paper (without answer keys) after release gate + credential + MAC check; 100 offline centres pre-download AES-256-GCM encrypted HTML portal, then unlock offline using a ≤200-byte Ed25519-signed token.
- **Existing implementation:** `backend/offline.ts` (`pack`, `issue`, `unlock`), `backend/src/routes/centres.ts` (`/assignment`, `/bundle`, `/retrieve`), `frontend/offline-template.html` (Web Crypto `Ed25519` + `AES-GCM` + `SHA-256`). Token is 109 binary bytes = **146 UTF-8 base64url bytes**.
- **Relevant file paths:** `backend/offline.ts`, `backend/src/routes/centres.ts`, `frontend/offline-template.html`, `scripts/credential.mjs`
- **Verification performed:** `backend/tests/engine.test.ts` (test 2) and `backend/tests/portal.test.ts` (test 7) passed, verifying 146-byte token, expiry, tampering, wrong-centre rejection, and zero-network Web Crypto unlock.
- **Current status:** `IMPLEMENTED_AND_VERIFIED`
- **Security concerns:** Properly documented in `docs/security.md` (workstation clock is simulated local clock; token is a confidential bearer secret).
- **Missing functionality:** Frontend does not display measured token byte length (`146 / 200 bytes`); `offline-template.html` lacks a Print button.
- **Required corrective action:** Display actual UTF-8 byte count for issued tokens in `Results.tsx` and add a Print button in `offline-template.html`.

### 7. Audit Chain & Assignment Integrity Verification
- **Expected functionality:** Chained HMAC-SHA256 audit log; verification of paper assignment MACs, snapshot hashes, and audit chain consistency.
- **Existing implementation:** `audit()` in `backend/db.ts` chains `previous` hash + `actor` + `event` + `detail` with `AUDIT_KEY` under advisory lock `9100`. `GET /api/audit` returns latest 200 entries.
- **Relevant file paths:** `backend/db.ts`, `backend/src/routes/audit.ts`, `backend/gate.ts`
- **Verification performed:** Code inspection and live DB (`audit: 4`).
- **Current status:** `PARTIALLY_IMPLEMENTED`
- **Security concerns:** Per `docs/security.md`, tail truncation requires external checkpointing.
- **Missing functionality:** No admin endpoint or UI control to run full verification across all 500 `papers` (`assignment_mac` + `snapshot` SHA-256) and the `audit` HMAC chain.
- **Required corrective action:** Add `POST /api/audit/verify` (admin-only) and a "Verify integrity" button on the Activity page.

### 8. Leak Intelligence Engine
- **Expected functionality:** Analyze 20–90 leaked question lines (exact, edited, mixed-source, fabricated), match against bank, rank candidate papers via greedy set cover (up to 3 sources), report uncertainty and limitations.
- **Existing implementation:** `investigate()` in `backend/engine.ts`; `POST /api/investigate` and `GET /api/reports` in `backend/src/routes/investigations.ts`.
- **Relevant file paths:** `backend/engine.ts`, `backend/src/routes/investigations.ts`, `frontend/src/components/Results.tsx`
- **Verification performed:** `backend/tests/engine.test.ts` (test 3) passed for exact, edited, mixed-source, and fabricated lines.
- **Current status:** `IMPLEMENTED_AND_VERIFIED`
- **Security concerns:** None; `investigate` does not expose answer keys.
- **Missing functionality:** None for core brief.
- **Required corrective action:** Preserve existing implementation.

### 9. Frontend Experience & Build
- **Expected functionality:** Landing page + role-based workspace for all 5 roles, clean cybersecurity UI, production build.
- **Existing implementation:** `frontend/index.html`, `frontend/workspace.html`, `frontend/src/pages/Workspace.tsx`, `frontend/src/components/Results.tsx`, `frontend/style.css`, `frontend/home.css`.
- **Relevant file paths:** `frontend/`
- **Verification performed:** `npm run build` (`tsc --noEmit && vite build frontend`) succeeded in 820ms.
- **Current status:** `IMPLEMENTED_AND_VERIFIED`
- **Security concerns:** JWT stored in `sessionStorage` (cleared on tab close / sign out).
- **Missing functionality:** Byte-size indicator on offline token, fairness pass/fail badges, audit/integrity verify button, print button in offline portal.
- **Required corrective action:** Apply targeted UI polish without altering working flows.

### 10. Documentation & End-to-End Verification
- **Expected functionality:** Complete architecture, API contract, OpenAPI spec, security review, test/performance reports, demo script, judges pitch.
- **Existing implementation:** `README.md`, `docs/api.md`, `docs/checklist.md`, `docs/security.md`.
- **Relevant file paths:** `docs/`, `README.md`
- **Verification performed:** Read all existing docs.
- **Current status:** `PARTIALLY_IMPLEMENTED`
- **Missing functionality:** `docs/ARCHITECTURE.md`, `docs/API_CONTRACT.md`, `docs/openapi.yaml`, `docs/SECURITY_REVIEW.md`, `docs/SECURITY_HANDOFF.md`, `docs/TEST_REPORT.md`, `docs/PERFORMANCE_REPORT.md`, `docs/DEMO_SCRIPT.md`, `docs/JUDGES_PITCH.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/FINAL_DELIVERY_REPORT.md`.
- **Required corrective action:** Author all documentation grounded strictly in verified files and measured outputs.

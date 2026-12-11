# ZeroLeak (GHOST PAPER) — Defensive Security Review

**Review Date:** 2026-12-10  
**Scope:** Local ZeroLeak codebase (`backend/`, `frontend/`, `database/`, `scripts/`).  
**Important Note:** Passing tests and code review do not prove a system is unhackable. See `docs/security.md` for explicit prototype threat-model boundaries.

---

## 1. Verified Security Controls

| Control | Implementation & Evidence | Status |
|---|---|---|
| **Password Hashing** | `scryptSync` with 16-byte random salt + `timingSafeEqual` (`backend/db.ts:7-8`) | `VERIFIED` |
| **Session & JWT Auth** | HS256 JWT (1h expiry) + per-user `session` counter in DB incremented on `/logout` and password update (`backend/src/http.ts:23-31`, `backend/src/routes/auth.ts:8-10`) | `VERIFIED` |
| **Role-Based Access Control** | Every route declares allowed roles (`admin`, `setter`, `trustee`, `centre`, `investigator`) enforced server-side in `route()` (`backend/src/http.ts:15-34`) | `VERIFIED` |
| **Centre Second Credential** | Independent HMAC-derived credential stored as SHA-256 digest, verified with `timingSafeEqual` (`backend/gate.ts:4-8`, `scripts/credential.mjs`) | `VERIFIED` |
| **Assignment Binding MAC** | HMAC-SHA256 over `['assignment-v1', centre, id, hash, releaseTime]` checked before bundle/paper release (`backend/gate.ts:3`, `backend/src/routes/centres.ts:16`) | `VERIFIED` |
| **Offline Bundle Encryption** | AES-256-GCM with random 12-byte IV, auth tag, and SHA-256 plaintext digest (`backend/offline.ts:5-7`, `frontend/offline-template.html`) | `VERIFIED` |
| **Offline Token Authenticity** | 109-byte binary / 146-byte base64url token signed with Ed25519 (`backend/offline.ts:6-7`, `backend/tests/portal.test.ts`) | `VERIFIED` |
| **Chained Audit Log** | HMAC-SHA256 chaining `(previous, actor, event, detail)` under advisory lock `9100` (`backend/db.ts:10`), verifiable via `POST /api/audit/verify` | `VERIFIED` |
| **SQL Injection & Validation** | Parameterized queries (`$1, $2...`) everywhere + strict Zod schemas (`z.object(...).strict()`) (`backend/src/routes/*.ts`) | `VERIFIED` |
| **HTTP Hardening** | `helmet()`, `cors({ origin })`, `express.json({ limit: '180kb' })`, `rateLimit` (`15/min` on `/login`, `180/min` global), `Cache-Control: no-store` (`backend/src/server.ts:19`) | `VERIFIED` |
| **Database Isolation** | Private `zeroleak` schema with RLS enabled on all tables and `revoke all on schema zeroleak from public` (`database/migrations/001.sql:16-17`) | `VERIFIED` |

---

## 2. Findings & Remediation Status

### Finding 1 — Missing Operational Health Endpoint (Low)
- **Affected component:** `backend/src/routes/overview.ts`
- **Evidence:** No `/api/health` endpoint existed to verify API and PostgreSQL readiness without admin auth.
- **Correction:** Added `GET /api/health` running `select 1` and returning `{ status: 'ok', database: 'connected', timestamp }` without exposing configuration or secrets.
- **Status:** `RESOLVED_AND_VERIFIED`

### Finding 2 — No Automated Full-Batch Integrity Verification Endpoint (Medium)
- **Affected component:** `backend/src/routes/audit.ts`, `frontend/src/pages/Workspace.tsx`
- **Evidence:** `assignment_mac` was only verified per-centre at retrieval time; no endpoint verified all 500 `papers` and the entire `audit` HMAC chain on demand.
- **Correction:** Added `POST /api/audit/verify` (admin-only) and UI button on the Activity page to verify all paper snapshot hashes, assignment MACs, and the full audit HMAC chain.
- **Status:** `RESOLVED_AND_VERIFIED`

### Finding 3 — JWT Issuer/Audience Claims Not Enforced (Informational)
- **Affected component:** `backend/src/routes/auth.ts`, `backend/src/http.ts`
- **Evidence:** `jwt.sign` sets `subject`, `expiresIn: '1h'`, `algorithm: 'HS256'`, but omits `issuer` and `audience`.
- **Risk:** Low in single-service deployment with dedicated `JWT_KEY`; recommended if tokens are ever shared across services.
- **Status:** `DOCUMENTED`

### Finding 4 — Prototype Threat-Model Boundaries (Informational / Design)
- **Affected component:** System-wide (`docs/security.md`)
- **Details:**
  - **Trusted Server Clock & DB Owner:** Release time uses server UTC; database owner and API process are trusted.
  - **Application-Level Quorum:** 3-of-5 trustee voting is enforced in application/DB logic, not threshold cryptography (Shamir's Secret Sharing).
  - **Offline Workstation Trust:** The standalone offline HTML portal trusts the local browser clock and pre-staged Ed25519 SPKI key; it does not provide hardware isolation or offline replay prevention.
  - **Audit Tail Truncation:** HMAC chaining detects in-place edits/deletions, but tail truncation requires an external checkpoint.
  - **Transport Security:** Local dev binds to `127.0.0.1` over HTTP; HTTPS termination is required in production.
- **Status:** `DOCUMENTED`

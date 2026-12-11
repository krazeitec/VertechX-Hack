# ZeroLeak (GHOST PAPER) — Implementation Status

| Module | Status | Evidence |
|---|---|---|
| PostgreSQL Schema & RLS (`zeroleak`) | `IMPLEMENTED_AND_VERIFIED` | `database/migrations/001.sql`, live DB (`users: 547`, `questions: 3000`, `centres: 500`) |
| Auth, `scrypt`, JWT & Session Revocation | `IMPLEMENTED_AND_VERIFIED` | `backend/db.ts`, `backend/src/http.ts`, `backend/src/routes/auth.ts`, live `POST /api/login` |
| Question Bank, Versioning & Freeze | `IMPLEMENTED_AND_VERIFIED` | `backend/src/routes/questions.ts`, browser Question bank test |
| Adaptive 500-Paper Generation & Rasch Fairness | `IMPLEMENTED_AND_VERIFIED` | `backend/engine.ts`, `backend/tests/engine.test.ts` |
| 3-of-5 Trustee Release Gate & Assignment MAC | `IMPLEMENTED_AND_VERIFIED` | `backend/gate.ts`, `backend/tests/gate.test.ts` |
| Online & Offline Distribution + 146-Byte Token | `IMPLEMENTED_AND_VERIFIED` | `backend/offline.ts`, `frontend/offline-template.html`, `backend/tests/portal.test.ts` |
| Chained HMAC Audit + Integrity Verification | `IMPLEMENTED_AND_VERIFIED` | `backend/db.ts`, `backend/src/routes/audit.ts`, live `POST /api/audit/verify` |
| Leak Intelligence Engine & Uncertainty | `IMPLEMENTED_AND_VERIFIED` | `backend/engine.ts`, `backend/src/routes/investigations.ts`, `backend/tests/engine.test.ts` |
| Health Endpoint (`/api/health`) | `IMPLEMENTED_AND_VERIFIED` | `backend/src/routes/overview.ts`, live `GET /api/health` |
| Frontend Build & CORS Support | `IMPLEMENTED_AND_VERIFIED` | `npm run build`, `backend/src/server.ts`, live browser verification |

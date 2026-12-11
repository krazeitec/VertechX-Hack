# ZeroLeak (GHOST PAPER) — API Contract

**Base URL:** `http://localhost:4000/api`  
**Auth:** `Authorization: Bearer <JWT>` (HS256, 1h expiry, per-user session counter)  
**Errors:** `{ "error": "Human-readable message" }` with HTTP `400` (validation), `401` (auth/session), `403` (RBAC/gate/credential), `404` (not found), `409` (conflict/integrity), `422` (infeasible generation / FK).

---

## Endpoints

| Method & Path | Roles | Request Body / Query | Success Response |
|---|---|---|---|
| `GET /api/health` | Public | — | `{ status: "ok", database: "connected", timestamp }` |
| `POST /api/login` | Public | `{ username, password }` | `{ token, user: { name, role } }` |
| `GET /api/me` | All authenticated | — | `{ name, role }` |
| `POST /api/logout` | All authenticated | `{}` | `{ signedOut: true }` |
| `GET /api/overview` | `admin` | — | `{ questions, centres, papers, decisions }` |
| `GET /api/directory` | `admin` | — | `[{ id, name, role, centre, mode }]` |
| `POST /api/directory` | `admin` | `{ id?, name, password, role? }` | `{ name }` |
| `GET /api/topics` | `admin`, `setter` | — | `[{ id, name }]` |
| `POST /api/topics` | `admin` | `{ id, name }` | `{ id, name }` |
| `GET /api/questions` | `admin`, `setter` | `?q=&topic=&setter=&difficulty=&page=` | `[{ id, text, topic, difficulty, setter, status }]` (max 100/page; setter scoped to own ID) |
| `POST /api/questions` | `setter` | `{ id?, text, topic, difficulty, options[], answer }` | `{ status: "pending" }` |
| `POST /api/approve` | `admin` | `{ id }` | `{ status: "approved" }` |
| `POST /api/generate` | `admin` | `{ release_time }` (UTC ISO) | `{ papers: 500, spread: [mean, s-1, s0, s+1] }` |
| `GET /api/generation` | `admin` | — | `[{ id, release_time, spread }]` |
| `GET /api/preview` | `admin` | `?id=<paperId>` | `[{ id, text, options }]` (no answer key) |
| `GET /api/release` | `admin`, `trustee` | — | `[{ id, release_time, approvals, rejections }]` |
| `POST /api/vote` | `trustee` | `{ decision: "approve" \| "reject" }` | `{ decision }` |
| `GET /api/assignment` | `centre` | — | `{ paper, centre, mode, release_time }` or `{ status }` |
| `POST /api/bundle` | `centre` (offline) | `{ credential }` | `{ id, centre, hash, iv, data, tag, publicKey }` |
| `POST /api/retrieve` | `centre` | `{ credential }` | Online: `[{ id, text, options }]`; Offline: `{ token }` (146 B) |
| `POST /api/investigate` | `investigator` | `{ lines: string[] }` (20–90 lines) | `{ sources, matches, uncertainty }` |
| `GET /api/reports` | `investigator` | — | `[{ id, at, result }]` |
| `GET /api/audit` | `admin` | — | `[{ id, actor, event, detail, at, previous, hash }]` (latest 200) |
| `POST /api/audit/verify` | `admin` | `{}` | `{ papersChecked, papersValid, papersInvalid, affectedCentres, auditChecked, auditValid, brokenAuditIds, durationMs }` |

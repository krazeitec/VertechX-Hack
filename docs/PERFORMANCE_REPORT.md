# ZeroLeak (GHOST PAPER) — Performance Report

**Date:** 2026-12-10  
**Environment:** Windows, Node.js v22.15.1, remote Supabase PostgreSQL, Vite 6.4.6.

---

## Measured Metrics

| Operation | Target | Measured Value | Notes |
|---|---|---|---|
| **500-Paper Generation (Compute)** | < 30 s | **388.08 ms** (including test assertions) | Measured in `backend/tests/engine.test.ts` (`generate(bank, 'test')` × 2 runs + assertions) |
| **Offline Token Size** | ≤ 200 UTF-8 bytes | **146 UTF-8 bytes** (109 binary bytes base64url) | Measured in `backend/tests/engine.test.ts` |
| **Web Crypto Offline Unlock** | < 1 s | **26.51 ms** (including valid + invalid checks) | Measured in `backend/tests/portal.test.ts` |
| **Leak Analysis (20-line test)** | < 3 s | **2.25 ms** | Measured in `backend/tests/engine.test.ts` |
| **Integrity Verification (`POST /api/audit/verify`)** | < 5 s | **1,516 ms** | Measured live against remote Supabase PostgreSQL (`auditChecked: 6`, `papersChecked: 0`) |
| **Production Build (`tsc + vite`)** | — | **905 ms** | 33 modules, `workspace.js` 155.85 kB (50.89 kB gzip) |

# ZeroLeak (GHOST PAPER) — Live Demo Script

## Prerequisites
- Backend running (`npm.cmd run backend`) on `http://localhost:4000`
- Frontend running (`npm.cmd run frontend`) on `http://127.0.0.1:5173`
- Seeded PostgreSQL database (`users: 547`, `questions: 3000`, `centres: 500`)
- Synthetic password from `.env` (`DEMO_PASSWORD`): `<DEMO_PASSWORD>`

---

## Step-by-Step Demo Sequence

1. **Landing & Login (`http://127.0.0.1:5173/`)**
   - Show GHOST PAPER / ZeroLeak landing page explaining **Prevent. Contain. Trace.**
   - Click **Enter workspace** → sign in as `admin` / `<DEMO_PASSWORD>`.
2. **Admin Overview & Question Bank**
   - Show **Overview**: `questions: 3000`, `centres: 500`, `papers: 0`, `decisions: 0`.
   - Open **Question bank**: demonstrate search/filter across the 3,000-question bank.
3. **Generate 500 Unique Balanced Papers (Fairness Studio)**
   - Open **Generation**, set `release_time` ~2 minutes ahead (local time), click **Generate papers**.
   - Show **Fairness validation** table: 500 papers, mean difficulty spread `≤ 0.15`, Rasch expected score spreads at `-1, 0, +1` `≤ 0.50` (all `PASS`).
   - Preview a paper by ID (`1`) — note answer keys are stripped.
4. **Offline Pre-Staging (Before Release)**
   - Generate offline centre 401's independent credential locally:
     ```powershell
     node --env-file=.env scripts/credential.mjs 401
     ```
   - Sign in as `centre401` / `<DEMO_PASSWORD>`.
   - In **Centre portal**, enter the credential under **Prepare offline package** → downloads `ZeroLeak-centre-401.html` (AES-256-GCM encrypted bundle + Ed25519 public key, **no unlock key**).
5. **Attempt Premature Retrieval (Denied)**
   - Try **Retrieve assigned material** as `centre401` (or `centre1` with `scripts/credential.mjs 1`) → rejected with `403 Release gate is closed`.
6. **Multi-Authority 3-of-5 Trustee Release Gate**
   - Sign in as `trustee1`, `trustee2`, `trustee3` (in separate sessions/tabs) → **Release desk** → submit `approve`.
   - Confirm duplicate voting by the same trustee is blocked (`409`).
   - Wait for `release_time` to pass.
7. **Online Retrieval & 146-Byte Offline Token**
   - As `centre1`: **Retrieve assigned material** → receives 90-question JSON paper (no answer keys).
   - As `centre401`: **Retrieve assigned material** → receives **146-byte** base64url Ed25519-signed token (`146 / 200 UTF-8 bytes`).
   - Open `ZeroLeak-centre-401.html` directly from disk (`file://`) with **no network**, paste the 146-byte token, click **Verify and open paper** → Web Crypto verifies Ed25519 signature, decrypts AES-256-GCM, verifies SHA-256 hash, and renders the 90 questions + **Print paper** button.
8. **Leak Intelligence Engine**
   - Sign in as `investigator` / `<DEMO_PASSWORD>`.
   - Paste 20–90 leaked question lines (mixing questions from 2–3 papers, editing words, and adding fabricated decoys).
   - Click **Analyse questions** → inspect candidate paper rankings, similarity scores, alternative IDs, and the explicit uncertainty statement.
9. **Audit Chain & Integrity Verification**
   - Sign in as `admin`, open **Activity**, inspect the HMAC-chained audit log, and click **Verify assignments & audit chain** → verifies all 500 paper snapshots, assignment MACs, and the entire audit HMAC chain.

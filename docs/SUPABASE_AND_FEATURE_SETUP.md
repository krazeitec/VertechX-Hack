# ZeroLeak (GHOST PAPER) — Feature, Backend, Database & Supabase Auth Guide

## 1. Main Important Features (How the Platform Works)

1. **Question Bank & Setter Isolation (`setter1`–`setter40`, `admin`)**
   - 40 setters contribute 75 questions each = **3,000 questions** across **10 topics**.
   - Every edit creates an immutable record in `zeroleak.versions` and resets status to `pending` for admin approval.
   - Once a question is assigned to a paper (`paper_questions`), edits are blocked (`409 Assigned question is frozen`).

2. **Adaptive 500-Paper Generation & Rasch Fairness (`backend/engine.ts`)**
   - Generates **500 distinct 90-question papers** (9 per topic, max 6 from any setter) using deterministic HMAC-DRBG sampling.
   - Enforces mean Rasch difficulty spread `<= 0.15` and expected score spread `<= 0.50` across abilities `[-1, 0, +1]`.
   - Stores immutable JSON snapshots + SHA-256 hash + HMAC-SHA256 `assignment_mac` atomically.

3. **3-of-5 Multi-Authority Release Gate (`backend/gate.ts`)**
   - Requires **3 distinct trustee approvals** (`trustee1`–`trustee5`), **0 rejections** (any rejection vetoes release), and **server UTC `release_time`**.
   - Duplicate votes by the same trustee are blocked by composite primary key `(exam, trustee)`.

4. **Online & Offline Centre Distribution (`backend/offline.ts`, `frontend/offline-template.html`)**
   - **400 Online Centres (`centre1`–`centre400`):** Retrieve their 90-question JSON paper (answer keys stripped) via authenticated API after gate opens + independent centre credential check.
   - **100 Offline Centres (`centre401`–`centre500`):** Pre-download an **AES-256-GCM encrypted HTML portal** containing the Ed25519 public verification key (no unlock key). At release time, the server issues a **146-byte Ed25519-signed token** (`<= 200` UTF-8 bytes), which unlocks the paper locally in the browser via **Web Crypto** with **zero network calls**.

5. **HMAC-Chained Audit Log & Integrity Verification (`backend/db.ts`, `POST /api/audit/verify`)**
   - Every action is chained with `HMAC-SHA256(previous, actor, event, detail)`.
   - Admins can verify all 500 paper snapshots, assignment MACs, and the full audit chain in one click.

6. **Leak Intelligence Engine (`backend/engine.ts`, `investigator`)**
   - Analyzes 20–90 leaked question lines using normalized text equality + token-set Dice similarity and greedy set cover to rank up to 3 candidate source papers, with explicit uncertainty reporting.

---

## 2. Step-by-Step Setup Guide (Database + Supabase Auth + App)

### Step 1: Prepare the Database Schema in Supabase
1. Open your **Supabase Dashboard** → **SQL Editor**.
2. Copy the contents of `database/supabase_ready_schema.sql` and run it.
   - If you already ran `npm run setup`, your `zeroleak` tables and 3,000 questions are already in place! You only need to run:
     ```sql
     alter table zeroleak.users
       add column if not exists auth_id uuid unique references auth.users(id) on delete set null,
       add column if not exists email text unique;
     ```

### Step 2: Gather Your Supabase Credentials (Required for Supabase Auth)
In **Supabase Dashboard** → **Project Settings** → **API**, copy:
1. **Project URL** (`SUPABASE_URL`)
2. **anon public key** (`SUPABASE_ANON_KEY`)
3. **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`) — *server-side only, never expose to the browser*

### Step 3: Configure `.env`
Add those 3 values to your root `.env` (alongside your existing `DATABASE_URL` and crypto keys):
```env
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

### Step 4: Seed / Sync Users & Start the App
```powershell
npm.cmd install
npm.cmd run backend
npm.cmd run frontend
```
Open `http://127.0.0.1:5173/`.

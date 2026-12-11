# ZeroLeak (GHOST PAPER) — System Architecture

**Product:** ZeroLeak — GHOST PAPER (Intelligent Examination Security & Leak Attribution Platform)  
**Tagline:** Prevent. Contain. Trace.

## 1. High-Level Full-Stack Architecture

```mermaid
flowchart TB
    subgraph Client["Layer 1: Frontend Presentation (React 18 + TypeScript + Vite 6)"]
        LP["Landing Page (index.html)"]
        WS["Role Workspace (workspace.html)"]
        OP["Standalone Offline Portal (ZeroLeak-centre-N.html)"]
    end

    subgraph API["Layer 2: Express 4 API & Access Control (127.0.0.1:4000/api)"]
        MW["Helmet · CORS · Rate Limit · No-Store · Zod"]
        AUTH["HS256 JWT + Per-User Session Counter + RBAC"]
    end

    subgraph Core["Layer 3 & 4: Business Logic & Cryptography"]
        ENG["Paper Generation & Leak Intelligence (engine.ts)"]
        GATE["Release Gate & Assignment MAC (gate.ts)"]
        OFF["AES-256-GCM + Ed25519 Offline Engine (offline.ts)"]
        AUD["Chained HMAC-SHA256 Audit Logger (db.ts)"]
    end

    subgraph DB["Layer 5: PostgreSQL (zeroleak schema, RLS enabled)"]
        TABLES["users · topics · centres · questions · versions\nexaminations · papers · paper_questions · votes · reports · audit"]
    end

    LP --> WS
    WS -->|"HTTPS/REST + Bearer JWT"| MW
    MW --> AUTH --> ENG & GATE & OFF & AUD
    ENG & GATE & OFF & AUD -->|"pg Pool + Transactional search_path"| TABLES
    OFF -.->|"Pre-staged Encrypted HTML + SPKI Key"| OP
    OFF -.->|"146-byte Ed25519 Release Token (≤200 B)"| OP
```

---

## 2. Examination Lifecycle

```mermaid
flowchart LR
    S["40 Setters\n(75 Qs each = 3,000 Qs)"] -->|"Submit & Version"| A["Admin Review\n(Approve Pending Qs)"]
    A -->|"Deterministic HMAC-DRBG"| G["Adaptive Generation\n(500 Unique Papers × 90 Qs)"]
    G -->|"Immutable Snapshots + MAC"| R["Release Gate\n(3-of-5 Trustees + UTC Time)"]
    R -->|"400 Online Centres"| ON["Authenticated JSON Retrieval\n(No Answer Keys)"]
    R -->|"100 Offline Centres"| OFF["146-Byte Ed25519 Token\n(Local Web Crypto Unlock)"]
    ON & OFF -->|"Suspected Leak"| L["Leak Intelligence Engine\n(20–90 Lines → Top 3 Sources + Uncertainty)"]
```

---

## 3. Multi-Authority Release Gate

```mermaid
sequenceDiagram
    participant T1 as Trustee 1..5
    participant API as Express API (/api/vote)
    participant DB as PostgreSQL (votes)
    participant C as Centre (/api/retrieve)

    T1->>API: POST /api/vote { decision: "approve" | "reject" }
    API->>DB: INSERT INTO votes(exam=1, trustee, decision)
    Note over DB: Composite PK (exam, trustee) prevents duplicate voting

    C->>API: POST /api/retrieve { credential }
    API->>API: Verify centre credential (SHA-256 + timingSafeEqual)
    API->>API: Verify assignment_mac (HMAC-SHA256)
    API->>DB: Count approvals & rejections + check release_time
    alt approvals >= 3 AND rejections == 0 AND now >= release_time
        API-->>C: Online JSON snapshot OR 146-byte Ed25519 offline token
    else Gate Closed / Vetoed / Early
        API-->>C: 403 Release gate is closed
    end
```

---

## 4. Online vs. Offline Distribution Workflows

### Online Centres (400 Centres)
1. Paper remains on the central server until release gate opens.
2. Centre authenticates with JWT + independent hashed second credential (`CENTRE_SECRET` HMAC).
3. Server verifies assignment MAC, 3-of-5 trustee approvals, zero vetoes, and UTC release time.
4. Server returns 90-question snapshot (answer keys stripped) and records `paper released` in the HMAC audit chain.

### Offline Centres (100 Centres)
1. **Before Exam (`POST /api/bundle`):** Server encrypts the 90-question snapshot with AES-256-GCM (random 12-byte IV, per-centre/paper/hash derived key) and embeds the bundle + Ed25519 SPKI public key into a standalone HTML file (`ZeroLeak-centre-N.html`). **No unlock key is included.**
2. **At Release (`POST /api/retrieve`):** After gate checks pass, server issues a 109-byte binary payload encoded as **146 UTF-8 base64url bytes** (`<= 200` byte limit) containing:
   - Version (`1 B`) + Centre ID (`2 B`) + Paper ID (`2 B`) + Valid-From (`4 B`) + Valid-Until (`4 B`) + AES-256 Key (`32 B`) + Ed25519 Signature (`64 B`).
3. **Offline Workstation:** Centre opens the pre-staged HTML file in a browser with **zero network access**, pastes the 146-byte token, and Web Crypto verifies the Ed25519 signature, decrypts AES-GCM, and checks the SHA-256 snapshot digest.

---

## 5. Leak Intelligence Pipeline

```mermaid
flowchart LR
    IN["20–90 Suspected Leak Lines"] --> NORM["Unicode NFKC + Lowercase + Alphanumeric Norm"]
    NORM --> MATCH["Exact / Normalized Match & Token-Set Dice Similarity"]
    MATCH --> BAND["Ambiguity Band (< 0.02 gap) & Threshold (≥ 0.74)"]
    BAND --> COVER["Greedy Set Cover (Up to 3 Candidate Papers, ≥ 2 Matches)"]
    COVER --> OUT["Matches + Candidate Papers + Explicit Uncertainty Statement"]
```

# ZeroLeak (GHOST PAPER) — Three-Minute Judges' Pitch

**0:00–0:30 — Problem Understanding**  
Good afternoon, respected judges.  
Imagine lakhs of students preparing for an examination for months, only for a single paper leak to invalidate their effort. The real problem is not simply protecting a PDF file—it is centralized distribution, premature access, insecure offline delivery, and the difficulty of tracing partial or altered leaks back to their source.

**0:30–1:10 — Implementation Flow & Fairness**  
To address this, we present **ZeroLeak**, implementing the **GHOST PAPER** architecture: **Prevent. Contain. Trace.**  
Our workflow begins with **40 question setters** contributing **3,000 approved questions** across **10 topics**. A deterministic constraint-based generation engine creates **500 distinct 90-question papers**—9 questions per topic, at most 6 from any setter—while bounding mean Rasch difficulty spread within **0.15** and expected score spread across ability levels `[-1, 0, +1]` within **0.50**. Uniqueness never comes at the cost of fairness.

**1:10–2:00 — Security Architecture & Offline Distribution**  
Our release gate enforces **3-of-5 distinct trustee approvals**, zero vetoes, a **server-side UTC release time**, and an independent **centre release credential** plus **HMAC assignment MAC**.  
For our **400 online centres**, papers stay on the central server until release and are delivered without answer keys.  
For our **100 offline centres**, we pre-distribute an **AES-256-GCM encrypted HTML portal** containing the centre's Ed25519 verification key—and **no unlock key**. At release time, we transmit only a **146-byte Ed25519-signed release token** (well under the 200-byte limit). The centre unlocks the paper in the browser using **Web Crypto** with **zero network access**. In short: we deliver the locked suitcase in advance, and send the key only when the exam begins.

**2:00–2:30 — Leak Intelligence & Accountability**  
After a leak, our **Leak Intelligence Engine** analyzes 20–90 suspected questions—handling exact matches, minor edits, mixed sources, and fabricated decoys—to rank up to 3 candidate papers alongside an explicit **uncertainty disclaimer**. Every critical operation is recorded in an **HMAC-SHA256 chained audit log**, verifiable on demand.

**2:30–2:50 — Technology Stack**  
ZeroLeak is built with **React 18, TypeScript, and Vite 6** on the frontend, **Express 4, TypeScript, Zod, and Node.js native crypto** on the backend, and **PostgreSQL** with a private RLS-enabled `zeroleak` schema.

**2:50–3:00 — Closing**  
ZeroLeak is designed to prevent premature access, contain leak impact, and support evidence-based investigation—protecting the trust and effort of every student. Thank you.

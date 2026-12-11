# ZeroLeak (GHOST PAPER) — Security Handoff & Boundaries

1. **Implemented & Verified Cryptography:**
   - Password hashing: `scrypt` (16-byte random salt, 32-byte derived key, `timingSafeEqual`).
   - Session tokens: HS256 JWT (1h expiry) + server-side `session` counter revocation.
   - Centre second credential: `CENTRE_SECRET` HMAC-derived credential stored as SHA-256 digest (`timingSafeEqual`).
   - Assignment integrity: HMAC-SHA256 (`assignmentMac`) binding `(centre, paper_id, snapshot_hash, release_time)`.
   - Offline bundle: AES-256-GCM with random 12-byte IV, auth tag, and SHA-256 plaintext digest.
   - Offline release token: 109-byte binary / 146-byte base64url payload signed with Ed25519 and verified via Web Crypto in `frontend/offline-template.html`.
   - Audit log: HMAC-SHA256 hash chain (`previous`, `actor`, `event`, `detail`) serialized under advisory lock `9100`, verified by `POST /api/audit/verify`.

2. **Prototype / Application-Policy Controls (Not Hardware/Threshold Crypto):**
   - 3-of-5 trustee quorum is an application/database policy (`votes` table), not Shamir's Secret Sharing.
   - Release time relies on the trusted server UTC clock (and simulated local workstation clock for offline token expiry).
   - Audit tail truncation requires an external checkpoint or append-only external sink in production.
   - HTTPS termination must be configured at the reverse proxy/load balancer in production.

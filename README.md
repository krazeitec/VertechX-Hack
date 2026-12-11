# ZeroLeak
Open [the ZeroLeak homepage](frontend/index.html) directly to see the public interface. Sign-in opens the React application served by Vite. Use the setup below for authenticated workflows.

| Source | What to open |
|---|---|
| React UI | [Application entry](frontend/src/main.tsx), [role workspaces](frontend/src/pages/Workspace.tsx), [results and evidence views](frontend/src/components/Results.tsx) |
| Frontend integration | [REST client](frontend/src/services/api.ts) |
| Express API | [Server entry](backend/src/server.ts), [JWT and role enforcement](backend/src/http.ts), [route modules](backend/src/routes) |
| Database | [PostgreSQL migration](database/migrations/001.sql), [development setup](database/setup.ts) |

A single-examination operations workspace for the GHOST PAPER brief. The React/TypeScript frontend calls an Express/TypeScript API. PostgreSQL holds the bank, snapshots, assignments, approval decisions, reports and audit events. No browser-side demo dataset is used.

## Start on Windows
Use Node 22+, npm and a Supabase PostgreSQL project. You can also use an existing database on a native PostgreSQL installation. Run commands from the repository root.

```powershell
npm.cmd install
if (!(Test-Path .env)) { npm.cmd run init }
```

Set `DATABASE_URL` in the root `.env` to your Supabase PostgreSQL connection string. For native PostgreSQL, use your existing server, user, password and database name. Once the connection string is configured, run:

```powershell
npm.cmd run setup
npm.cmd run backend
```

In another terminal:

```powershell
npm.cmd run frontend
```

Open http://localhost:5173. The API listens on loopback port 4000. Use a database role that can create the dedicated zeroleak schema, with verified TLS and a trusted CA for remote connections. Setup is transactional and refuses an existing schema. The API probes the users table before listening. The frontend accepts VITE_API_URL in its Vite environment. Set FRONTEND_ORIGIN in the backend environment if changing the browser origin.

## Development logins
The generated .env contains DEMO_PASSWORD, shared only for the synthetic fixture. Print just that one value locally:

```powershell
node --env-file=.env -p "process.env.DEMO_PASSWORD"
```

|Role|Username|
|---|---|
|Administrator|admin|
|Setter|setter1 through setter40|
|Trustee|trustee1 through trustee5|
|Online centre|centre1 through centre400|
|Offline centre|centre401 through centre500|
|Investigator|investigator|

Generate a centre's separate release credential on the development operator machine with `node --env-file=.env scripts/credential.mjs 401`. Give that centre only its own credential. Keep .env private. Never copy the server environment to a centre. The private signing key and release-key master must remain server-side.

## Hackathon walkthrough
1. Sign in as admin. Inspect Overview and the bank. The seeded bank already fills each setter quota. To demonstrate review, sign in as setter1, edit question 1 using its ID and submit before generation. The correct answer index starts at zero. Approve that ID as admin.
2. Open Generation. Pick a release time a few minutes ahead (the browser interprets local time). Generate once. Compare the spread values in order: mean difficulty and expected scores for abilities −1, 0 and +1. Preview a paper by ID. Each paper carries an immutable question and options snapshot.
3. As centre401, download the encrypted offline portal using its credential. Copy the HTML to the simulated offline workstation before release. Keep this trusted copy. The download includes the authority's public verification key.
4. Open Release desk in three distinct trustee sessions. Enter an approval in each. The vote applies to the one examination batch and all its registered assignments. A rejection vetoes further retrieval. Release time, assignment, credential and integrity are checked on each release.
5. As centre1, enter its credential after release to view and save its assigned paper. As centre401, request the compact token from the connected authority. Transfer only that token through a confidential channel. Open the previously downloaded HTML locally in a modern browser with Web Crypto Ed25519 support and paste the token. The workstation can now be disconnected.
6. As investigator, paste or upload 20–90 question texts, one per line. Combine texts from multiple admin previews, change some words and add decoys. Inspect per-line evidence, candidate paper IDs, setter IDs, alternative matches and the candidate source coverage. Save the report.
7. Return to Activity as admin to inspect the recorded operations.

## Three-Member Physical Authorization
Before releasing the question paper, three authorised members must independently verify and approve the release. The paper is released only after all three provide their approval, ensuring shared responsibility and preventing unauthorised access or early disclosure.

## Verification
```powershell
npm.cmd run build
npm.cmd test
node --experimental-strip-types --test backend/tests/engine.test.ts backend/tests/gate.test.ts backend/tests/portal.test.ts
```
For the API journey use a **freshly seeded disposable database**, start the API, then run `node --env-file=.env backend/tests/journey.mjs`. This test edits a question, generates the single exam and casts trustee votes.

See [requirement mapping](docs/checklist.md), [API and schema](docs/api.md) and [security assumptions](docs/security.md).

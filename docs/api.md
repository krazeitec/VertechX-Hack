# API and storage
All endpoints use the /api prefix and return JSON. Protected requests require Authorization: Bearer <JWT>. Errors include an error string. Validation errors return 400, identity failures 401, policy denials 403, conflicts 409 and infeasible generation 422.

|Method and path|Caller|Inputs or result|
|---|---|---|
|POST /login|Public|username, password → token, user|
|GET /me, POST /logout|Authenticated|Profile or account-wide session revocation|
|GET /directory, POST /directory|Admin|List or provision account with name and password. Supply id to update existing accounts. New account role is investigator or admin. Fixed-role cohorts are seeded.|
|GET /topics|Admin, setter|Topic IDs and names|
|POST /topics|Admin|id, name|
|GET /questions|Admin, setter|q, topic, setter, difficulty filters. Up to 100 results. Setter always scoped to owner.|
|POST /questions|Setter|Optional id to edit, text, topic, difficulty, options array, zero-based answer index|
|POST /approve|Admin|id of pending question|
|GET /overview, GET /generation|Admin|Counts and generation metadata|
|POST /generate|Admin|release_time UTC ISO string. Assigns all papers and opens release review atomically.|
|GET /preview|Admin|id query parameter. Returns paper without answer key.|
|GET /release|Trustee, admin|Release schedule and vote counts|
|POST /vote|Trustee|decision of approve or reject|
|GET /assignment|Centre|Assignment metadata for authenticated identity|
|POST /bundle, POST /retrieve|Centre|credential. First returns encrypted offline package. Second returns online questions or signed offline token.|
|POST /investigate|Investigator|lines array, 20–90 entries|
|GET /reports|Investigator|Own recent reports including evidence|
|GET /audit|Admin|Latest 200 events|

## Relational mapping
The private zeroleak schema uses one role per user. centres links a centre account to a mode and hashed second credential. questions references users and topics. versions preserves prior content on edits. examinations records the single batch, release time, generation seed reference and fairness spread. papers maps one centre to one frozen snapshot and hash. paper_questions preserves ordered relational membership. votes has a composite examination/trustee key. reports stores structured evidence at investigation time. audit links events to actors. Approval, release-token issuance and paper access events share the audit table. Migration 001 contains all DDL. Run the seed using the schema owner. Direct anonymous or authenticated Supabase browser access is unnecessary.

# ZeroLeak implementation checklist
Reviewed all eight slides of VertechX14_problem statement.pptx and the supplied architecture JPEG from Downloads after their paths became available. Slides 3–6 cover insider disclosure, fairness, outage continuity, verifiable assignments and uncertain attribution. Slide 7 fixes the cohort, quotas, quorum and packet size. The diagram specifies the five dashboards, API, service boundaries, difficulty spread, retrieval modes and PostgreSQL persistence. The written brief additionally specifies the Rasch score tolerance, ability levels and leak-edit/decoy scenarios.
|Requirement | Screen | Service | Storage | Verification target |
|---|---|---|---|---|
|Five roles, session and isolation | Login and workspace | authentication | users | invalid credentials, forbidden role |
|40 × 75 approved questions, 10 topics | Bank | question editing and review | questions, versions | quota, duplicate, ownership |
|500 unique balanced sets | Generation | deterministic sampling and validation | papers, examinations | counts, topic and setter caps, score spread |
|3 of 5 distinct votes and scheduled release | Release desk | trustee votes | votes | duplicate, early and insufficient votes |
|400 online and 100 offline assignments | Centre desk | retrieval and signed unlock | centres, papers | credential, assignment, hash, token size |
|20–90 leaked items and three possible sources | Investigations | similarity and coverage | reports | edited, mixed and decoy examples |
|Accountability | Activity | chained events | audit | chain consistency |
Demo assumes one exam, one role per account, trusted API clock and supervised offline workstation. Difficulty difference means spread of mean item difficulty.

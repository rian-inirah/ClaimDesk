# Decision log (ClaimDesk)

Add a line whenever a real choice or change of course is made, with the time: `HH:MM: I chose X over Y because Z.`

1. 12:05: I chose a fresh SQLite + FastAPI monorepo over extending the old `acko-buildathon` PostgreSQL skeleton because the rules require the whole stack to run in 3 commands with no external database server.
2. 12:10: I chose two separate Vite React apps (customer :3000, ops :3001) over one app with a role toggle because the problem statement explicitly forbids a "customer / ops" toggle; both share one backend on :8000.
3. 12:20: I chose photos as SQLite BLOBs plus a single `claim_events` audit table with the kit JSONs kept as the canonical seed over a filesystem store, separate notes table and restructured datasets, because data must survive restarts, every change must be audited anyway, and reset must restore exactly the official seed records.
4. 12:30: I chose caller-supplied `claim_id` verbatim, a server-side `view=customer|ops` serializer split and computed `missing_documents` over generated IDs only, frontend filtering and stored doc lists, because the judges' checker posts its own IDs, internal-note isolation must be enforced by construction, and storing derived data risks drift.
5. 13:09: I chose three specialist subagents (backend, frontend, QA) plus five project skills over one general assistant, because implementation and independent QA could then run in separate sessions with separate context and catch each other's mistakes.
6. 14:35: I chose an ACKO-inspired design-token redesign with an ops dashboard over incremental styling, because professional customer and operator UX is explicitly judged and both apps share one visual language.
7. 17:46: I chose a pure-function Level 2 rules engine (`rules.py`: depreciation by part type and car age, zero-dep budget, IDV cap, 7 flags, R1-R8 triage first-match-wins) over scattering logic in routers, because it is unit-testable without HTTP and is the single source of truth persisted on the claim row.
8. 17:46: I chose an on-read payout fallback (serve the persisted engine value; compute only when the column is NULL, never write) over re-computation in every view or a backfill migration, because POST and GET payouts must always agree with zero database writes.

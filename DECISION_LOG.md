# Decision log (ClaimDesk)

Add a line whenever a real choice or change of course is made, with the time: `HH:MM: I chose X over Y because Z.`

1. 12:05: Chose a fresh SQLite + FastAPI monorepo over extending the old `acko-buildathon` PostgreSQL skeleton because the rules require the whole stack to run in ≤3 commands with no external database server.
2. 12:10: Chose two separate Vite React apps (customer :3000, ops :3001) over one app with a role toggle because the problem statement explicitly forbids a "customer / ops" toggle; both share one backend on :8000.
3. 12:15: Chose to store damage photos as BLOBs inside SQLite over filesystem/object storage because it survives restart with zero configuration and is safe (no file paths to traverse) at buildathon scale.
4. 12:20: Chose to keep internal ops notes in a single `claim_events` audit table (actor + event type) over a separate notes table because every change must be audited anyway; customer-facing endpoints simply exclude ops events.
5. 12:25: Chose Level 1 `estimated_payable_inr` = raw estimate total − ₹1,000 deductible, labelled "before depreciation", over implementing depreciation now, because depreciation/zero-dep/IDV are Level 2 (M-4/M-5) rules; PC-1's expected ₹6,750 confirms depreciation is required and will be added only in Level 2.
6. 12:30: Chose to accept caller-supplied `claim_id` verbatim (generating `CL-01xx` only when absent) because the judges' checker posts claims with their own IDs while the customer app does not.
7. 12:35: Chose to keep the kit datasets (`data/*.json`) untouched as the canonical seed source over restructuring them, because reset must restore exactly the official seed records.
8. 12:50: Chose a `view=customer|ops` query parameter on `GET /api/claims/{id}` with two separate serializer functions over response filtering in the frontend, because internal-note isolation must be enforced server-side by construction.
9. 12:55: Chose to compute `missing_documents`/`documents_required` in the API response over storing them, because B1 is a pure function of claim_type + submitted docs and storing it would risk drift.

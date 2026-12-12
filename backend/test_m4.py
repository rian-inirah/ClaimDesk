"""M4 status-update + internal-note + audit-trail tests. Backend on :8000.

    backend\\venv\\Scripts\\python backend\\test_m4.py
"""
import json
import urllib.request
import urllib.error

BASE = "http://localhost:8000"
PASS = 0
FAIL = 0

OFFICIAL_STATUSES = {
    "DOCS_PENDING", "MANUAL_REVIEW", "SENIOR_REVIEW", "CUSTOMER_CONFIRMATION_PENDING",
    "FAST_TRACK_APPROVED", "APPROVED", "SETTLED", "REJECTED", "REJECT_RECOMMENDED",
    "AUTO_CLOSED",
}


def req(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(BASE + path, method=method, data=data,
                               headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except Exception:
            return e.code, {}


def check(name, cond, detail=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print(f"  PASS  {name}")
    else:
        FAIL += 1
        print(f"  FAIL  {name}  {detail}")


print("== setup ==")
s, _ = req("POST", "/api/admin/reset")
check("reset before tests", s == 200)

print("== PATCH /api/claims/{id}/status: valid change ==")
s, before = req("GET", "/api/claims/CL-0111")
old_status = before["status"]
s, r = req("PATCH", "/api/claims/CL-0111/status", {"status": "SENIOR_REVIEW",
                                                   "note": "Estimate above threshold, escalating."})
check("valid status change -> 200", s == 200, f"got {s} {r}")
check("returns ops detail (audit_trail key)", "audit_trail" in r, str(set(r)))
check("claim status updated", r.get("status") == "SENIOR_REVIEW", str(r.get("status")))
check("status_updated_at bumped to now", r.get("status_updated_at", "") >= "2026-", str(r.get("status_updated_at")))
check("status_updated_at is naive IST (no tz suffix)", "T" in r.get("status_updated_at", "") and "+" not in r.get("status_updated_at", "") and "Z" not in r.get("status_updated_at", ""))
ev = [e for e in r.get("audit_trail", []) if e["event_type"] == "STATUS_CHANGED"]
check("STATUS_CHANGED event appended", len(ev) == 1, str(ev))
if ev:
    check("event from_status = old", ev[0]["from_status"] == old_status, str(ev[0]))
    check("event to_status = new", ev[0]["to_status"] == "SENIOR_REVIEW", str(ev[0]))
    check("event actor=ops + note kept", ev[0]["actor"] == "ops" and "escalating" in (ev[0]["note"] or ""), str(ev[0]))

# second change so we can verify from_status chains and repeated updates
s, r2 = req("PATCH", "/api/claims/CL-0111/status", {"status": "approved"})
check("status accepted case-insensitively", s == 200 and r2.get("status") == "APPROVED", f"{s} {r2.get('status')}")
ev2 = [e for e in r2["audit_trail"] if e["event_type"] == "STATUS_CHANGED"]
check("second event from = first new status", len(ev2) == 2 and ev2[1]["from_status"] == "SENIOR_REVIEW", str(ev2[-1]))
check("no note -> event note is None", ev2[1]["note"] is None, str(ev2[1]))

print("== PATCH status: invalid inputs ==")
s, r = req("PATCH", "/api/claims/CL-0111/status", {"status": "MAGIC_LAND"})
check("non-vocabulary status -> 422", s == 422, f"got {s}")
check("422 lists allowed statuses", "APPROVED" in str(r.get("detail", "")) and "SETTLED" in str(r.get("detail", "")), str(r)[:160])
s, r = req("PATCH", "/api/claims/CL-0111/status", {"status": ""})
check("empty status -> 422", s == 422, f"got {s}")
s, r = req("PATCH", "/api/claims/CL-9999/status", {"status": "APPROVED"})
check("unknown claim -> 404", s == 404, f"got {s}")
s, r = req("PATCH", "/api/claims/CL-9999/status", {"status": "NOT_REAL"})
check("unknown claim + bad status -> 404 (claim checked first at valid-status path? still 422 acceptable)", s in (404, 422), f"got {s}")
s, r = req("GET", "/api/claims/CL-0111")
check("status unchanged after failed updates", r.get("status") == "APPROVED", str(r.get("status")))
n_status_events = len([e for e in r["audit_trail"] if e["event_type"] == "STATUS_CHANGED"])
check("failed updates wrote no events", n_status_events == 2, f"got {n_status_events}")

print("== approved_amount_inr storage ==")
s, r = req("PATCH", "/api/claims/CL-0111/status", {"status": "APPROVED", "approved_amount_inr": 15400})
check("approved_amount_inr accepted", s == 200, f"{s} {r}")
check("approved_amount_inr stored in ops view", r.get("approved_amount_inr") == 15400, str(r.get("approved_amount_inr")))
s, r = req("PATCH", "/api/claims/CL-0111/status", {"status": "SETTLED", "approved_amount_inr": 15400})
check("persists across later updates", r.get("approved_amount_inr") == 15400, str(r.get("approved_amount_inr")))
s, r = req("PATCH", "/api/claims/CL-0102/status", {"status": "APPROVED", "approved_amount_inr": -5})
check("negative approved_amount -> 422", s == 422, f"got {s}")

print("== POST /api/claims/{id}/notes ==")
s, r = req("POST", "/api/claims/CL-0111/notes", {"note": "Called garage: parts arrive Tuesday."})
check("note -> 200", s == 200, f"{s} {r}")
check("returns created event object", r.get("event_type") == "NOTE_ADDED" and r.get("actor") == "ops", str(r))
check("event has id + created_at", isinstance(r.get("id"), int) and "T" in r.get("created_at", ""), str(r))
check("note text preserved", r.get("note") == "Called garage: parts arrive Tuesday.", str(r.get("note")))

s, r = req("POST", "/api/claims/CL-0111/notes", {"note": ""})
check("empty note -> 422", s == 422, f"got {s}")
s, r = req("POST", "/api/claims/CL-0111/notes", {"note": "   "})
check("whitespace-only note -> 422", s == 422, f"got {s}")
s, r = req("POST", "/api/claims/CL-0111/notes", {"note": "x" * 2001})
check("note >2000 chars -> 422", s == 422, f"got {s}")
s, r = req("POST", "/api/claims/CL-9999/notes", {"note": "hi"})
check("note on unknown claim -> 404", s == 404, f"got {s}")

print("== CRITICAL: note isolation (customer view) ==")
NOTE_TEXT = "SECRET-ISOLATION-CHECK: waive depreciation, manager OK'd."
s, ev = req("POST", "/api/claims/CL-0111/notes", {"note": NOTE_TEXT})
check("isolation note created", s == 200, f"{s}")
s, ops = req("GET", "/api/claims/CL-0111")
s, cust = req("GET", "/api/claims/CL-0111?view=customer")
ops_notes = [e for e in ops["audit_trail"] if e["event_type"] == "NOTE_ADDED"]
check("note present in ops audit_trail", any(e["note"] == NOTE_TEXT for e in ops_notes), str(ops_notes)[:120])
check("customer view has NO audit_trail key", "audit_trail" not in cust)
cust_text = json.dumps(cust)
check("note text nowhere in customer view", NOTE_TEXT not in cust_text and "SECRET-ISOLATION-CHECK" not in cust_text, "LEAK DETECTED")
check("customer timeline has no NOTE_ADDED events",
      all(e["event_type"] != "NOTE_ADDED" for e in cust["timeline"]), str([e["event_type"] for e in cust["timeline"]]))
check("status changes ARE visible to customer",
      any(e["event_type"] == "STATUS_CHANGED" and e["to_status"] == "APPROVED" for e in cust["timeline"]))
check("customer sees new status on claim", cust.get("status") == "SETTLED", str(cust.get("status")))

print("== CRITICAL: ops note on a STATUS_CHANGED must not leak either ==")
PROBE = "QA-LEAK-PROBE-STATUS internal escalation remark LEAKCHECK-7f3a"
s, r = req("PATCH", "/api/claims/CL-0102/status", {"status": "SENIOR_REVIEW", "note": PROBE})
check("status change with note -> 200", s == 200, f"{s} {r}")
s, cust = req("GET", "/api/claims/CL-0102?view=customer")
cust_text = json.dumps(cust)
check("probe note nowhere in customer response", PROBE not in cust_text and "QA-LEAK-PROBE-STATUS" not in cust_text, "LEAK DETECTED")
sc = [e for e in cust["timeline"] if e["event_type"] == "STATUS_CHANGED"]
check("STATUS_CHANGED event IS visible to customer", len(sc) >= 1, str([e["event_type"] for e in cust["timeline"]]))
check("note on customer STATUS_CHANGED is null", all(e["note"] is None for e in sc), str(sc))
s, ops = req("GET", "/api/claims/CL-0102")
check("ops audit_trail still shows the note",
      any(e["event_type"] == "STATUS_CHANGED" and e["note"] == PROBE for e in ops["audit_trail"]),
      str([e.get("note") for e in ops["audit_trail"]])[:160])

print("== M2/M3 regression ==")
s, r = req("POST", "/api/admin/reset")
check("reset restores 12/11/13", r.get("policies") == 12 and r.get("garages") == 11 and r.get("claims") == 13, str(r))
s, r = req("GET", "/api/claims/CL-0111")
check("CL-0111 back to seed state", s == 200 and r.get("status") == "DOCS_PENDING", str(r.get("status")))
check("CL-0111 approved_amount cleared by reset", r.get("approved_amount_inr") is None, str(r.get("approved_amount_inr")))
check("CL-0111 shape unchanged (M2 fields)", {
    "claim_id", "policy_no", "status", "missing_documents", "estimate",
    "estimated_payable_inr", "photos", "timeline", "audit_trail", "declarations",
} <= set(r), str(set(r)))
check("seed events intact (1 CREATED)", len([e for e in r["audit_trail"] if e["event_type"] == "CREATED"]) == 1)
s, r = req("GET", "/api/claims?status=DOCS_PENDING")
check("M2 list filter still works", len(r) == 4, f"got {len(r)}")
s, r = req("GET", "/api/health")
check("health counts ok", r["datasets"]["db_claims"] == 13)

print(f"\nM4 RESULTS: {PASS} passed, {FAIL} failed")
raise SystemExit(1 if FAIL else 0)

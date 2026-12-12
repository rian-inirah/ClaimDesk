"""M2 read-API tests. Run with the backend running on :8000:

    backend\\venv\\Scripts\\python backend\\test_m2.py
"""
import json
import urllib.request
import urllib.error

BASE = "http://localhost:8000"
PASS = 0
FAIL = 0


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

print("== policy verify ==")
s, r = req("POST", "/api/policies/verify", {"policy_no": "MP-1001", "reg_no": "KA-01-AB-1234"})
check("valid policy+reg -> 200", s == 200, f"got {s} {r}")
check("vehicle card correct", r.get("make_model") == "Hyundai i20" and r.get("holder_first_name") == "Arjun", str(r))

s, r = req("POST", "/api/policies/verify", {"policy_no": "MP-9999", "reg_no": "KA-01-AB-1234"})
check("unknown policy -> 404", s == 404, f"got {s}")
check("404 has useful message", "policy" in str(r.get("detail", "")).lower(), str(r))

s, r = req("POST", "/api/policies/verify", {"policy_no": "MP-1001", "reg_no": "MH-12-CD-5678"})
check("reg mismatch -> 404", s == 404, f"got {s}")
check("mismatch message mentions registration", "registration" in str(r.get("detail", "")).lower(), str(r))

s, r = req("POST", "/api/policies/verify", {"policy_no": "", "reg_no": "X"})
check("empty policy_no -> 422", s == 422, f"got {s}")

print("== garages ==")
s, r = req("GET", "/api/garages")
check("garages -> 200", s == 200)
check("11 garages", len(r) == 11, f"got {len(r)}")
check("fields correct", all(set(g) == {"garage_id", "name", "city", "network"} for g in r))
check("G-02 not in network", any(g["garage_id"] == "G-02" and g["network"] is False for g in r))

print("== claims list ==")
s, r = req("GET", "/api/claims")
check("list -> 200 with 13 rows", s == 200 and len(r) == 13, f"got {s}, {len(r)}")
row = r[0]
check("row has queue fields", {"claim_id", "status", "missing_documents", "holder_first_name", "garage_name"} <= set(row))
check("sorted newest first", r[0]["reported_at"] >= r[-1]["reported_at"], f"{r[0]['reported_at']} vs {r[-1]['reported_at']}")

s, r = req("GET", "/api/claims?status=DOCS_PENDING")
check("filter DOCS_PENDING -> 4 rows", len(r) == 4 and all(c["status"] == "DOCS_PENDING" for c in r), f"got {len(r)}")

s, r = req("GET", "/api/claims?claim_type=theft")
check("filter theft -> 1 row CL-0116", len(r) == 1 and r[0]["claim_id"] == "CL-0116", str(r)[:120])

s, r = req("GET", "/api/claims?q=MP-1008")
check("search by policy -> 2 rows", len(r) == 2 and all(c["policy_no"] == "MP-1008" for c in r), f"got {len(r)}")

s, r = req("GET", "/api/claims?q=KA-03-LM-4321")
check("search by reg no", len(r) == 2 and all(c["policy_no"] == "MP-1006" for c in r), f"got {len(r)}: {[c['claim_id'] for c in r]}")

s, r = req("GET", "/api/claims?q=zzzz")
check("no match -> empty array (not error)", r == [], str(r)[:80])

s, r = req("GET", "/api/claims?status=DOCS_PENDING&claim_type=accident")
check("combined filters", len(r) == 3 and all(c["status"] == "DOCS_PENDING" and c["claim_type"] == "accident" for c in r), f"got {len(r)}")

print("== claim detail (ops view) ==")
s, r = req("GET", "/api/claims/CL-0111")
check("detail -> 200", s == 200)
check("joined policy fields", r.get("make_model") == "Toyota Innova Crysta" and r.get("idv_inr") == 1600000, str(r.get("make_model")))
check("joined garage", r.get("garage_name") == "Silk Board Motors" and r.get("garage_city") == "Bengaluru")
check("docs required (accident)", r.get("documents_required") == ["RC", "DRIVING_LICENCE", "REPAIR_ESTIMATE", "PHOTOS"])
check("missing docs computed", r.get("missing_documents") == ["DRIVING_LICENCE", "REPAIR_ESTIMATE"], str(r.get("missing_documents")))
check("estimate joined with total", r.get("estimate_total_inr") == 17500, str(r.get("estimate_total_inr")))
# L2 computed on read: MP-1010 has zero_dep_addon and no prior approved claims
# in the 2026-06-18..2027-06-17 policy year, so zero-dep is active -> no
# depreciation -> 12000+3000+2500-1000 = 16500 (coincides with L1 raw-1000).
check("L2 on-read payable (zero-dep active) = total-1000 = 16500",
      r.get("estimated_payable_inr") == 16500, str(r.get("estimated_payable_inr")))
check("audit trail present", len(r.get("audit_trail", [])) >= 1)
check("policy detail fields", {"vehicle_first_registration_date", "ncb_percent", "declarations"} <= set(r))

s, r = req("GET", "/api/claims/CL-9999")
check("unknown claim -> 404", s == 404, f"got {s}")

s, r = req("GET", "/api/claims/cl-0111")
check("lowercase id works (normalised)", s == 200 and r.get("claim_id") == "CL-0111", f"got {s}")

print("== customer vs ops isolation ==")
s, ops = req("GET", "/api/claims/CL-0111")
s, cust = req("GET", "/api/claims/CL-0111?view=customer")
check("customer view -> 200", s == 200)
check("customer view has NO audit_trail key", "audit_trail" not in cust)
check("ops view HAS audit_trail key", "audit_trail" in ops)
check("customer view has NO declarations", "declarations" not in cust)
check("customer keeps timeline + estimate", "timeline" in cust and "estimate" in cust)
check("customer keeps missing docs", cust.get("missing_documents") == ["DRIVING_LICENCE", "REPAIR_ESTIMATE"])

# note isolation: inject an ops note event directly, then confirm the customer view hides it
import sys
sys.path.insert(0, "backend")
from database import SessionLocal
import models
db = SessionLocal()
db.add(models.ClaimEvent(claim_id="CL-0111", event_type="NOTE_ADDED", actor="ops",
                         note="INTERNAL: verify repair estimate with garage", created_at="2026-12-12T10:00:00"))
db.commit()
db.close()
s, ops2 = req("GET", "/api/claims/CL-0111")
s, cust2 = req("GET", "/api/claims/CL-0111?view=customer")
notes_in_ops = [e for e in ops2["audit_trail"] if e["event_type"] == "NOTE_ADDED"]
notes_in_cust = [e for e in cust2["timeline"] if e.get("note")]
check("ops note visible in ops audit", len(notes_in_ops) == 1 and notes_in_ops[0]["note"].startswith("INTERNAL"), str(notes_in_ops)[:100])
check("ops note NEVER in customer timeline", len(cust2["timeline"]) == len(cust["timeline"]) and not notes_in_cust, "LEAK DETECTED" if notes_in_cust else "ok")

print("== M1 not broken ==")
s, h = req("GET", "/api/health")
check("health still reports counts", h["datasets"]["db_claims"] == 13)
s, r = req("POST", "/api/admin/reset")
check("reset still 12/11/13", r.get("claims") == 13 and r.get("policies") == 12 and r.get("garages") == 11)

print(f"\nM2 RESULTS: {PASS} passed, {FAIL} failed")
raise SystemExit(1 if FAIL else 0)

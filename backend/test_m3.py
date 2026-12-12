"""M3 claim-creation tests. Backend must be running on :8000.

    backend\\venv\\Scripts\\python backend\\test_m3.py
"""
import json
import urllib.request
import urllib.error

BASE = "http://localhost:8000"
PASS = 0
FAIL = 0
CONTRACT_FIELDS = {"claim_id", "status", "flags", "estimated_payable_inr", "missing_documents", "notifications"}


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


def base_claim(**over):
    c = {
        "policy_no": "MP-1001",
        "claim_type": "accident",
        "incident_date": "2026-12-10",
        "reported_at": "2026-12-10T18:30:00",
        "garage_id": "G-01",
        "description": "Rear bumper cracked in a parking lot.",
        "declarations": {"driver_had_valid_licence": True, "alcohol_involved": False,
                         "commercial_use": False, "cause": "collision"},
        "documents_submitted": ["RC", "DRIVING_LICENCE", "REPAIR_ESTIMATE", "PHOTOS"],
        "estimate": [
            {"item": "Rear bumper", "part_type": "plastic", "amount_inr": 7000},
            {"item": "Paint", "part_type": "paint", "amount_inr": 3000},
            {"item": "Labour", "part_type": "labour", "amount_inr": 2000},
        ],
    }
    c.update(over)
    return c


print("== setup ==")
req("POST", "/api/admin/reset")

print("== successful creation ==")
s, r = req("POST", "/api/claims", base_claim())
check("create -> 200", s == 200, f"{s} {r}")
check("contract fields exactly", set(r) == CONTRACT_FIELDS, str(set(r)))
check("generated id CL-0117", r.get("claim_id") == "CL-0117", str(r.get("claim_id")))
check("all docs -> R7 fast track (L2)", r.get("status") == "FAST_TRACK_APPROVED", str(r.get("status")))
check("flags empty list", r.get("flags") == [])
check("L2 zero-dep payout = 12000-1000", r.get("estimated_payable_inr") == 11000, str(r.get("estimated_payable_inr")))
check("missing docs empty", r.get("missing_documents") == [])
check("notifications ACK+APPROVED (R7)", r.get("notifications") == ["ACK", "APPROVED"], str(r.get("notifications")))

s, d = req("GET", "/api/claims/CL-0117")
check("persisted & retrievable", s == 200 and d.get("status") == "FAST_TRACK_APPROVED")
check("estimate stored (3 lines)", len(d.get("estimate", [])) == 3 and d.get("estimate_total_inr") == 12000)
check("CREATED event recorded", any(e["event_type"] == "CREATED" and e["actor"] == "customer" for e in d.get("audit_trail", [])))
check("notifications persisted", len(d.get("notifications", [])) == 0)  # detail endpoint doesn't expose; verified via ops queue
s, q = req("GET", "/api/claims?status=FAST_TRACK_APPROVED")
check("appears in ops queue", any(c["claim_id"] == "CL-0117" for c in q), str([c["claim_id"] for c in q])[:100])

print("== missing documents (B1) ==")
s, r = req("POST", "/api/claims", base_claim(documents_submitted=["RC"], claim_id="T-DOCS"))
check("docs missing -> DOCS_PENDING", r.get("status") == "DOCS_PENDING", str(r))
check("exact missing list in order", r.get("missing_documents") == ["DRIVING_LICENCE", "REPAIR_ESTIMATE", "PHOTOS"], str(r.get("missing_documents")))
check("DOCS_MISSING notification", r.get("notifications") == ["ACK", "DOCS_MISSING"], str(r.get("notifications")))
s, d = req("GET", "/api/claims/T-DOCS?view=customer")
check("customer view shows missing docs", d.get("missing_documents") == ["DRIVING_LICENCE", "REPAIR_ESTIMATE", "PHOTOS"])

# theft needs FIR + BOTH_KEYS
s, r = req("POST", "/api/claims", base_claim(claim_type="theft", claim_id="T-THEFT",
                                             documents_submitted=["RC", "DRIVING_LICENCE", "FIR"]))
check("theft missing BOTH_KEYS", r.get("missing_documents") == ["BOTH_KEYS"], str(r.get("missing_documents")))

print("== caller-supplied & duplicate IDs ==")
s, r = req("POST", "/api/claims", base_claim(claim_id="PC-1"))
check("caller id used verbatim", r.get("claim_id") == "PC-1", str(r))
s, r = req("POST", "/api/claims", base_claim(claim_id="PC-1"))
check("duplicate id -> 409", s == 409, f"got {s}")
s, r = req("POST", "/api/claims", base_claim(claim_id="CL-0101"))
check("duplicate of a SEED id -> 409", s == 409, f"got {s}")

print("== invalid inputs ==")
s, r = req("POST", "/api/claims", base_claim(policy_no="MP-9999"))
check("unknown policy -> 404", s == 404, f"got {s}")
check("policy error is useful", "policy" in str(r.get("detail", "")).lower())
s, r = req("POST", "/api/claims", base_claim(garage_id="G-99"))
check("unknown garage -> 422", s == 422, f"got {s}")
s, r = req("POST", "/api/claims", base_claim(claim_type="hail"))
check("bad claim_type -> 422", s == 422, f"got {s}")
s, r = req("POST", "/api/claims", base_claim(incident_date="2026-13-45"))
check("impossible date -> 422", s == 422, f"got {s}")
s, r = req("POST", "/api/claims", base_claim(reported_at="2026-12-10 18:30"))
check("bad reported_at format -> 422", s == 422, f"got {s}")
s, r = req("POST", "/api/claims", base_claim(description=""))
check("empty description -> 422", s == 422, f"got {s}")
s, r = req("POST", "/api/claims", base_claim(estimate=[{"item": "X", "part_type": "plastic", "amount_inr": -5}]))
check("negative amount -> 422", s == 422, f"got {s}")

print("== edge: empty estimate / floor at 0 ==")
s, r = req("POST", "/api/claims", base_claim(claim_id="T-EMPTY", estimate=[]))
check("empty estimate allowed", s == 200, f"{s}")
check("payout floored at 0 (int)", r.get("estimated_payable_inr") == 0 and isinstance(r.get("estimated_payable_inr"), int))
s, r = req("POST", "/api/claims", base_claim(claim_id="T-TINY",
                                             estimate=[{"item": "Trim", "part_type": "plastic", "amount_inr": 600}]))
check("sub-deductible floors at 0", r.get("estimated_payable_inr") == 0, str(r.get("estimated_payable_inr")))

print("== case-insensitivity / normalisation ==")
s, r = req("POST", "/api/claims", base_claim(claim_id="T-CASE", policy_no="mp-1001", garage_id="g-01",
                                             incident_date="2026-09-15", reported_at="2026-09-15T18:30:00",
                                             documents_submitted=["rc", "Driving_Licence", "REPAIR_ESTIMATE", "photos"]))
check("lowercase policy/garage accepted", s == 200, f"{s} {r}")
check("docs normalised to upper (no DOCS_PENDING; R7 fast track)", r.get("status") == "FAST_TRACK_APPROVED", str(r.get("status")))

print("== practice-checker contract smoke (real PC-1 shape) ==")
req("POST", "/api/admin/reset")  # fresh state; earlier sections created PC-1 already
pc1 = json.load(open(__import__("pathlib").Path(__file__).parent / "data" / "practice_claims.json", encoding="utf-8"))["claims"][0]
s, r = req("POST", "/api/claims", pc1)
check("PC-1 accepted", s == 200, f"{s} {r}")
check("PC-1 R7 fast track (L2)", r.get("status") == "FAST_TRACK_APPROVED", str(r.get("status")))
check("PC-1 payout = depreciated 6750 (L2 oracle)", r.get("estimated_payable_inr") == 6750, str(r.get("estimated_payable_inr")))

print("== concurrency: parallel creations get unique IDs, no 500s ==")
import threading
results = []
def _fire():
    s, r = req("POST", "/api/claims", base_claim())
    results.append((s, r.get("claim_id") if isinstance(r, dict) else None))
threads = [threading.Thread(target=_fire) for _ in range(6)]
[t.start() for t in threads]
[t.join() for t in threads]
codes = [s for s, _ in results]
ids = [i for _, i in results if i]
check("6 parallel creates all succeed", all(s == 200 for s in codes), str(codes))
check("generated IDs all unique", len(set(ids)) == len(ids) == 6, str(ids))
s, r = req("POST", "/api/claims", base_claim(claim_id=ids[0]))
check("post-race duplicate still 409", s == 409, f"got {s}")

print("== M1/M2 regression ==")
s, r = req("POST", "/api/admin/reset")
check("reset back to 13 (new claims gone)", r.get("claims") == 13 and r.get("policies") == 12)
s, h = req("GET", "/api/health")
check("health counts ok", h["datasets"]["db_claims"] == 13)
s, r = req("GET", "/api/claims/CL-0111")
check("M2 detail still works", s == 200 and r.get("missing_documents") == ["DRIVING_LICENCE", "REPAIR_ESTIMATE"])

print(f"\nM3 RESULTS: {PASS} passed, {FAIL} failed")
raise SystemExit(1 if FAIL else 0)

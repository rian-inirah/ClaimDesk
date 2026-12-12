"""L2 rules-engine boundary tests: pure-function matrix + SLA endpoint.

    backend\\venv\\Scripts\\python backend\\test_l2.py

Part 1 imports backend/rules.py directly (no HTTP) and tests hand-computed
boundaries: car-age day rule, every metal band edge, part-type rates,
rounding half-up, zero-dep consumption + policy-year window, IDV clamps,
theft payout, all 7 flags with strict/inclusive edges, R1-R8 ordering.
Part 2 drives POST /api/admin/run-sla over HTTP against seed data
(reminders_sent / status_updated_at come from seed_claims.json).
"""
import json
import sys
import urllib.request
import urllib.error
from types import SimpleNamespace

sys.path.insert(0, "backend")
import rules  # noqa: E402  (pure functions; importable without FastAPI)

BASE = "http://localhost:8000"
PASS = 0
FAIL = 0


def req(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(BASE + path, method=method, data=data,
                               headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=30) as resp:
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


def policy(**over):
    p = SimpleNamespace(
        policy_no="MP-TEST", first_registration_date="2019-07-01",
        idv_inr=100000, start_date="2026-01-01", end_date="2026-12-31",
        zero_dep_addon=False, ncb_percent=20, base_od_premium_inr=10000,
    )
    for k, v in over.items():
        setattr(p, k, v)
    return p


def claim(**over):
    c = {
        "claim_type": "accident", "incident_date": "2026-06-01",
        "reported_at": "2026-06-01T10:00:00",
        "driver_had_valid_licence": True, "alcohol_involved": False,
        "commercial_use": False, "cause": "collision",
        "documents_submitted": ["RC", "DRIVING_LICENCE", "REPAIR_ESTIMATE", "PHOTOS"],
        "estimate": [{"item": "X", "part_type": "plastic", "amount_inr": 5000}],
    }
    c.update(over)
    return c


def prior(claim_id="CL-0901", status="APPROVED", incident="2026-02-01"):
    return SimpleNamespace(claim_id=claim_id, status=status, incident_date=incident)


print("== car_age_months (M-4 day rule) ==")
check("day before anniversary -> 23", rules.car_age_months("2024-08-10", "2026-08-09") == 23)
check("anniversary day -> 24", rules.car_age_months("2024-08-10", "2026-08-10") == 24)
check("leap reg 2024-02-29, inc 2025-02-28 -> 11 (Feb 29 not reached)",
      rules.car_age_months("2024-02-29", "2025-02-28") == 11)
check("leap reg 2024-02-29, inc 2025-03-01 -> 12", rules.car_age_months("2024-02-29", "2025-03-01") == 12)
check("month-end reg 2024-01-31, inc 2024-02-29 -> 0", rules.car_age_months("2024-01-31", "2024-02-29") == 0)
check("same day -> 0", rules.car_age_months("2024-01-01", "2024-01-01") == 0)
check("incident before reg clamps to 0", rules.car_age_months("2024-01-01", "2023-01-01") == 0)
check("accepts full timestamps", rules.car_age_months("2024-08-10", "2026-08-10T09:30:00") == 24)

print("== depreciation_rate: metal band edges ==")
for months, expected in [(6, 0), (7, 5), (12, 5), (13, 10), (24, 10), (25, 15),
                         (36, 15), (37, 25), (48, 25), (49, 35), (60, 35), (61, 40), (120, 40)]:
    check(f"metal @{months}mo -> {expected}%", rules.depreciation_rate("metal", months) == expected,
          f"got {rules.depreciation_rate('metal', months)}")

print("== depreciation_rate: part types ==")
for pt, expected in [("plastic", 50), ("rubber", 50), ("fibreglass", 30), ("glass", 0),
                     ("paint", 25), ("labour", 0), ("unknown_part", 0), ("", 0), (None, 0)]:
    check(f"{pt!r} -> {expected}%", rules.depreciation_rate(pt, 30) == expected,
          f"got {rules.depreciation_rate(pt, 30)}")

print("== estimate_payable_l2 ==")
p = policy()  # reg 2019-07-01, incident 2026-06-01 -> 83 full months -> metal 40%
pc1_lines = [{"part_type": "plastic", "amount_inr": 7000},
             {"part_type": "paint", "amount_inr": 3000},
             {"part_type": "labour", "amount_inr": 2000}]
check("PC-1 maths: 3500+2250+2000-1000 = 6750",
      rules.estimate_payable_l2(pc1_lines, policy(idv_inr=380000, start_date="2026-07-01", end_date="2027-06-30"),
                                "accident", "2026-12-01", []) == 6750)
check("old car metal 40%: 10000 -> 6000-1000 = 5000",
      rules.estimate_payable_l2([{"part_type": "metal", "amount_inr": 10000}], p, "accident", "2026-06-01", []) == 5000)
check("IDV clamp top: payout capped at IDV",
      rules.estimate_payable_l2([{"part_type": "labour", "amount_inr": 200000}], p, "accident", "2026-06-01", []) == 100000)
check("sub-deductible floor: 600 labour -> 0",
      rules.estimate_payable_l2([{"part_type": "labour", "amount_inr": 600}], p, "accident", "2026-06-01", []) == 0)
check("empty estimate -> 0", rules.estimate_payable_l2([], p, "accident", "2026-06-01", []) == 0)
check("theft -> IDV-1000", rules.estimate_payable_l2([{"part_type": "total", "amount_inr": 999999}],
                                                     policy(idv_inr=400000), "theft", "2026-06-01", []) == 399000)
check("theft with tiny IDV floors at 0", rules.estimate_payable_l2([], policy(idv_inr=500), "theft", "2026-06-01", []) == 0)
check("rounding half-up: 101 @50% -> 51", rules.estimate_payable_l2([{"part_type": "plastic", "amount_inr": 101}],
                                                                    policy(idv_inr=100000, first_registration_date="2026-05-01"),
                                                                    "accident", "2026-06-01", []) == 0)  # 51-1000 floor 0
check("rounding half-up visible: 2101 @50% -> 1051-1000 = 51",
      rules.estimate_payable_l2([{"part_type": "plastic", "amount_inr": 2101}],
                                policy(idv_inr=100000, first_registration_date="2026-05-01"),
                                "accident", "2026-06-01", []) == 51)
check("no depreciation when zero-dep active: raw 12000-1000",
      rules.estimate_payable_l2([{"part_type": "plastic", "amount_inr": 12000}],
                                policy(zero_dep_addon=True), "accident", "2026-06-01", []) == 11000)

print("== zero_dep_active (M-5) ==")
pz = policy(zero_dep_addon=True)
check("addon off -> never", rules.zero_dep_active(policy(), []) is False)
check("addon, no priors -> active", rules.zero_dep_active(pz, []) is True)
check("1 approved prior in year -> still active", rules.zero_dep_active(pz, [prior()]) is True)
check("2 approved priors in year -> exhausted", rules.zero_dep_active(pz, [prior(), prior("CL-0902")]) is False)
check("2 priors but 1 outside policy year -> active",
      rules.zero_dep_active(pz, [prior(incident="2025-06-01"), prior("CL-0902")]) is True)
check("2 priors but 1 REJECTED -> active",
      rules.zero_dep_active(pz, [prior(status="REJECTED"), prior("CL-0902")]) is True)
check("2 priors but 1 AUTO_CLOSED -> active",
      rules.zero_dep_active(pz, [prior(status="AUTO_CLOSED"), prior("CL-0902")]) is True)
check("policy-year lower bound respected (prior before start_date ignored)",
      rules.zero_dep_active(pz, [prior(incident="2025-12-31"), prior("CL-0902", incident="2025-06-01")]) is True)
check("SETTLED counts as approved", rules.zero_dep_active(pz, [prior(status="SETTLED"), prior("CL-0902", status="APPROVED")]) is False)
check("current claim not self-counted: passing only OTHER claims keeps zero-dep",
      rules.zero_dep_active(pz, [prior()]) is True)

print("== compute_flags boundaries (B2) ==")
base_flags = dict(prior_claims=[], payout=5000)
def flags(**over):
    kw = {**base_flags, **over}
    return rules.compute_flags(kw.pop("policy", policy()), kw.pop("claim", claim()),
                               kw.pop("prior_claims"), kw.pop("payout"))

check("14 days after start -> EARLY_CLAIM (strict <15)",
      "EARLY_CLAIM" in flags(claim=claim(incident_date="2026-01-15", reported_at="2026-01-15T10:00:00")))
check("15 days after start -> no EARLY_CLAIM",
      "EARLY_CLAIM" not in flags(claim=claim(incident_date="2026-01-16", reported_at="2026-01-16T10:00:00")))
check("reported 7 days after incident -> no LATE_INTIMATION",
      "LATE_INTIMATION" not in flags(claim=claim(incident_date="2026-06-01", reported_at="2026-06-08T10:00:00")))
check("reported 8 days after incident -> LATE_INTIMATION",
      "LATE_INTIMATION" in flags(claim=claim(incident_date="2026-06-01", reported_at="2026-06-09T10:00:00")))
check("prior incident 3 days away -> DUPLICATE_SUSPECTED (inclusive)",
      "DUPLICATE_SUSPECTED" in flags(claim=claim(incident_date="2026-06-08"), prior_claims=[prior(incident="2026-06-05")]))
check("prior incident 4 days away -> no DUPLICATE",
      "DUPLICATE_SUSPECTED" not in flags(claim=claim(incident_date="2026-06-09"), prior_claims=[prior(incident="2026-06-05")]))
check("prior REJECTED -> never duplicate", "DUPLICATE_SUSPECTED" not in flags(
    claim=claim(incident_date="2026-06-08"), prior_claims=[prior(incident="2026-06-08", status="REJECTED")]))
check("prior AUTO_CLOSED -> never duplicate", "DUPLICATE_SUSPECTED" not in flags(
    claim=claim(incident_date="2026-06-08"), prior_claims=[prior(incident="2026-06-08", status="AUTO_CLOSED")]))
check("gross exactly 75% of IDV -> no TOTAL_LOSS (strict)",
      "TOTAL_LOSS_CANDIDATE" not in flags(claim=claim(estimate=[{"part_type": "labour", "amount_inr": 75000}])))
check("gross 75001 > 75% of 100000 -> TOTAL_LOSS",
      "TOTAL_LOSS_CANDIDATE" in flags(claim=claim(estimate=[{"part_type": "labour", "amount_inr": 75001}])))
check("theft never TOTAL_LOSS", "TOTAL_LOSS_CANDIDATE" not in flags(
    claim=claim(claim_type="theft", estimate=[{"part_type": "total", "amount_inr": 400000}])))
check("payout exactly 100000 -> no HIGH_VALUE (strict)", "HIGH_VALUE" not in flags(payout=100000))
check("payout 100001 -> HIGH_VALUE", "HIGH_VALUE" in flags(payout=100001))
check("zero-dep policy with 2 approved priors -> ZERO_DEP_EXHAUSTED",
      "ZERO_DEP_EXHAUSTED" in flags(policy=policy(zero_dep_addon=True),
                                    prior_claims=[prior(), prior("CL-0902")]))
check("zero-dep policy with 1 prior -> no ZERO_DEP_EXHAUSTED",
      "ZERO_DEP_EXHAUSTED" not in flags(policy=policy(zero_dep_addon=True), prior_claims=[prior()]))
check("no addon -> never ZERO_DEP_EXHAUSTED", "ZERO_DEP_EXHAUSTED" not in flags(prior_claims=[prior(), prior("CL-0902")]))

all6 = rules.compute_flags(policy(zero_dep_addon=True),
                           claim(incident_date="2026-01-10", reported_at="2026-01-25T10:00:00",
                                 estimate=[{"part_type": "labour", "amount_inr": 90000}]),
                           [prior(incident="2026-01-09"), prior("CL-0902", incident="2026-01-09")], 100001)
check("flag output order deterministic (official order)",
      all6 == ["EARLY_CLAIM", "LATE_INTIMATION", "DUPLICATE_SUSPECTED", "TOTAL_LOSS_CANDIDATE", "HIGH_VALUE", "ZERO_DEP_EXHAUSTED"],
      str(all6))

print("== ncb_at_stake (M-9) ==")
check("20% x 14000 = 2800", rules.ncb_at_stake(policy(ncb_percent=20, base_od_premium_inr=14000)) == 2800)
check("45% x 8500 = 3825", rules.ncb_at_stake(policy(ncb_percent=45, base_od_premium_inr=8500)) == 3825)
check("0% -> 0", rules.ncb_at_stake(policy(ncb_percent=0)) == 0)
check("33% x 100 = 33 (rounding)", rules.ncb_at_stake(policy(ncb_percent=33, base_od_premium_inr=100)) == 33)

print("== triage R-ordering ==")
def run_triage(**over):
    pol = over.pop("policy", policy())
    cl = over.pop("claim", claim())
    return rules.triage(pol, cl, over.pop("network", True), over.pop("prior_claims", []))

# R1 beats everything (claim also has exclusions AND missing docs)
r = run_triage(policy=policy(start_date="2026-07-01", end_date="2026-12-31"),
               claim=claim(incident_date="2026-06-01", documents_submitted=[], cause="mechanical_breakdown"))
check("R1 policy inactive beats R2/R3", r["status"] == "REJECT_RECOMMENDED" and r["flags"] == ["POLICY_INACTIVE"], str(r))
check("R1 payout 0", r["estimated_payable_inr"] == 0)
check("R1 notifications ACK only (no automatic reject notice)", r["notifications"] == ["ACK"], str(r["notifications"]))
check("R1 end-date boundary: incident ON end_date is ACTIVE",
      run_triage(policy=policy(start_date="2026-01-01", end_date="2026-06-01"),
                 claim=claim(incident_date="2026-06-01"))["status"] != "REJECT_RECOMMENDED")

# R2 beats R3/R4
r = run_triage(claim=claim(documents_submitted=[], cause="mechanical_breakdown"))
check("R2 exclusion beats missing docs", r["status"] == "REJECT_RECOMMENDED" and r["flags"] == ["EXCLUSION"], str(r))
check("R2 payout 0 + ACK only", r["estimated_payable_inr"] == 0 and r["notifications"] == ["ACK"])
for cause in ["electrical_fault", "wear_and_tear", "general wear"]:
    check(f"R2 cause '{cause}' excluded",
          run_triage(claim=claim(cause=cause))["status"] == "REJECT_RECOMMENDED")
check("R2 alcohol", run_triage(claim=claim(alcohol_involved=True))["status"] == "REJECT_RECOMMENDED")
check("R2 commercial use", run_triage(claim=claim(commercial_use=True))["status"] == "REJECT_RECOMMENDED")
check("R2 no licence", run_triage(claim=claim(driver_had_valid_licence=False))["status"] == "REJECT_RECOMMENDED")

# R3 beats R4: theft with missing FIR -> DOCS_PENDING
r = run_triage(claim=claim(claim_type="theft", documents_submitted=["RC", "DRIVING_LICENCE"],
                           estimate=[{"part_type": "total", "amount_inr": 400000}]))
check("R3 beats R4: theft missing FIR -> DOCS_PENDING", r["status"] == "DOCS_PENDING", str(r["status"]))
check("R3 exact missing list", r["missing_documents"] == ["FIR", "BOTH_KEYS"], str(r["missing_documents"]))
check("R3 payout still computed (L2)", r["estimated_payable_inr"] > 0)
check("R3 notifications ACK+DOCS_MISSING", r["notifications"] == ["ACK", "DOCS_MISSING"])

# R4
r = run_triage(claim=claim(claim_type="theft", documents_submitted=["RC", "DRIVING_LICENCE", "FIR", "BOTH_KEYS"],
                           estimate=[{"part_type": "total", "amount_inr": 400000}]))
check("R4 theft -> SENIOR_REVIEW", r["status"] == "SENIOR_REVIEW" and r["missing_documents"] == [])
r = run_triage(claim=claim(estimate=[{"part_type": "labour", "amount_inr": 90000}]))
check("R4 total loss -> SENIOR_REVIEW", r["status"] == "SENIOR_REVIEW" and "TOTAL_LOSS_CANDIDATE" in r["flags"])
r = run_triage(policy=policy(idv_inr=200000),  # IDV high enough that payout can exceed 100000
               claim=claim(estimate=[{"part_type": "labour", "amount_inr": 101100}]))
check("R4 high value (payout 100100) -> SENIOR_REVIEW", r["status"] == "SENIOR_REVIEW" and "HIGH_VALUE" in r["flags"], str(r))

# R5
r = run_triage(claim=claim(incident_date="2026-01-10", reported_at="2026-01-10T10:00:00"))
check("R5 early claim -> MANUAL_REVIEW", r["status"] == "MANUAL_REVIEW" and "EARLY_CLAIM" in r["flags"])

# R6: NCB at stake > payout
r = run_triage(policy=policy(ncb_percent=45, base_od_premium_inr=8500),  # stake 3825
               claim=claim(claim_type="glass", estimate=[{"part_type": "glass", "amount_inr": 4300}]))  # 4300-1000=3300
check("R6 payout 3300 < stake 3825 -> CUSTOMER_CONFIRMATION_PENDING",
      r["status"] == "CUSTOMER_CONFIRMATION_PENDING", str(r))
check("R6 adds NCB_ADVISORY flag", "NCB_ADVISORY" in r["flags"])
check("R6 notification NCB_ADVISORY", r["notifications"] == ["ACK", "NCB_ADVISORY"])
# equal payout == stake falls through to R7
r = run_triage(policy=policy(ncb_percent=33, base_od_premium_inr=10000),  # stake exactly 3300
               claim=claim(claim_type="glass", estimate=[{"part_type": "glass", "amount_inr": 4300}]))
check("R6 payout == stake falls through", r["status"] == "FAST_TRACK_APPROVED", str(r))
check("R6 fall-through has no NCB_ADVISORY", "NCB_ADVISORY" not in r["flags"])

# R7 boundaries
r = run_triage(claim=claim(estimate=[{"part_type": "glass", "amount_inr": 26000}]))  # 26000-1000 = 25000
check("R7 payout exactly 25000 + network -> FAST_TRACK_APPROVED", r["status"] == "FAST_TRACK_APPROVED", str(r))
check("R7 notification APPROVED", r["notifications"] == ["ACK", "APPROVED"])
r = run_triage(claim=claim(estimate=[{"part_type": "glass", "amount_inr": 26001}]))  # 25001
check("R7 payout 25001 network -> R8 MANUAL_REVIEW", r["status"] == "MANUAL_REVIEW", str(r))
r = run_triage(network=False, claim=claim(estimate=[{"part_type": "glass", "amount_inr": 26000}]))
check("R7 payout 25000 NON-network -> R8", r["status"] == "MANUAL_REVIEW", str(r))
check("R8 reason mentions manual review", "MANUAL_REVIEW" in r["reason"])

# reason strings present on every path
for name, rr in [("R3", run_triage(claim=claim(documents_submitted=[]))),
                 ("R7", run_triage(claim=claim(estimate=[{"part_type": "glass", "amount_inr": 26000}])))]:
    check(f"{name} reason is a human one-liner", isinstance(rr["reason"], str) and rr["reason"].startswith(name), rr["reason"])

print("== SLA: POST /api/admin/run-sla (seed data) ==")
s, _ = req("POST", "/api/admin/reset")
# Seed DOCS_PENDING: CL-0111 (rem=1, last_rem 12-09T10:00), CL-0112 (rem=1, 12-11T09:00),
# CL-0113 (rem=3, upd 11-20T10:00), CL-0114 (rem=3, upd 12-01T10:00).
# MANUAL_REVIEW CL-0115 (upd 12-10T09:00); SENIOR_REVIEW CL-0116 (upd 12-11T12:00).
s, r = req("POST", "/api/admin/run-sla", {"now": "2026-12-12T18:00:00"})
check("run-sla -> 200", s == 200, f"got {s}")
check("response shape exactly {'actions': [...]}",
      set(r) == {"actions"} and all(set(a) == {"claim_id", "action"} for a in r["actions"]), str(r))
got = [(a["claim_id"], a["action"]) for a in r["actions"]]
check("seed sweep at 2026-12-12T18:00 -> 3 deterministic actions",
      got == [("CL-0111", "REMINDER_SENT"), ("CL-0113", "AUTO_CLOSED"), ("CL-0115", "SLA_BREACH")], str(got))

s, r = req("POST", "/api/admin/run-sla", {"now": "not-a-time"})
check("invalid now -> 422", s == 422, f"got {s}")

print("== SLA: 72h S1 boundary (CL-0111, last_reminder 2026-12-09T10:00) ==")
req("POST", "/api/admin/reset")
s, r = req("POST", "/api/admin/run-sla", {"now": "2026-12-12T09:59:59"})
check("71h59m59s -> no reminder", not any(a["claim_id"] == "CL-0111" for a in r["actions"]), str(r))
req("POST", "/api/admin/reset")
s, r = req("POST", "/api/admin/run-sla", {"now": "2026-12-12T10:00:00"})
check("exactly 72h -> REMINDER_SENT", ("CL-0111", "REMINDER_SENT") in [(a["claim_id"], a["action"]) for a in r["actions"]], str(r))

print("== SLA: reminders cap + S2-before-S1 ==")
req("POST", "/api/admin/reset")
# CL-0113: rem=3, status_upd 2026-11-20T10:00, last_rem 2026-11-29T10:00.
# At 2026-12-05T10:00:00: S2 = exactly 15 days -> AUTO_CLOSED (S1 would also be due -> S2 wins).
s, r = req("POST", "/api/admin/run-sla", {"now": "2026-12-05T09:59:59"})
check("S2 15d boundary: 14d23h59m -> no action for CL-0113",
      not any(a["claim_id"] == "CL-0113" for a in r["actions"]), str(r))
s, r = req("POST", "/api/admin/run-sla", {"now": "2026-12-05T10:00:00"})
check("S2 exactly 15 days -> AUTO_CLOSED", ("CL-0113", "AUTO_CLOSED") in [(a["claim_id"], a["action"]) for a in r["actions"]], str(r))
check("S2 wins over S1 (no REMINDER_SENT for CL-0113)",
      not any(a["claim_id"] == "CL-0113" and a["action"] == "REMINDER_SENT" for a in r["actions"]))
# after AUTO_CLOSED, further sweeps must not touch the claim
s, r = req("POST", "/api/admin/run-sla", {"now": "2026-12-20T10:00:00"})
check("AUTO_CLOSED claim skipped by later sweeps", not any(a["claim_id"] == "CL-0113" for a in r["actions"]), str(r))

print("== SLA: S3 48h boundary (CL-0115 MANUAL_REVIEW, upd 2026-12-10T09:00) ==")
req("POST", "/api/admin/reset")
s, r = req("POST", "/api/admin/run-sla", {"now": "2026-12-12T09:00:00"})
check("S3 exactly 48h -> no breach (strict >)", not any(a["claim_id"] == "CL-0115" for a in r["actions"]), str(r))
s, r = req("POST", "/api/admin/run-sla", {"now": "2026-12-12T09:01:00"})
check("S3 48h+1min -> SLA_BREACH", ("CL-0115", "SLA_BREACH") in [(a["claim_id"], a["action"]) for a in r["actions"]], str(r))
req("POST", "/api/admin/reset")
s, r = req("POST", "/api/admin/run-sla", {"now": "2026-12-13T12:01:00"})
check("S3 also fires for SENIOR_REVIEW (CL-0116 at 48h+1m)",
      ("CL-0116", "SLA_BREACH") in [(a["claim_id"], a["action"]) for a in r["actions"]], str(r))
check("S3 never for DOCS_PENDING", not any(
    a["claim_id"] in ("CL-0111", "CL-0112", "CL-0114") and a["action"] == "SLA_BREACH" for a in r["actions"]), str(r))

print("== SLA: S1 reminder cap semantics / claim order determinism ==")
req("POST", "/api/admin/reset")
# CL-0114: rem=3 -> S1 blocked outright (reminders_sent < 3 fails); S2 not due (9 days < 15).
s, r = req("POST", "/api/admin/run-sla", {"now": "2026-12-10T10:00:00"})
check("CL-0114 (3 reminders, S2 not due) -> no action", not any(a["claim_id"] == "CL-0114" for a in r["actions"]), str(r))
actions_order = [a["claim_id"] for a in r["actions"]]
check("actions ordered by claim_id", actions_order == sorted(actions_order), str(actions_order))

print("== SLA: notifications persisted ==")
sys.path.insert(0, "backend")
from database import SessionLocal  # noqa: E402
import models as m  # noqa: E402
req("POST", "/api/admin/reset")
req("POST", "/api/admin/run-sla", {"now": "2026-12-12T18:00:00"})
db = SessionLocal()
tmpl = db.query(m.Notification.template).all()
db.close()
templates = [t for (t,) in tmpl]
check("AUTO_CLOSED notification row", "AUTO_CLOSED" in templates)
check("REMINDER notification row", "REMINDER" in templates)
check("SLA_BREACH notification row", "SLA_BREACH" in templates)

print("== POST /api/claims persists L2 fields (flags JSON, triage_reason) ==")
req("POST", "/api/admin/reset")
api_body = {
    "policy_no": "MP-1006", "claim_type": "accident", "incident_date": "2026-12-01",
    "reported_at": "2026-12-01T20:00:00", "garage_id": "G-01", "description": "test",
    "documents_submitted": ["RC", "DRIVING_LICENCE", "REPAIR_ESTIMATE", "PHOTOS"],
    "estimate": [{"item": "A", "part_type": "plastic", "amount_inr": 7000},
                 {"item": "B", "part_type": "paint", "amount_inr": 3000},
                 {"item": "C", "part_type": "labour", "amount_inr": 2000}],
}
s, r = req("POST", "/api/claims", api_body)
check("created", s == 200, f"{s} {r}")
db = SessionLocal()
row = db.get(m.Claim, r["claim_id"])
db.close()
check("flags JSON persisted and parseable", json.loads(row.flags) == [], row.flags)
check("triage_reason persisted", (row.triage_reason or "").startswith("R7"), row.triage_reason)
check("estimated_payable_inr persisted", row.estimated_payable_inr == r["estimated_payable_inr"])

print("== GET detail views consistent with POST payout (L2 persistence) ==")
req("POST", "/api/admin/reset")
s, r = req("POST", "/api/claims", api_body)
check("created", s == 200, f"{s} {r}")
cid = r["claim_id"]
post_payout = r["estimated_payable_inr"]

s, d = req("GET", f"/api/claims/{cid}?view=ops")
check("ops view -> 200", s == 200, str(s))
check("ops payout == POST payout", d.get("estimated_payable_inr") == post_payout,
      f"POST {post_payout} vs GET {d.get('estimated_payable_inr')}")
check("ops view exposes flags list", d.get("flags") == r["flags"], str(d.get("flags")))
check("ops view exposes triage_reason", isinstance(d.get("triage_reason"), str) and d["triage_reason"].startswith("R7"),
      str(d.get("triage_reason")))

s, d = req("GET", f"/api/claims/{cid}?view=customer")
check("customer payout == POST payout", d.get("estimated_payable_inr") == post_payout,
      f"POST {post_payout} vs GET {d.get('estimated_payable_inr')}")
check("customer view has NO flags key", "flags" not in d, str(d.get("flags")))
check("customer view has NO triage_reason key", "triage_reason" not in d, str(d.get("triage_reason")))
check("customer view still has no audit_trail", "audit_trail" not in d)

print("== fallback: seed claims get L2 payout computed on read (persisted column NULL) ==")
# CL-0115 (MP-1002, accident, incident 2026-11-18): reg 2021-03-15 -> 68 full
# months -> metal 40%. metal 16000*0.6=9600, plastic 5000*0.5=2500,
# paint 6000*0.75=4500, labour 6000 -> 22600-1000 = 21600. (L1 was 32000.)
s, d = req("GET", "/api/claims/CL-0115?view=ops")
check("seed CL-0115 L2 on read = 21600 (depreciation applied)", d.get("estimated_payable_inr") == 21600,
      f"got {d.get('estimated_payable_inr')}")
check("seed CL-0115 differs from L1 32000", d.get("estimated_payable_inr") != max(
    0, sum(e["amount_inr"] for e in d.get("estimate", [])) - 1000))

# CL-0112 (MP-1001, glass, zero-dep addon, no prior approved claims on the
# policy in 2026-08-10..2027-08-09 -> zero-dep active -> no depreciation):
# glass 0% + labour 0% -> 11000+1500-1000 = 11500.
s, d = req("GET", "/api/claims/CL-0112?view=ops")
check("seed CL-0112 L2 on read = 11500 (zero-dep glass)", d.get("estimated_payable_inr") == 11500,
      f"got {d.get('estimated_payable_inr')}")

# CL-0116 (theft, MP-1006 IDV 380000): theft pays IDV-1000 = 379000.
s, d = req("GET", "/api/claims/CL-0116?view=ops")
check("seed CL-0116 theft on read = 379000 (IDV-1000)", d.get("estimated_payable_inr") == 379000,
      f"got {d.get('estimated_payable_inr')}")

# CL-0111 (MP-1010, zero-dep addon, no priors -> active, no depreciation):
# 12000+3000+2500-1000 = 16500 (coincides with the L1 number).
s, d = req("GET", "/api/claims/CL-0111?view=ops")
seed_payout = d.get("estimated_payable_inr")
check("seed CL-0111 L2 on read = 16500 (zero-dep: no depreciation)", seed_payout == 16500,
      f"got {seed_payout}")
check("seed CL-0111 flags empty list (no L2 triage ran)", d.get("flags") == [], str(d.get("flags")))
check("seed CL-0111 triage_reason null", d.get("triage_reason") is None, str(d.get("triage_reason")))
s, d = req("GET", "/api/claims/CL-0111?view=customer")
check("seed CL-0111 customer payout same as ops", d.get("estimated_payable_inr") == seed_payout)
check("seed CL-0111 customer view has no flags key", "flags" not in d)

print("== regression: reset clean ==")
s, r = req("POST", "/api/admin/reset")
check("reset restores 12/11/13", r.get("policies") == 12 and r.get("garages") == 11 and r.get("claims") == 13, str(r))

print(f"\nL2 RESULTS: {PASS} passed, {FAIL} failed")
raise SystemExit(1 if FAIL else 0)

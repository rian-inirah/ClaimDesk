# Product note: ClaimDesk (one page)

Name: Harini Nair

## 1. Who I'm building for

**Priya, 34, whose car was rear-ended at a signal on Tuesday evening.** She is shaken, it is dark, and she has never filed a claim before. She does not know which documents matter, whether her policy covers this, or what happens next. The moment she is in: "something just hit my car and I need to know what to do *now*." Every screen must answer her three questions: am I covered, what do I need to give you, and when will I hear back.

**Ravi, claims officer at an ACKO desk, handling claim #200 of the day.** Most claims are simple; a few are not. His moment is: "what do I need to decide about this claim, and what did I already decide about the last one?" He needs a queue he can sort and filter in seconds, and a claim detail page where the answer is visible without scrolling through noise.

## 2. My bet

**A claim form that tells you what's missing before you submit, and a status timeline that tells you what happens next — instead of a black box.**

A typical claim form is one long page and ends with "we'll get back to you." ClaimDesk instead:

- verifies the policy and shows the *actual vehicle* ("Hyundai i20 · KA-01-AB-1234") before asking anything else, so customers trust they are in the right place;
- shows the document checklist required for their specific claim type as they file, and flags exactly what is missing — so "DOCS_PENDING" is never a surprise three days later;
- after submission, shows a plain-English timeline (Filed → Documents → Review → Decision) with "what we need from you" pinned at the top when something is pending.

Where you'll see it: the customer filing flow (steps 2 and 5), the tracking screen, and the ops queue's missing-documents column.

## 3. My two screens

**Customer — file & track (most important element: status timeline with "what we need from you")**

```
┌──────────────────────────────────────────────┐
│  ClaimDesk                        [Track]    │
├──────────────────────────────────────────────┤
│  Your claim CL-0117                          │
│  Hyundai i20 · KA-01-AB-1234                 │
│                                              │
│  ● Filed ─── ○ Documents ─── ○ Decision      │
│  Today      1 needed      up to 48 hrs       │
│                                              │
│  ⚠ We need from you:                         │
│     □ Repair estimate from the garage        │
│                                              │
│  What happens next: our team reviews your    │
│  documents within 48 hours.                  │
└──────────────────────────────────────────────┘
```

**Ops — claims queue (most important element: scannable list where unusual claims stand out)**

```
┌────────────────────────────────────────────────────────────┐
│ Claims (13)   [All] [Docs pending 4] [Review 2] [Theft 1]  │
│ Search: [ id / policy / reg no ____________]  Sort: [New]  │
├────────────────────────────────────────────────────────────┤
│ CL-0116  theft  MP-1006  KA-03-LM-4321  SENIOR_REVIEW  ⚑   │
│ CL-0115  accident MP-1002 KA-05-UV-5566 MANUAL_REVIEW      │
│ CL-0111  accident MP-1010 KA-01-AB-1234 DOCS_PENDING  2/4  │
│ ...                                                        │
└────────────────────────────────────────────────────────────┘
```

## 4. My assumptions

1. **"Or let the garage add them" (estimate lines):** we let the customer enter estimate lines optionally; a claim may be filed with an empty estimate. Assumption: the garage's estimate can be attached later through the ops desk.
2. **Photo upload scope:** the dataset has no photo objects, so we treat "PHOTOS" as a document the customer ticks, plus optional damage-photo uploads stored with the claim. Assumption: photos are supplementary evidence, not a hard gate for submission.
3. **Level 1 payout estimate:** we show the raw estimate total minus the ₹1,000 deductible, labelled "estimate before depreciation". Full depreciation/zero-dep rules are Level 2 and intentionally not pre-computed.

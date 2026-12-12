---
name: UI/UX Design
description: ClaimDesk customer journey and ops dashboard UX principles, screen-by-screen — load before building or changing any screen
---

## Two users, two moments (from PRODUCT_NOTE.md)

- **Customer:** someone on the worst day of their month. Answers three questions fast: am I covered, what do I need to give you, when will I hear back.
- **Ops:** claim #200 of the day. Needs to decide in seconds what changed, what's missing, what to do next.

## Customer app (:3000) screens

1. **Home** — two clear paths: File a claim / Track a claim. Reassuring copy, no jargon.
2. **File a claim** — stepped wizard, one concern per step:
   ① policy no + reg no → verified vehicle card (make, model, reg) before asking anything else — builds trust;
   ② claim type (accident/theft/flood/glass cards) + incident date + description + humane declarations ("Did the driver have a valid licence?");
   ③ garages (own city first, "Cashless" badge when `network: true`, "Pay & reimburse" otherwise);
   ④ document checklist per claim type — show what's still missing as they tick;
   ⑤ estimate lines (item / part type / amount, running total) — optional, may be empty (logged assumption);
   ⑥ damage photos with thumbnails — optional supplementary evidence (logged assumption);
   ⑦ review → submit → success screen: big claim ID + what happens next + track link.
3. **Track claim** — lookup by claim ID → status timeline (Filed → Documents → Review → Decision → Settled), "what we need from you" pinned when DOCS_PENDING with the exact missing docs, humanised event feed. Ops internal notes never appear here.

## Ops app (:3001) screens

1. **Queue** — status count chips (click to filter), search across claim ID / policy no / reg no / holder, type filter, sort by newest/status; table with status pills and a missing-docs count; proper empty state ("No claims match — clear filters").
2. **Claim detail** — header with status pill + actions; cards for customer/policy/vehicle/garage; documents panel (submitted vs required, missing in red); photo grid with lightbox; estimate table with totals; audit trail feed (actor, change, from→to, note, time); status dropdown + note box.

## Voice and states

- Plain English over insurance jargon; short sentences; numbers over prose (₹, dates).
- Every screen: loading, error and empty states; usable at 375px mobile width.
- Map statuses to customer language: DOCS_PENDING → "We need documents from you"; SENIOR_REVIEW → "A senior reviewer is checking"; REJECT_RECOMMENDED → "A specialist is reviewing your claim" (never auto-message rejections).

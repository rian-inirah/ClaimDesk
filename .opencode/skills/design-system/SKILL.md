---
name: Design System
description: ClaimDesk shared visual language — colours, typography, spacing, components and responsive patterns for both apps
---

## Principle

Two separate Vite apps, no shared package. Consistency comes from following this file, not from shared imports. Tailwind v4 (`@tailwindcss/vite`) if installed; otherwise plain CSS custom properties using the same tokens below. Function over decoration — this is a working claims desk, not a marketing site.

## Tokens

```css
--clr-bg: #f7f8fa;         /* page background */
--clr-surface: #ffffff;    /* cards */
--clr-border: #e3e6ea;
--clr-text: #1a2733;       /* primary text */
--clr-text-2: #5c6b7a;     /* secondary text */
--clr-accent: #0d5fff;     /* ACKO blue — primary actions, links */
--clr-success: #0a8a4a;    /* approved / settled */
--clr-warn: #b7791f;       /* pending / docs needed */
--clr-danger: #c53030;     /* rejected / missing docs */
--radius: 10px;
--space-1..6: 4 / 8 / 12 / 16 / 24 / 32px;
font: system-ui stack; base 15px; headings 600 weight.
```

## Status colours

| Status group | Colour |
|---|---|
| SETTLED, FAST_TRACK_APPROVED, APPROVED | success |
| DOCS_PENDING, CUSTOMER_CONFIRMATION_PENDING | warn |
| MANUAL_REVIEW, SENIOR_REVIEW | accent (outlined) |
| REJECTED, REJECT_RECOMMENDED | danger |
| AUTO_CLOSED | text-2 (grey) |

## Components (duplicate per app, keep identical)

- **StatusPill** — small rounded label, uppercase 11px, tinted background + coloured text.
- **Card** — surface, border, radius, `--space-4` padding.
- **Timeline** — vertical, dot per stage, filled = done, ring = current, grey = future; current stage shows a one-line "what happens next".
- **Table** (ops) — sticky header, row hover, monospace for IDs (CL-xxxx, MP-xxxx, reg nos).
- **Field/Label/Error** — label above input, error text in danger below, never colour alone (icon or text too).
- **Empty state** — one sentence + the action that fixes it.
- **Button** — primary (accent, white text), secondary (surface + border), destructive (danger) for reject actions only.

## Responsive

- Ops app is desk-first: min 1024px comfortable, still usable at 768px (table → horizontal scroll).
- Customer app is mobile-first: single column, 44px touch targets, wizard steps full-width; verify at 375px.
- No decorative animation; only 120ms hover/press transitions.

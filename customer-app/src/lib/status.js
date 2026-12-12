// Status → customer language. Never show rejection as final in customer copy —
// REJECT_RECOMMENDED means a specialist is still looking at it.
export const STATUS_INFO = {
  DOCS_PENDING: {
    label: "Documents needed",
    headline: "We need a few documents from you",
    next: "Send us the missing documents listed above and we'll start reviewing right away.",
  },
  MANUAL_REVIEW: {
    label: "Under review",
    headline: "Your claim is being reviewed",
    next: "Our team is reviewing your claim. We'll update you here — no need to call.",
  },
  SENIOR_REVIEW: {
    label: "Senior review",
    headline: "A senior reviewer is checking your claim",
    next: "A senior reviewer is giving your claim a closer look. This usually takes a little longer.",
  },
  CUSTOMER_CONFIRMATION_PENDING: {
    label: "Your confirmation needed",
    headline: "We need your confirmation",
    next: "Please confirm the details we've asked for so we can move your claim forward.",
  },
  APPROVED: {
    label: "Approved",
    headline: "Good news — your claim is approved",
    next: "We're arranging your payout or repair approval now.",
  },
  FAST_TRACK_APPROVED: {
    label: "Fast-track approved",
    headline: "Good news — your claim is fast-track approved",
    next: "We've approved your claim on the fast track. Payout is on its way.",
  },
  SETTLED: {
    label: "Settled",
    headline: "Your claim is settled",
    next: "Everything is complete. The payment has been made as approved.",
  },
  REJECT_RECOMMENDED: {
    label: "Specialist review",
    headline: "A specialist is reviewing your claim",
    next: "A specialist team is looking at some details of your claim. We'll contact you if we need anything.",
  },
  REJECTED: {
    label: "Decision issued",
    headline: "We've completed the review of your claim",
    next: "Please contact our support team to understand the decision and your options.",
  },
  AUTO_CLOSED: {
    label: "Closed",
    headline: "Your claim has been closed",
    next: "The claim was closed because we didn't hear back. Contact support to reopen it.",
  },
};

export function statusInfo(status) {
  return STATUS_INFO[status] || {
    label: status ? status.replaceAll("_", " ").toLowerCase() : "In progress",
    headline: "We're working on your claim",
    next: "We'll update you here as things progress.",
  };
}

// Colour group for StatusPill.
export function statusTone(status) {
  if (["SETTLED", "FAST_TRACK_APPROVED", "APPROVED"].includes(status)) return "success";
  if (["DOCS_PENDING", "CUSTOMER_CONFIRMATION_PENDING"].includes(status)) return "warn";
  if (["MANUAL_REVIEW", "SENIOR_REVIEW", "REJECT_RECOMMENDED"].includes(status)) return "accent";
  if (status === "REJECTED") return "danger";
  return "grey";
}

// Customer-facing journey stages for the tracking timeline.
export function journeyStages(claim) {
  const approved = ["APPROVED", "FAST_TRACK_APPROVED", "SETTLED", "REJECTED", "AUTO_CLOSED"].includes(claim.status);
  const reviewing = ["MANUAL_REVIEW", "SENIOR_REVIEW", "REJECT_RECOMMENDED"].includes(claim.status);
  const stages = [
    {
      key: "filed",
      title: "Claim filed",
      next: null,
      done: true,
    },
    {
      key: "documents",
      title: "Documents",
      next: claim.status === "DOCS_PENDING" ? "Send us the documents listed above." : null,
      done: claim.status !== "DOCS_PENDING",
    },
    {
      key: "review",
      title: "Review",
      next: reviewing ? statusInfo(claim.status).next : null,
      done: approved,
    },
    {
      key: "decision",
      title: "Decision",
      next: null,
      done: approved,
    },
    {
      key: "settled",
      title: "Settled",
      next: null,
      done: claim.status === "SETTLED",
    },
  ];
  // First not-done stage is "current".
  let current = false;
  for (const stage of stages) {
    if (!stage.done && !current) {
      stage.current = true;
      current = true;
    } else {
      stage.current = false;
    }
    delete stage.done;
  }
  return stages;
}

export const CLAIM_TYPE_LABELS = {
  accident: "Accident",
  theft: "Theft",
  flood: "Flood",
  glass: "Glass damage",
};

export const EVENT_LINES = {
  CREATED: "You filed this claim",
  STATUS_CHANGED: "Status updated",
  NOTE_ADDED: "An update was added",
};

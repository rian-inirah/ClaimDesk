// Required documents per claim type — mirrors serializers.REQUIRED_DOCS in the backend.
export const REQUIRED_DOCS = {
  accident: ["RC", "DRIVING_LICENCE", "REPAIR_ESTIMATE", "PHOTOS"],
  theft: ["RC", "DRIVING_LICENCE", "FIR", "BOTH_KEYS"],
  flood: ["RC", "PHOTOS", "REPAIR_ESTIMATE"],
  glass: ["RC", "PHOTOS", "REPAIR_ESTIMATE"],
};

export const DOC_INFO = {
  RC: {
    label: "Registration certificate (RC)",
    desc: "The blue booklet that came with your car.",
  },
  DRIVING_LICENCE: {
    label: "Driving licence",
    desc: "A valid licence for whoever was driving.",
  },
  REPAIR_ESTIMATE: {
    label: "Repair estimate",
    desc: "The garage's written estimate of repair costs, if you have one.",
  },
  PHOTOS: {
    label: "Photos of the damage",
    desc: "Clear photos of the damaged parts — you can add these in the next step.",
  },
  FIR: {
    label: "Police FIR copy",
    desc: "The first information report filed with the police after the theft.",
  },
  BOTH_KEYS: {
    label: "Both car keys",
    desc: "We'll need confirmation that both original keys are accounted for.",
  },
};

export function requiredDocs(claimType) {
  return REQUIRED_DOCS[claimType] || [];
}

export function docLabel(code) {
  return DOC_INFO[code]?.label || code;
}

export function docDesc(code) {
  return DOC_INFO[code]?.desc || "";
}

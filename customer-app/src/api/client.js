// The ONLY place fetch calls live. Every helper returns parsed JSON or throws
// an Error carrying the backend `detail` string (or a friendly fallback).

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(path, {
      headers:
        options.body instanceof FormData
          ? undefined // browser sets multipart Content-Type + boundary
          : options.body
            ? { "Content-Type": "application/json" }
            : undefined,
      ...options,
    });
  } catch {
    throw new Error("We couldn't reach the server. Please check your connection and try again.");
  }
  if (!res.ok) {
    let detail = `Something went wrong (error ${res.status}).`;
    try {
      const body = await res.json();
      if (body && body.detail) {
        detail = typeof body.detail === "string"
          ? body.detail
          : "Some details are missing or invalid. Please check your answers and try again.";
      }
    } catch {
      // keep fallback detail
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// ---- M2 read APIs ----

export function verifyPolicy(policyNo, regNo) {
  return request("/api/policies/verify", {
    method: "POST",
    body: JSON.stringify({
      policy_no: policyNo.trim().toUpperCase(),
      reg_no: regNo.trim().toUpperCase(),
    }),
  });
}

export function getGarages() {
  return request("/api/garages");
}

// ---- M3 claim creation ----

export function createClaim(payload) {
  return request("/api/claims", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// Customer-safe detail: no internal notes, no ops audit trail.
export function getClaim(claimId) {
  const id = claimId.trim().toUpperCase();
  return request(`/api/claims/${encodeURIComponent(id)}?view=customer`);
}

// ---- M5 photos ----

export function uploadPhoto(claimId, file) {
  const id = claimId.trim().toUpperCase();
  const data = new FormData();
  data.append("file", file);
  return request(`/api/claims/${encodeURIComponent(id)}/photos`, {
    method: "POST",
    body: data,
  });
}

export function photoUrl(photo) {
  return `/api/photos/${photo.id}`;
}

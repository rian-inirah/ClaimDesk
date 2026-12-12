// The ONLY place fetch calls live. Every helper returns parsed JSON or throws
// an Error carrying the backend `detail` string (or a friendly fallback).

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(path, {
      headers: options.body ? { "Content-Type": "application/json" } : undefined,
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
  return request(`/api/claims/${encodeURIComponent(id)}?view=customer`).then((claim) =>
    mergeMockPhotos(claim),
  );
}

// ---- M5 photos ----
// MOCK M5 — replace with real endpoint.
// The backend does not yet expose POST /api/claims/{id}/photos or
// GET /api/photos/{id}, so uploaded photos are held in memory as object URLs.
// When the real API lands, uploadPhoto() should POST multipart to
// /api/claims/{id}/photos and photoUrl(id) should return /api/photos/{id};
// mergeMockPhotos becomes a no-op.

const mockPhotos = new Map(); // claim_id → [{ id, filename, url }]

export function uploadPhoto(claimId, file) {
  const id = claimId.trim().toUpperCase();
  const entry = {
    id: `mock-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    filename: file.name,
    content_type: file.type,
    size_bytes: file.size,
    url: URL.createObjectURL(file),
  };
  const list = mockPhotos.get(id) || [];
  list.push(entry);
  mockPhotos.set(id, list);
  return Promise.resolve({ id: entry.id, filename: entry.filename });
}

export function removeMockPhoto(claimId, photoId) {
  const id = claimId.trim().toUpperCase();
  mockPhotos.set(id, (mockPhotos.get(id) || []).filter((p) => p.id !== photoId));
}

// Photos already uploaded this session for a claim that was created but whose
// uploads happened before getClaim — merged into the detail response.
function mergeMockPhotos(claim) {
  const stored = mockPhotos.get(claim.claim_id);
  if (!stored || stored.length === 0) return claim;
  const existing = new Set(claim.photos.map((p) => String(p.id)));
  const extra = stored
    .filter((p) => !existing.has(String(p.id)))
    .map((p) => ({ ...p, mock: true, uploaded_at: new Date().toISOString() }));
  return { ...claim, photos: [...claim.photos, ...extra] };
}

export function photoUrl(photo) {
  // Real backend photos will be served by GET /api/photos/{id}.
  if (photo && photo.mock && photo.url) return photo.url;
  return `/api/photos/${photo.id}`;
}

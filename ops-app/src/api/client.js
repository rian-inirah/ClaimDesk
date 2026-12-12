// The ONLY module in the ops app that talks to the network.
// All calls go through the Vite proxy at /api (backend on :8000).

async function request(path, options) {
  const res = await fetch(path, options)
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`
    try {
      const body = await res.json()
      if (body?.detail) detail = body.detail
    } catch {
      /* non-JSON error body — keep generic detail */
    }
    const err = new Error(detail)
    err.status = res.status
    throw err
  }
  return res.json()
}

export async function fetchHealth() {
  return request('/api/health')
}

export async function fetchClaims({ q, status, claim_type } = {}) {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (status) params.set('status', status)
  if (claim_type) params.set('claim_type', claim_type)
  const qs = params.toString()
  return request(`/api/claims${qs ? `?${qs}` : ''}`)
}

export async function fetchClaimDetail(id) {
  return request(`/api/claims/${encodeURIComponent(id)}?view=ops`)
}

export function claimPhotoUrl(photoId) {
  return `/api/photos/${encodeURIComponent(photoId)}`
}

// PATCH /api/claims/{id}/status — body { status, note?, approved_amount_inr? }
// Returns the full ops-view claim detail (including audit_trail).
export async function updateClaimStatus(claimId, { status, note, approved_amount_inr } = {}) {
  const body = { status }
  if (note && note.trim()) body.note = note.trim()
  if (approved_amount_inr !== undefined && approved_amount_inr !== null && approved_amount_inr !== '') {
    body.approved_amount_inr = Math.trunc(Number(approved_amount_inr))
  }
  return request(`/api/claims/${encodeURIComponent(claimId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

// POST /api/claims/{id}/notes — body { note } (1..2000 chars).
// Returns the created event object; NOTE_ADDED events appear only in the ops audit trail.
export async function addClaimNote(claimId, note) {
  return request(`/api/claims/${encodeURIComponent(claimId)}/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ note }),
  })
}

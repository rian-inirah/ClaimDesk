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

// --- Mocked M4 endpoints (swap when backend ships them) -----------------
import { mockUpdateClaimStatus, mockAddClaimNote } from './mockEndpoints.js'

export async function updateClaimStatus(claim, payload) {
  return mockUpdateClaimStatus(claim, payload)
}

export async function addClaimNote(claim, payload) {
  return mockAddClaimNote(claim, payload)
}

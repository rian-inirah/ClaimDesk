// Local mocks for backend endpoints that are NOT live yet (M4).
// Isolated here so each can be swapped for a real fetch one-for-one.

// TODO: replace with real PATCH /api/claims/{id}/status once M4 ships.
export async function mockUpdateClaimStatus(claim, payload) {
  await sleep(400)
  if (!claim) throw new Error('Claim not found.')
  const { new_status, note } = payload || {}
  const now = new Date().toISOString()
  const event = {
    id: `local-${Date.now()}`,
    event_type: 'STATUS_CHANGED',
    actor: 'ops.user',
    from_status: claim.status,
    to_status: new_status,
    note: note || null,
    created_at: now,
  }
  return {
    ...claim,
    status: new_status,
    status_updated_at: now,
    audit_trail: [...(claim.audit_trail || []), event],
  }
}

// TODO: replace with real POST /api/claims/{id}/notes once M4 ships.
export async function mockAddClaimNote(claim, payload) {
  await sleep(400)
  if (!claim) throw new Error('Claim not found.')
  const now = new Date().toISOString()
  const event = {
    id: `local-${Date.now()}`,
    event_type: 'NOTE_ADDED',
    actor: 'ops.user',
    from_status: claim.status,
    to_status: claim.status,
    note: payload?.note ?? '',
    created_at: now,
  }
  return {
    ...claim,
    audit_trail: [...(claim.audit_trail || []), event],
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

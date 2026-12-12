import { useCallback, useEffect, useRef, useState } from 'react'
import { addClaimNote, claimPhotoUrl, fetchClaimDetail, updateClaimStatus } from '../api/client.js'
import {
  docLabel,
  formatDate,
  formatDateTime,
  formatINR,
  titleCase,
} from '../lib/format.js'
import StatusPill from '../components/StatusPill.jsx'
import Card from '../components/Card.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { ErrorState } from '../components/Feedback.jsx'
import PhotoLightbox from '../components/PhotoLightbox.jsx'
import Timeline from '../components/Timeline.jsx'
import { useToast } from '../components/Toast.jsx'
import { CheckIcon, CrossIcon } from '../components/Icons.jsx'

const NOTE_MAX = 2000

const STATUS_GROUPS = [
  {
    label: 'Approve / pay',
    statuses: ['APPROVED', 'FAST_TRACK_APPROVED', 'SETTLED'],
  },
  {
    label: 'Ask the customer',
    statuses: ['DOCS_PENDING', 'CUSTOMER_CONFIRMATION_PENDING'],
  },
  {
    label: 'Review',
    statuses: ['MANUAL_REVIEW', 'SENIOR_REVIEW'],
  },
  {
    label: 'Reject / close',
    statuses: ['REJECT_RECOMMENDED', 'REJECTED', 'AUTO_CLOSED'],
  },
]

const AMOUNT_STATUSES = ['APPROVED', 'SETTLED', 'REJECTED']

function KV({ items }) {
  return (
    <dl className="kv">
      {items.map(([k, v, cls]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd className={cls || ''}>{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

function DocumentsPanel({ required, submitted }) {
  const requiredDocs = required || []
  const submittedSet = new Set(submitted || [])
  if (requiredDocs.length === 0) {
    return <EmptyState message="No documents are required for this claim type." />
  }
  return (
    <ul className="doc-list">
      {requiredDocs.map((doc) => {
        const ok = submittedSet.has(doc)
        return (
          <li key={doc}>
            <span
              className={`doc-list__icon ${ok ? 'doc-list__icon--ok' : 'doc-list__icon--missing'}`}
              aria-hidden="true"
            >
              {ok ? <CheckIcon size={14} /> : <CrossIcon size={14} />}
            </span>
            <span>{docLabel(doc)}</span>
            <span className={`doc-list__state ${ok ? '' : 'doc-list__state--missing'}`}>
              {ok ? 'Submitted' : 'Missing'}
            </span>
          </li>
        )
      })}
      {(submitted || [])
        .filter((d) => !requiredDocs.includes(d))
        .map((extra) => (
          <li key={extra}>
            <span className="doc-list__icon doc-list__icon--ok" aria-hidden="true">
              <CheckIcon size={14} />
            </span>
            <span>{docLabel(extra)}</span>
            <span className="doc-list__state">Extra</span>
          </li>
        ))}
    </ul>
  )
}

function PhotosPanel({ photos }) {
  const [lightbox, setLightbox] = useState(null)
  if (!photos || photos.length === 0) {
    return (
      <EmptyState
        message="No damage photos uploaded yet."
        hint="Photos the customer adds will appear here."
      />
    )
  }
  return (
    <>
      <div className="photo-grid">
        {photos.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setLightbox({ ...p, src: claimPhotoUrl(p.id) })}
            aria-label={`Open photo ${p.filename}`}
          >
            <img src={claimPhotoUrl(p.id)} alt={p.filename} loading="lazy" />
          </button>
        ))}
      </div>
      {lightbox ? <PhotoLightbox photo={lightbox} onClose={() => setLightbox(null)} /> : null}
    </>
  )
}

function EstimatePanel({ estimate, estimateTotal, estimatedPayable, approvedAmount }) {
  if (!estimate || estimate.length === 0) {
    return <EmptyState message="No repair estimate has been added for this claim yet." />
  }
  return (
    <div className="table-wrap table-wrap--flush">
      <table className="estimate-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Part type</th>
            <th className="amount">Amount</th>
          </tr>
        </thead>
        <tbody>
          {estimate.map((row, i) => (
            <tr key={`${row.item}-${i}`}>
              <td>{row.item}</td>
              <td>{titleCase(row.part_type)}</td>
              <td className="amount mono">{formatINR(row.amount_inr)}</td>
            </tr>
          ))}
          <tr className="estimate-total">
            <td colSpan={2}>Estimate total</td>
            <td className="amount mono">{formatINR(estimateTotal)}</td>
          </tr>
          <tr>
            <td colSpan={2}>
              Estimated payable <span className="cell-sub-inline">(before depreciation)</span>
            </td>
            <td className="amount mono">{formatINR(estimatedPayable)}</td>
          </tr>
          {approvedAmount != null ? (
            <tr className="estimate-total">
              <td colSpan={2}>Approved amount</td>
              <td className="amount mono estimate-approved">{formatINR(approvedAmount)}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  )
}

function DeclarationRow({ label, value, concern }) {
  const display =
    typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value ? titleCase(value) : '—'
  const cls = concern ? 'flag-danger' : ''
  return (
    <div className="declaration">
      <span className="declaration__label">{label}</span>
      <span className={`declaration__value ${cls}`}>{display}</span>
    </div>
  )
}

// Level 2 scaffolding: renders assessment-engine fields only when the backend
// provides them. Nothing is computed client-side.
function PayoutAssessment({ claim }) {
  const sections = [
    { key: 'depreciation_breakdown', title: 'Depreciation breakdown' },
    { key: 'payout_calculation', title: 'Payout calculation' },
    { key: 'flags', title: 'Flags' },
    { key: 'decision_explanation', title: 'Decision explanation' },
    { key: 'sla', title: 'SLA' },
  ]
  const present = sections.filter((s) => claim[s.key] !== undefined && claim[s.key] !== null)
  // `triage` (object) was the original guess; the serializer actually returns
  // the triage DECISION as `triage_reason` (string) — e.g.
  // "R5: LATE_INTIMATION -> MANUAL_REVIEW".
  const hasTriage = Boolean(claim.triage_reason) || Boolean(claim.triage)
  if (present.length === 0 && !hasTriage) {
    return <p className="payout-empty">Payout assessment will appear once the assessment engine runs.</p>
  }
  return (
    <div className="payout">
      {hasTriage ? (
        <div className="payout__section">
          <h4 className="payout__title">Triage decision</h4>
          {claim.triage_reason ? (
            <p className="payout__reason">{claim.triage_reason}</p>
          ) : (
            <pre className="payout__data">{JSON.stringify(claim.triage, null, 2)}</pre>
          )}
        </div>
      ) : null}
      {present.map((s) => (
        <div key={s.key} className="payout__section">
          <h4 className="payout__title">{s.title}</h4>
          <pre className="payout__data">{JSON.stringify(claim[s.key], null, 2)}</pre>
        </div>
      ))}
    </div>
  )
}

function SkeletonWorkspace() {
  return (
    <div className="detail-cols" aria-hidden="true">
      <div>
        <div className="card">
          <div className="skeleton" />
          <div className="skeleton" />
          <div className="skeleton skeleton--short" />
        </div>
        <div className="cards-grid detail-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card">
              <div className="skeleton" />
              <div className="skeleton skeleton--short" />
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="card">
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      </div>
    </div>
  )
}

function ConfirmDialog({ claim, newStatus, note, amount, busy, error, onConfirm, onCancel }) {
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  return (
    <div className="dialog-overlay" onClick={busy ? undefined : onCancel}>
      <div
        className="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="confirm-title" className="dialog__title">
          Change {claim.claim_id} to {titleCase(newStatus)}?
        </h3>
        <p className="dialog__text">
          {claim.claim_id} will move from <strong>{claim.status}</strong> to{' '}
          <strong>{newStatus}</strong>. This is logged in the audit trail immediately.
        </p>
        {amount !== '' && amount != null ? (
          <p className="dialog__text">
            Approved amount: <strong className="mono">{formatINR(Number(amount))}</strong>
          </p>
        ) : null}
        {note ? (
          <p className="dialog__text dialog__note">
            <span className="dialog__note-label">Note preview</span>“{note}”
          </p>
        ) : null}
        {error ? (
          <p className="dialog__error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn--primary" onClick={onConfirm} disabled={busy}>
            {busy ? 'Applying…' : 'Confirm change'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function ClaimDetailScreen({ claimId }) {
  const [claim, setClaim] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  const [newStatus, setNewStatus] = useState('')
  const [statusNote, setStatusNote] = useState('')
  const [amount, setAmount] = useState('')
  const [noteText, setNoteText] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState(null)
  const [noteBusy, setNoteBusy] = useState(false)
  const claimIdRef = useRef(claimId)
  claimIdRef.current = claimId

  const toast = useToast()

  useEffect(() => {
    let alive = true
    setLoading(true)
    fetchClaimDetail(claimId)
      .then((data) => {
        if (!alive) return
        setClaim(data)
        setNewStatus(data.status)
        setError(null)
      })
      .catch((e) => alive && setError(e))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [claimId, reloadTick])

  // Refresh once when the tab becomes visible again, so a claim another ops
  // desk (or the rules engine) changed never shows a stale status. One fetch
  // per return-to-tab — no polling.
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible' && claimIdRef.current) {
        setReloadTick((t) => t + 1)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [])

  const amountNeeded = AMOUNT_STATUSES.includes(newStatus)

  const openConfirm = useCallback(() => {
    setDialogError(null)
    setConfirmOpen(true)
  }, [])

  const handleConfirmStatus = useCallback(async () => {
    if (!claim || !newStatus || newStatus === claim.status) return
    setBusy(true)
    setDialogError(null)
    try {
      const updated = await updateClaimStatus(claimId, {
        status: newStatus,
        note: statusNote,
        approved_amount_inr: amountNeeded && amount !== '' ? Number(amount) : undefined,
      })
      setClaim(updated)
      setStatusNote('')
      setAmount('')
      setConfirmOpen(false)
      toast.success(`Status updated to ${titleCase(newStatus)}.`)
    } catch (e) {
      setDialogError(e.message)
    } finally {
      setBusy(false)
    }
  }, [claim, claimId, newStatus, statusNote, amount, amountNeeded, toast])

  const handleAddNote = useCallback(async () => {
    if (!noteText.trim()) return
    setNoteBusy(true)
    try {
      await addClaimNote(claimId, noteText.trim())
      setNoteText('')
      const updated = await fetchClaimDetail(claimId)
      setClaim(updated)
      toast.success('Internal note added.')
    } catch (e) {
      toast.error(`Couldn't add note — ${e.message}`)
    } finally {
      setNoteBusy(false)
    }
  }, [claimId, noteText, toast])

  if (loading) return <SkeletonWorkspace />

  if (error) {
    const is404 = error.status === 404
    return (
      <div className="card">
        <ErrorState
          message={is404 ? `Claim ${claimId} wasn't found.` : `Couldn't load claim — ${error.message}`}
          onRetry={is404 ? undefined : () => setReloadTick((t) => t + 1)}
        />
        <div style={{ textAlign: 'center', marginTop: 'var(--space-3)' }}>
          <a href="#/queue" className="back-link">
            ← Back to claims queue
          </a>
        </div>
      </div>
    )
  }

  if (!claim) return null

  const d = claim.declarations || {}
  const statusChanged = newStatus !== claim.status
  const missing = claim.missing_documents?.length ?? 0

  return (
    <div className="detail">
      <div className="detail-cols">
        <div className="detail__main">
          <div className="card detail-head">
            <div className="detail-head__row">
              <span className="mono detail-head__id">{claim.claim_id}</span>
              <StatusPill status={claim.status} />
              {missing > 0 ? (
                <span className="pill pill--danger">{missing} docs missing</span>
              ) : null}
            </div>
            <div className="detail-head__sub">
              {claim.holder_first_name} · {claim.make_model} · <span className="mono">{claim.reg_no}</span> ·{' '}
              reported {formatDateTime(claim.reported_at)}
            </div>
          </div>

          <div className="cards-grid detail-grid">
            <Card title="Customer & policy">
              <KV
                items={[
                  ['Holder', claim.holder_first_name],
                  ['Policy no', <span className="mono" key="p">{claim.policy_no}</span>],
                  ['Cover start', formatDate(claim.policy_start_date)],
                  ['Cover end', formatDate(claim.policy_end_date)],
                  ['IDV', formatINR(claim.idv_inr)],
                  ['Zero-dep addon', claim.zero_dep_addon ? 'Yes' : 'No'],
                  ['NCB', claim.ncb_percent != null ? `${claim.ncb_percent}%` : '—'],
                ]}
              />
            </Card>
            <Card title="Vehicle">
              <KV
                items={[
                  ['Make & model', claim.make_model],
                  ['Reg no', <span className="mono" key="r">{claim.reg_no}</span>],
                  ['First registered', formatDate(claim.vehicle_first_registration_date)],
                ]}
              />
            </Card>
            <Card title="Incident">
              <KV
                items={[
                  ['Date', formatDate(claim.incident_date)],
                  ['Type', titleCase(claim.claim_type)],
                ]}
              />
              <div className="declarations">
                <DeclarationRow
                  label="Valid licence"
                  value={d.driver_had_valid_licence}
                  concern={d.driver_had_valid_licence === false}
                />
                <DeclarationRow
                  label="Alcohol involved"
                  value={d.alcohol_involved}
                  concern={d.alcohol_involved === true}
                />
                <DeclarationRow
                  label="Commercial use"
                  value={d.commercial_use}
                  concern={d.commercial_use === true}
                />
                <DeclarationRow label="Cause" value={d.cause} />
              </div>
            </Card>
            <Card title="Garage">
              <KV
                items={[
                  ['Garage', claim.garage_name],
                  ['City', claim.garage_city],
                  [
                    'Network',
                    claim.garage_network ? (
                      <span className="badge badge--cashless" key="n">Cashless</span>
                    ) : (
                      <span className="badge" key="n">Pay &amp; reimburse</span>
                    ),
                  ],
                ]}
              />
            </Card>
          </div>

          <Card title="Payout assessment" className="detail-block">
            <PayoutAssessment claim={claim} />
          </Card>

          <Card title="Documents" className="detail-block">
            <DocumentsPanel required={claim.documents_required} submitted={claim.documents_submitted} />
          </Card>

          <Card title="Damage photos" className="detail-block">
            <PhotosPanel photos={claim.photos} />
          </Card>

          <Card title="Repair estimate" className="detail-block">
            <EstimatePanel
              estimate={claim.estimate}
              estimateTotal={claim.estimate_total_inr}
              estimatedPayable={claim.estimated_payable_inr}
              approvedAmount={claim.approved_amount_inr}
            />
          </Card>

          <Card title="Activity & audit" className="detail-block">
            <p className="audit-intro">
              Internal ops trail — includes notes the customer never sees.
            </p>
            <Timeline events={claim.audit_trail} />
          </Card>
        </div>

        <aside className="detail__rail">
          <div className="rail-sticky">
            <Card title="Actions">
              <div className="action-panel">
                <div className="field">
                  <label htmlFor="status-select">Update status</label>
                  <select
                    id="status-select"
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    disabled={busy || noteBusy}
                  >
                    {STATUS_GROUPS.map((g) => (
                      <optgroup key={g.label} label={g.label}>
                        {g.statuses.map((s) => (
                          <option key={s} value={s}>
                            {titleCase(s)}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                {amountNeeded ? (
                  <div className="field">
                    <label htmlFor="approved-amount">Approved amount (₹)</label>
                    <input
                      id="approved-amount"
                      type="number"
                      min="0"
                      step="1"
                      placeholder="e.g. 4000"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      disabled={busy}
                    />
                  </div>
                ) : null}

                <div className="field">
                  <label htmlFor="status-note">Note (optional, logged in audit trail)</label>
                  <textarea
                    id="status-note"
                    rows={2}
                    maxLength={NOTE_MAX}
                    placeholder="Why is the status changing?"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    disabled={busy}
                  />
                </div>

                <button
                  type="button"
                  className="btn btn--primary btn--block"
                  onClick={openConfirm}
                  disabled={busy || !statusChanged}
                >
                  {busy ? 'Applying…' : 'Apply status change'}
                </button>

                <hr className="rail-divider" />

                <div className="field">
                  <label htmlFor="claim-note">Add internal note</label>
                  <textarea
                    id="claim-note"
                    rows={3}
                    maxLength={NOTE_MAX}
                    placeholder="Add a note for the ops desk…"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    disabled={noteBusy}
                  />
                  <span className="field__counter">{noteText.length}/{NOTE_MAX}</span>
                </div>
                <button
                  type="button"
                  className="btn btn--secondary btn--block"
                  onClick={handleAddNote}
                  disabled={noteBusy || !noteText.trim()}
                >
                  {noteBusy ? 'Adding…' : 'Add note'}
                </button>
              </div>
            </Card>
          </div>
        </aside>
      </div>

      {confirmOpen ? (
        <ConfirmDialog
          claim={claim}
          newStatus={newStatus}
          note={statusNote}
          amount={amountNeeded ? amount : ''}
          busy={busy}
          error={dialogError}
          onConfirm={handleConfirmStatus}
          onCancel={() => {
            if (!busy) {
              setConfirmOpen(false)
              setDialogError(null)
            }
          }}
        />
      ) : null}
    </div>
  )
}

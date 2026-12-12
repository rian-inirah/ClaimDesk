import { useCallback, useEffect, useState } from 'react'
import { addClaimNote, claimPhotoUrl, fetchClaimDetail, updateClaimStatus } from '../api/client.js'
import {
  STATUSES,
  STATUS_META,
  docLabel,
  formatDate,
  formatDateTime,
  formatINR,
  titleCase,
} from '../lib/format.js'
import StatusPill from '../components/StatusPill.jsx'
import Card from '../components/Card.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { ErrorState, Spinner } from '../components/Feedback.jsx'
import PhotoLightbox from '../components/PhotoLightbox.jsx'
import Timeline from '../components/Timeline.jsx'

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
              {ok ? '✓' : '✗'}
            </span>
            <span>{docLabel(doc)}</span>
            <span style={{ marginLeft: 'auto', color: 'var(--clr-text-2)', fontSize: 12 }}>
              {ok ? 'Submitted' : 'Missing'}
            </span>
          </li>
        )
      })}
      {submitted.filter((d) => !requiredDocs.includes(d)).map((extra) => (
        <li key={extra}>
          <span className="doc-list__icon doc-list__icon--ok" aria-hidden="true">
            ✓
          </span>
          <span>{docLabel(extra)}</span>
          <span style={{ marginLeft: 'auto', color: 'var(--clr-text-2)', fontSize: 12 }}>
            Extra
          </span>
        </li>
      ))}
    </ul>
  )
}

function PhotosPanel({ photos }) {
  const [lightbox, setLightbox] = useState(null)
  if (!photos || photos.length === 0) {
    return <EmptyState message="No damage photos uploaded yet." />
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
    <div className="table-wrap" style={{ border: 'none' }}>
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
              Estimated payable{' '}
              <span style={{ color: 'var(--clr-text-2)', fontWeight: 400 }}>
                (before depreciation)
              </span>
            </td>
            <td className="amount mono">{formatINR(estimatedPayable)}</td>
          </tr>
          {approvedAmount != null ? (
            <tr className="estimate-total">
              <td colSpan={2}>Approved amount</td>
              <td className="amount mono" style={{ color: 'var(--clr-success)' }}>
                {formatINR(approvedAmount)}
              </td>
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
    <div style={{ display: 'flex', gap: 'var(--space-3)', padding: '4px 0', fontSize: 14 }}>
      <span style={{ color: 'var(--clr-text-2)', minWidth: 150 }}>{label}</span>
      <span className={cls}>{display}</span>
    </div>
  )
}

export default function ClaimDetailScreen({ claimId }) {
  const [claim, setClaim] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  // Action form state
  const [newStatus, setNewStatus] = useState('')
  const [statusNote, setStatusNote] = useState('')
  const [noteText, setNoteText] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null) // {kind:'success'|'error', msg}

  useEffect(() => {
    let alive = true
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

  const handleUpdateStatus = useCallback(async () => {
    if (!claim || !newStatus || newStatus === claim.status) return
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await updateClaimStatus(claim, { new_status: newStatus, note: statusNote })
      setClaim(updated)
      setStatusNote('')
      setFeedback({
        kind: 'success',
        msg: `Status updated to ${STATUS_META[newStatus]?.label || newStatus}.`,
      })
    } catch (e) {
      setFeedback({ kind: 'error', msg: `Couldn't update status — ${e.message}` })
    } finally {
      setBusy(false)
    }
  }, [claim, newStatus, statusNote])

  const handleAddNote = useCallback(async () => {
    if (!claim || !noteText.trim()) return
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await addClaimNote(claim, { note: noteText.trim() })
      setClaim(updated)
      setNoteText('')
      setFeedback({ kind: 'success', msg: 'Internal note added.' })
    } catch (e) {
      setFeedback({ kind: 'error', msg: `Couldn't add note — ${e.message}` })
    } finally {
      setBusy(false)
    }
  }, [claim, noteText])

  if (loading) return <Spinner label="Loading claim…" />

  if (error) {
    const is404 = error.status === 404
    return (
      <div className="card">
        <ErrorState
          message={is404 ? `Claim ${claimId} wasn't found.` : `Couldn't load claim — ${error.message}`}
          onRetry={is404 ? undefined : () => setReloadTick((t) => t + 1)}
        />
        <div style={{ textAlign: 'center', marginTop: 'var(--space-3)' }}>
          <a href="#/" className="back-link">
            ← Back to queue
          </a>
        </div>
      </div>
    )
  }

  if (!claim) return null

  const d = claim.declarations || {}
  const statusChanged = newStatus !== claim.status

  return (
    <>
      <a href="#/" className="back-link">
        ← Back to queue
      </a>

      <div className="detail-header">
        <h1 className="mono">{claim.claim_id}</h1>
        <StatusPill status={claim.status} />
        <span style={{ color: 'var(--clr-text-2)' }}>
          {claim.holder_first_name} · {claim.claim_type} · reported {formatDateTime(claim.reported_at)}
        </span>
      </div>

      <div className="action-bar card">
        <div className="action-bar__field">
          <label htmlFor="status-select">Update status</label>
          <select
            id="status-select"
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value)}
            disabled={busy}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s]?.label || s}
              </option>
            ))}
          </select>
        </div>
        <div className="action-bar__field">
          <label htmlFor="status-note">Note (optional, logged in the audit trail)</label>
          <textarea
            id="status-note"
            rows={1}
            placeholder="Why is the status changing?"
            value={statusNote}
            onChange={(e) => setStatusNote(e.target.value)}
            disabled={busy}
          />
        </div>
        <button
          type="button"
          className="btn btn--primary"
          onClick={handleUpdateStatus}
          disabled={busy || !statusChanged}
        >
          {busy ? 'Updating…' : 'Update status'}
        </button>
        <div className="action-bar__field" style={{ flex: 1, minWidth: 220 }}>
          <label htmlFor="claim-note">Internal note</label>
          <textarea
            id="claim-note"
            rows={1}
            placeholder="Add a note for the ops desk…"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            disabled={busy}
          />
        </div>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={handleAddNote}
          disabled={busy || !noteText.trim()}
        >
          Add note
        </button>
        {feedback ? (
          <span className={`feedback feedback--${feedback.kind}`} role="status">
            {feedback.msg}
          </span>
        ) : null}
      </div>

      <div className="cards-grid">
        <Card title="Customer">
          <KV
            items={[
              ['Holder', claim.holder_first_name],
              ['Policy no', <span className="mono" key="p">{claim.policy_no}</span>],
            ]}
          />
        </Card>
        <Card title="Policy">
          <KV
            items={[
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
        <Card title="Garage">
          <KV
            items={[
              ['Garage', claim.garage_name],
              ['City', claim.garage_city],
              [
                'Network',
                claim.garage_network ? (
                  <span className="badge badge--cashless">Cashless</span>
                ) : (
                  <span className="badge">Pay &amp; reimburse</span>
                ),
              ],
            ]}
          />
        </Card>
        <Card title="Declarations">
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
        </Card>
      </div>

      <Card title="Documents">
        <DocumentsPanel required={claim.documents_required} submitted={claim.documents_submitted} />
      </Card>

      <Card title="Damage photos">
        <PhotosPanel photos={claim.photos} />
      </Card>

      <Card title="Repair estimate">
        <EstimatePanel
          estimate={claim.estimate}
          estimateTotal={claim.estimate_total_inr}
          estimatedPayable={claim.estimated_payable_inr}
          approvedAmount={claim.approved_amount_inr}
        />
      </Card>

      <Card title="Audit trail">
        <Timeline events={claim.audit_trail} />
      </Card>
    </>
  )
}

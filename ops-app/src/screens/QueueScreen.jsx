import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchClaims } from '../api/client.js'
import { CLAIM_TYPES, STATUSES, STATUS_META, formatDate, formatINR } from '../lib/format.js'
import StatusPill from '../components/StatusPill.jsx'
import { EmptyState } from '../components/EmptyState.jsx'
import { ErrorState } from '../components/Feedback.jsx'

function SummaryCards({ claims, activeStatus, onPick }) {
  const counts = useMemo(() => {
    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]))
    for (const c of claims) {
      if (byStatus[c.status] !== undefined) byStatus[c.status] += 1
    }
    return byStatus
  }, [claims])

  return (
    <div className="summary">
      <button
        type="button"
        className={`summary__card ${activeStatus === '' ? 'summary__card--active' : ''}`}
        onClick={() => onPick('')}
      >
        <div className="summary__num">{claims.length}</div>
        <div className="summary__label">Total claims</div>
      </button>
      {STATUSES.map((s) => {
        const meta = STATUS_META[s]
        return (
          <button
            key={s}
            type="button"
            className={`summary__card summary__card--tone-${meta.tone} ${
              activeStatus === s ? 'summary__card--active' : ''
            }`}
            onClick={() => onPick(activeStatus === s ? '' : s)}
          >
            <div className="summary__num">{counts[s]}</div>
            <div className="summary__label">{meta.label}</div>
          </button>
        )
      })}
    </div>
  )
}

function SkeletonRows() {
  return (
    <tbody>
      {Array.from({ length: 6 }).map((_, i) => (
        <tr key={i}>
          <td colSpan={8} style={{ padding: 0 }}>
            <div className="skeleton" />
          </td>
        </tr>
      ))}
    </tbody>
  )
}

export default function QueueScreen() {
  const [allClaims, setAllClaims] = useState(null)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const [listError, setListError] = useState(null)

  const [qInput, setQInput] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [claimType, setClaimType] = useState('')
  const [sort, setSort] = useState('newest')

  const [reloadTick, setReloadTick] = useState(0)
  const debounceRef = useRef(null)

  // Debounced search
  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => setQ(qInput.trim()), 300)
    return () => clearTimeout(debounceRef.current)
  }, [qInput])

  // Unfiltered fetch for summary counts
  useEffect(() => {
    let alive = true
    fetchClaims()
      .then((data) => alive && setAllClaims(data))
      .catch((e) => alive && setError(e))
    return () => {
      alive = false
    }
  }, [reloadTick])

  // Filtered fetch for the table
  useEffect(() => {
    let alive = true
    fetchClaims({ q, status, claim_type: claimType })
      .then((data) => {
        if (!alive) return
        setRows(data)
        setListError(null)
      })
      .catch((e) => alive && setListError(e))
    return () => {
      alive = false
    }
  }, [q, status, claimType, reloadTick])

  const sortedRows = useMemo(() => {
    if (!rows) return null
    const copy = [...rows]
    if (sort === 'newest') {
      copy.sort((a, b) => (b.reported_at || '').localeCompare(a.reported_at || ''))
    } else if (sort === 'status') {
      copy.sort((a, b) => a.status.localeCompare(b.status))
    }
    return copy
  }, [rows, sort])

  const hasFilters = Boolean(q || status || claimType)

  const clearFilters = useCallback(() => {
    setQInput('')
    setQ('')
    setStatus('')
    setClaimType('')
  }, [])

  const navigate = useCallback((hash) => {
    window.location.hash = hash
  }, [])

  if (error) {
    return (
      <div className="card">
        <ErrorState
          message={`Could not reach the claims backend — ${error.message}`}
          onRetry={() => setReloadTick((t) => t + 1)}
        />
      </div>
    )
  }

  return (
    <>
      <div className="page__header">
        <h1 className="page__title">Claims queue</h1>
        <span className="page__sub">
          {allClaims ? `${allClaims.length} claims in the desk` : 'Loading…'}
        </span>
      </div>

      {allClaims ? (
        <SummaryCards claims={allClaims} activeStatus={status} onPick={setStatus} />
      ) : (
        <div className="card" aria-hidden="true">
          <div className="skeleton" />
        </div>
      )}

      <div className="toolbar">
        <div className="toolbar__search">
          <input
            type="search"
            placeholder="Search claim ID, policy no, reg no or holder…"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            aria-label="Search claims"
          />
        </div>
        <select
          value={claimType}
          onChange={(e) => setClaimType(e.target.value)}
          aria-label="Filter by claim type"
        >
          <option value="">All types</option>
          {CLAIM_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort claims">
          <option value="newest">Newest first</option>
          <option value="status">Status</option>
        </select>
        {hasFilters ? (
          <button type="button" className="btn btn--secondary" onClick={clearFilters}>
            Clear filters
          </button>
        ) : null}
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Claim ID</th>
              <th>Holder</th>
              <th>Reg no</th>
              <th>Type</th>
              <th>Incident date</th>
              <th>Garage</th>
              <th>Status</th>
              <th>Missing docs</th>
              <th className="amount">Approved</th>
            </tr>
          </thead>
          {listError ? (
            <tbody>
              <tr>
                <td colSpan={9} style={{ padding: 0 }}>
                  <ErrorState
                    message={`Couldn't load the queue — ${listError.message}`}
                    onRetry={() => setReloadTick((t) => t + 1)}
                  />
                </td>
              </tr>
            </tbody>
          ) : sortedRows === null ? (
            <SkeletonRows />
          ) : sortedRows.length === 0 ? (
            <tbody>
              <tr>
                <td colSpan={9} style={{ padding: 0 }}>
                  <EmptyState
                    message="No claims match your filters"
                    hint="Try a different search term, or reset the filters."
                    action={
                      hasFilters ? (
                        <button type="button" className="btn btn--secondary" onClick={clearFilters}>
                          Clear filters
                        </button>
                      ) : null
                    }
                  />
                </td>
              </tr>
            </tbody>
          ) : (
            <tbody>
              {sortedRows.map((c) => {
                const missing = c.missing_documents?.length ?? 0
                return (
                  <tr
                    key={c.claim_id}
                    className="row--click"
                    tabIndex={0}
                    role="link"
                    onClick={() => navigate(`#/claims/${c.claim_id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') navigate(`#/claims/${c.claim_id}`)
                    }}
                  >
                    <td className="mono">{c.claim_id}</td>
                    <td>{c.holder_first_name}</td>
                    <td className="mono">{c.reg_no}</td>
                    <td>{c.claim_type}</td>
                    <td>{formatDate(c.incident_date)}</td>
                    <td>
                      {c.garage_name || '—'}
                      {c.garage_network ? (
                        <span className="badge badge--cashless" style={{ marginLeft: 8 }}>
                          Cashless
                        </span>
                      ) : (
                        <span className="badge" style={{ marginLeft: 8 }}>
                          Pay &amp; reimburse
                        </span>
                      )}
                    </td>
                    <td>
                      <StatusPill status={c.status} />
                    </td>
                    <td>
                      <span className={missing > 0 ? 'missing-count' : 'missing-count--ok'}>
                        {missing > 0 ? `${missing} missing` : 'Complete'}
                      </span>
                    </td>
                    <td className="amount mono">{c.approved_amount_inr == null ? '—' : formatINR(c.approved_amount_inr)}</td>
                  </tr>
                )
              })}
            </tbody>
          )}
        </table>
      </div>
    </>
  )
}

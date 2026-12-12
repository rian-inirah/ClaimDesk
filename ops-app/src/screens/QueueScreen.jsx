import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchClaims } from '../api/client.js'
import { CLAIM_TYPES, STATUSES, STATUS_META, formatDate, formatINR } from '../lib/format.js'
import StatusPill from '../components/StatusPill.jsx'
import { EmptyState } from '../components/EmptyState.jsx'
import { ErrorState } from '../components/Feedback.jsx'
import { SearchIcon } from '../components/Icons.jsx'

// Parse a hash like "#/queue?status=DOCS_PENDING&q=CL" into { status, q }.
// Always returns strings — "#/queue" (no query) must not yield undefined.
export function parseQueueHash(hash) {
  const qIndex = hash.indexOf('?')
  if (qIndex === -1) return { status: '', q: '' }
  const params = new URLSearchParams(hash.slice(qIndex + 1))
  return {
    status: params.get('status') || '',
    q: params.get('q') || '',
  }
}

function buildQueueHash({ status, q }) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (q) params.set('q', q)
  const qs = params.toString()
  return `#/queue${qs ? `?${qs}` : ''}`
}

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'status', label: 'Status' },
  { value: 'amount', label: 'Approved amount' },
]

function SkeletonRows() {
  return (
    <tbody aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <tr key={i}>
          <td colSpan={9} style={{ padding: 0 }}>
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
  const [searching, setSearching] = useState(false)

  const initial = parseQueueHash(window.location.hash)
  const [qInput, setQInput] = useState(initial.q)
  const [q, setQ] = useState(initial.q)
  const [status, setStatus] = useState(initial.status)
  const [claimType, setClaimType] = useState('')
  const [sort, setSort] = useState('newest')

  const [reloadTick, setReloadTick] = useState(0)
  const debounceRef = useRef(null)
  // Track external hash changes (e.g. dashboard metric clicks) without
  // re-pushing our own updates.
  const lastPushedRef = useRef(window.location.hash)

  useEffect(() => {
    function onHash() {
      const parsed = parseQueueHash(window.location.hash)
      if (window.location.hash !== lastPushedRef.current) {
        setQInput(parsed.q || '')
        setQ(parsed.q || '')
        setStatus(parsed.status || '')
        lastPushedRef.current = window.location.hash
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Debounced search
  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => setQ(qInput.trim()), 300)
    return () => clearTimeout(debounceRef.current)
  }, [qInput])

  // Reflect filter state in the URL (shareable filtered views).
  useEffect(() => {
    const target = buildQueueHash({ status, q })
    if (window.location.hash !== target) {
      lastPushedRef.current = target
      window.history.replaceState(null, '', target)
    }
  }, [status, q])

  // Refresh once when the tab becomes visible again so statuses changed
  // elsewhere (detail screen, other desks) never show stale in the queue.
  // One fetch per return-to-tab — no polling.
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible') {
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

  useEffect(() => {
    setSearching(qInput.trim() !== q)
  }, [qInput, q])

  // Unfiltered fetch for chip counts
  useEffect(() => {
    let alive = true
    fetchClaims()
      .then((data) => alive && setAllClaims(data))
      .catch((e) => alive && setError(e))
    return () => {
      alive = false
    }
  }, [reloadTick])

  // Filtered fetch for the table. Multi-status selections (from the dashboard
  // groups) are filtered client-side — the backend ?status takes one value.
  const statusList = useMemo(() => (status ? status.split(',').filter(Boolean) : []), [status])

  useEffect(() => {
    let alive = true
    const multi = statusList.length > 1
    fetchClaims({ q, status: multi ? '' : statusList[0] || '', claim_type: claimType })
      .then((data) => {
        if (!alive) return
        const filtered = multi ? data.filter((c) => statusList.includes(c.status)) : data
        setRows(filtered)
        setListError(null)
      })
      .catch((e) => alive && setListError(e))
    return () => {
      alive = false
    }
  }, [q, statusList, claimType, reloadTick])

  const sortedRows = useMemo(() => {
    if (!rows) return null
    const copy = [...rows]
    // Client-side sort, clearly labelled in the sort select.
    if (sort === 'newest') {
      copy.sort((a, b) => (b.reported_at || '').localeCompare(a.reported_at || ''))
    } else if (sort === 'oldest') {
      copy.sort((a, b) => (a.reported_at || '').localeCompare(b.reported_at || ''))
    } else if (sort === 'status') {
      copy.sort((a, b) => a.status.localeCompare(b.status))
    } else if (sort === 'amount') {
      copy.sort((a, b) => (b.approved_amount_inr ?? -1) - (a.approved_amount_inr ?? -1))
    }
    return copy
  }, [rows, sort])

  const counts = useMemo(() => {
    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]))
    for (const c of allClaims || []) {
      if (byStatus[c.status] !== undefined) byStatus[c.status] += 1
    }
    return byStatus
  }, [allClaims])

  const hasFilters = Boolean(q || status || claimType)

  const clearFilters = useCallback(() => {
    setQInput('')
    setQ('')
    setStatus('')
    setClaimType('')
  }, [])

  const toggleStatus = useCallback((s) => {
    setStatus((cur) => (cur === s ? '' : s))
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
    <div className="queue">
      <div className="page__subline">
        <span className="page__sub">
          {allClaims ? `${allClaims.length} claims on the desk` : 'Loading the desk…'}
        </span>
        {searching ? <span className="page__sub page__sub--searching">Searching…</span> : null}
      </div>

      {allClaims ? (
        <div className="chips" role="group" aria-label="Filter by status">
          <button
            type="button"
            className={`chip ${status === '' ? 'chip--active' : ''}`}
            onClick={() => setStatus('')}
            aria-pressed={status === ''}
          >
            All <span className="chip__count">{allClaims.length}</span>
          </button>
          {STATUSES.map((s) => {
            // `status` may be a joined multi-status hash from dashboard group
            // tiles (e.g. "DOCS_PENDING,CUSTOMER_CONFIRMATION_PENDING");
            // highlight chips that are part of the active selection.
            const active = status ? status.split(',').includes(s) : false
            return (
            <button
              key={s}
              type="button"
              className={`chip chip--${STATUS_META[s].tone} ${active ? 'chip--active' : ''}`}
              onClick={() => toggleStatus(s)}
              aria-pressed={active}
            >
              {STATUS_META[s].label} <span className="chip__count">{counts[s]}</span>
            </button>
            )
          })}
        </div>
      ) : (
        <div className="card" aria-hidden="true">
          <div className="skeleton skeleton--short" />
        </div>
      )}

      <div className="toolbar">
        <div className="toolbar__search">
          <span className="toolbar__search-icon" aria-hidden="true">
            <SearchIcon size={15} />
          </span>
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
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              Sort: {s.label}
            </option>
          ))}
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
              <th>Status</th>
              <th>Holder / policy</th>
              <th>Vehicle</th>
              <th>Type</th>
              <th>Incident</th>
              <th>Garage</th>
              <th>Missing docs</th>
              <th className="amount">Approved</th>
            </tr>
          </thead>
          {listError ? (
            <tbody>
              <tr>
                <td colSpan={9} style={{ padding: 0 }} role="alert">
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
                    onClick={() => navigate(`#/claims/${c.claim_id}`)}
                    role="link"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        navigate(`#/claims/${c.claim_id}`)
                      }
                    }}
                    aria-label={`Open claim ${c.claim_id}`}
                  >
                    <td className="mono row__id">{c.claim_id}</td>
                    <td>
                      <StatusPill status={c.status} />
                    </td>
                    <td>
                      <div className="cell-stack">
                        <span>{c.holder_first_name}</span>
                        <span className="mono cell-sub">{c.policy_no}</span>
                      </div>
                    </td>
                    <td className="mono">{c.reg_no}</td>
                    <td>{c.claim_type}</td>
                    <td>{formatDate(c.incident_date)}</td>
                    <td>
                      {c.garage_name || '—'}
                      {c.garage_network ? (
                        <span className="badge badge--cashless cell-badge">Cashless</span>
                      ) : (
                        <span className="badge cell-badge">Pay &amp; reimburse</span>
                      )}
                    </td>
                    <td>
                      {missing > 0 ? (
                        <span className="pill pill--danger">{missing} missing</span>
                      ) : (
                        <span className="pill pill--success">Complete</span>
                      )}
                    </td>
                    <td className="amount mono">
                      {c.approved_amount_inr == null ? '—' : formatINR(c.approved_amount_inr)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          )}
        </table>
      </div>
    </div>
  )
}

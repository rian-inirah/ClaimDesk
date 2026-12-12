import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchClaims } from '../api/client.js'
import { formatDate, titleCase } from '../lib/format.js'
import StatusPill from '../components/StatusPill.jsx'
import Card from '../components/Card.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { ErrorState } from '../components/Feedback.jsx'
import { ArrowRightIcon, ClockIcon } from '../components/Icons.jsx'

const GROUPS = [
  {
    key: 'attention',
    label: 'Needs attention',
    statuses: ['DOCS_PENDING', 'CUSTOMER_CONFIRMATION_PENDING'],
    tone: 'warn',
    hint: 'Waiting on documents or customer confirmation',
  },
  {
    key: 'review',
    label: 'Under review',
    statuses: ['MANUAL_REVIEW', 'SENIOR_REVIEW'],
    tone: 'accent',
    hint: 'Being assessed by the desk or a senior reviewer',
  },
  {
    key: 'approved',
    label: 'Approved / settled',
    statuses: ['APPROVED', 'FAST_TRACK_APPROVED', 'SETTLED'],
    tone: 'success',
    hint: 'Money approved or already paid',
  },
  {
    key: 'closed',
    label: 'Rejected / closed',
    statuses: ['REJECTED', 'REJECT_RECOMMENDED', 'AUTO_CLOSED'],
    tone: 'danger',
    hint: 'Closed claims and rejection recommendations',
  },
]

const TONE_COLOURS = {
  warn: 'var(--clr-warn)',
  accent: 'var(--clr-accent)',
  success: 'var(--clr-success)',
  danger: 'var(--clr-danger)',
  grey: 'var(--clr-text-2)',
}

function groupOf(status) {
  const g = GROUPS.find((g) => g.statuses.includes(status))
  return g ? g.key : 'closed'
}

function daysSince(iso) {
  if (!iso) return null
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return null
  return Math.max(0, Math.floor((Date.now() - then) / 86400000))
}

function SkeletonPanel() {
  return (
    <div className="card" aria-hidden="true">
      <div className="skeleton" />
      <div className="skeleton" />
      <div className="skeleton skeleton--short" />
    </div>
  )
}

function MetricTile({ group, count, total, active, onClick }) {
  return (
    <button
      type="button"
      className={`metric ${active ? 'metric--active' : ''}`}
      onClick={onClick}
      aria-pressed={active}
      title={group.hint}
    >
      <span className={`metric__num metric__num--${group.tone}`}>{count}</span>
      <span className="metric__label">{group.label}</span>
      <span className="metric__share">
        {total > 0 ? Math.round((count / total) * 100) : 0}% of desk
      </span>
    </button>
  )
}

function AttentionWorklist({ claims }) {
  const rows = claims
    .filter((c) => (c.missing_documents?.length ?? 0) > 0)
    .map((c) => ({ ...c, age: daysSince(c.reported_at) }))
    .sort((a, b) => {
      // Longest-open claims with missing docs surface first.
      const aLong = a.age > 7 ? 1 : 0
      const bLong = b.age > 7 ? 1 : 0
      if (aLong !== bLong) return bLong - aLong
      return b.age - a.age
    })

  if (rows.length === 0) {
    return (
      <EmptyState
        message="No claims are missing documents."
        hint="Everything on the desk has a complete document set."
      />
    )
  }

  return (
    <ul className="worklist">
      {rows.map((c) => (
        <li key={c.claim_id} className={c.age > 7 ? 'worklist__item worklist__item--aged' : 'worklist__item'}>
          <a href={`#/claims/${c.claim_id}`} className="worklist__link">
            <span className="mono worklist__id">{c.claim_id}</span>
            <span className="worklist__holder">{c.holder_first_name}</span>
            <StatusPill status={c.status} />
            <span className="pill pill--danger worklist__missing">
              {c.missing_documents.length} missing
            </span>
            <span className="worklist__age" title="Days since the claim was reported">
              <ClockIcon size={13} /> age {c.age}d
            </span>
            {c.age > 7 ? <span className="tag-aged">Longest open</span> : null}
            <span className="worklist__go" aria-hidden="true">
              <ArrowRightIcon size={14} />
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}

function RecentActivity({ claims }) {
  const rows = [...claims]
    .sort((a, b) => (b.reported_at || '').localeCompare(a.reported_at || ''))
    .slice(0, 6)
  return (
    <ul className="recent">
      {rows.map((c) => (
        <li key={c.claim_id}>
          <a href={`#/claims/${c.claim_id}`} className="recent__link">
            <span className="mono recent__id">{c.claim_id}</span>
            <span className="recent__holder">{c.holder_first_name}</span>
            <span className="recent__type">{titleCase(c.claim_type)}</span>
            <span className="recent__date">{formatDate(c.reported_at)}</span>
            <StatusPill status={c.status} />
          </a>
        </li>
      ))}
    </ul>
  )
}

export default function DashboardScreen() {
  const [claims, setClaims] = useState(null)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    setError(null)
    fetchClaims()
      .then((data) => alive && setClaims(data))
      .catch((e) => alive && setError(e))
    return () => {
      alive = false
    }
  }, [tick])

  const retry = useCallback(() => setTick((t) => t + 1), [])

  const stats = useMemo(() => {
    if (!claims) return null
    const byGroup = Object.fromEntries(GROUPS.map((g) => [g.key, 0]))
    for (const c of claims) byGroup[groupOf(c.status)] += 1
    return { total: claims.length, byGroup }
  }, [claims])

  const goQueue = useCallback((hash) => {
    window.location.hash = hash
  }, [])

  if (error) {
    return (
      <div className="card">
        <ErrorState
          message={`Could not reach the claims backend — ${error.message}`}
          onRetry={retry}
        />
      </div>
    )
  }

  if (!claims || !stats) {
    return (
      <div className="dash-grid">
        <div className="dash-metrics" aria-hidden="true">
          {GROUPS.map((g) => (
            <div key={g.key} className="card metric metric--skeleton">
              <div className="skeleton skeleton--short" />
            </div>
          ))}
        </div>
        <SkeletonPanel />
        <SkeletonPanel />
      </div>
    )
  }

  if (claims.length === 0) {
    return (
      <div className="card">
        <EmptyState
          message="The desk is empty."
          hint="No claims have been filed yet. New claims filed by customers will appear here."
        />
      </div>
    )
  }

  return (
    <div className="dash">
      <section className="card dash__overview" aria-label="Status overview">
        <div className="dash__metrics">
          <MetricTile
            group={{ key: 'all', label: 'Total claims', tone: 'grey', hint: 'All claims on the desk' }}
            count={stats.total}
            total={stats.total}
            active={false}
            onClick={() => goQueue('#/queue')}
          />
          {GROUPS.map((g) => (
            <MetricTile
              key={g.key}
              group={g}
              count={stats.byGroup[g.key]}
              total={stats.total}
              active={false}
              onClick={() => goQueue(`#/queue?status=${g.statuses.join(',')}`)}
            />
          ))}
        </div>
        <div className="distbar" role="img" aria-label={`Status distribution: ${GROUPS.map((g) => `${g.label} ${stats.byGroup[g.key]}`).join(', ')}`}>
          {GROUPS.map((g) =>
            stats.byGroup[g.key] > 0 ? (
              <span
                key={g.key}
                className="distbar__seg"
                style={{
                  width: `${(stats.byGroup[g.key] / stats.total) * 100}%`,
                  background: TONE_COLOURS[g.tone],
                }}
                title={`${g.label}: ${stats.byGroup[g.key]}`}
              />
            ) : null,
          )}
        </div>
        <div className="distbar__legend">
          {GROUPS.map((g) => (
            <span key={g.key} className="distbar__key">
              <span className="distbar__swatch" style={{ background: TONE_COLOURS[g.tone] }} aria-hidden="true" />
              {g.label} · {stats.byGroup[g.key]}
            </span>
          ))}
        </div>
      </section>

      <div className="dash__panels">
        <Card
          title="Requires attention — claims with missing documents"
          className="dash__panel"
        >
          <AttentionWorklist claims={claims} />
        </Card>
        <Card title="Recently reported" className="dash__panel">
          <RecentActivity claims={claims} />
        </Card>
      </div>
    </div>
  )
}

import { formatDateTime, STATUS_META } from '../lib/format.js'
import { CheckCircleIcon, NoteIcon, StatusIcon, UserIcon } from './Icons.jsx'

function EventIcon({ type }) {
  const cls = 'audit__icon'
  if (type === 'NOTE_ADDED') return <span className={`${cls} audit__icon--note`}><NoteIcon size={14} /></span>
  if (type === 'STATUS_CHANGED') return <span className={`${cls} audit__icon--status`}><StatusIcon size={14} /></span>
  if (type === 'CREATED') return <span className={`${cls} audit__icon--created`}><UserIcon size={14} /></span>
  return <span className={cls}><CheckCircleIcon size={14} /></span>
}

// Unified chronological ops audit feed — the ops source of truth.
// Renders audit_trail events: CREATED, STATUS_CHANGED (from→to), NOTE_ADDED.
export default function Timeline({ events }) {
  if (!events || events.length === 0) {
    return <p className="audit__empty">No activity recorded yet.</p>
  }

  const sorted = [...events].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))

  return (
    <ul className="audit">
      {sorted.map((ev) => {
        const isNote = ev.event_type === 'NOTE_ADDED'
        const isStatus = ev.event_type === 'STATUS_CHANGED'
        const statusChanged = isStatus && ev.from_status && ev.to_status && ev.from_status !== ev.to_status
        const isOps = ev.actor === 'ops'
        return (
          <li key={ev.id} className={`audit__item ${isNote ? 'audit__item--note' : ''}`}>
            <EventIcon type={ev.event_type} />
            <div className="audit__body">
              <div className="audit__head">
                <span className={`actor-chip ${isOps ? 'actor-chip--ops' : 'actor-chip--customer'}`}>
                  {isOps ? 'Ops' : 'Customer'}
                </span>
                <span className="audit__action">
                  {isNote
                    ? 'added an internal note'
                    : isStatus
                      ? 'changed the status'
                      : ev.event_type === 'CREATED'
                        ? 'filed the claim'
                        : ev.event_type?.toLowerCase().replaceAll('_', ' ')}
                </span>
                {statusChanged ? (
                  <span className="audit__transition">
                    <span className="pill pill--grey">{STATUS_META[ev.from_status]?.label || ev.from_status}</span>
                    <span className="audit__arrow" aria-hidden="true">→</span>
                    <span className={`pill pill--${STATUS_META[ev.to_status]?.tone || 'grey'}`}>
                      {STATUS_META[ev.to_status]?.label || ev.to_status}
                    </span>
                  </span>
                ) : null}
                <span className="audit__time">{formatDateTime(ev.created_at)}</span>
              </div>
              {isNote && ev.note ? (
                <blockquote className="audit__note">
                  <span className="audit__note-tag">Internal note · not visible to the customer</span>
                  <p>{ev.note}</p>
                </blockquote>
              ) : !isNote && ev.note ? (
                <p className="audit__remark">{ev.note}</p>
              ) : null}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

import { formatDateTime, titleCase } from '../lib/format.js'

export default function Timeline({ events }) {
  if (!events || events.length === 0) {
    return <p style={{ color: 'var(--clr-text-2)', margin: 0 }}>No activity recorded yet.</p>
  }

  return (
    <ul className="timeline">
      {events.map((ev) => {
        const isNote = ev.event_type === 'NOTE_ADDED'
        const statusChanged = ev.from_status && ev.to_status && ev.from_status !== ev.to_status
        return (
          <li key={ev.id}>
            <span
              className={`timeline__dot ${isNote ? 'timeline__dot--note' : 'timeline__dot--done'}`}
              aria-hidden="true"
            />
            <div className="timeline__head">
              <span className="timeline__actor">{ev.actor}</span>
              <span>{isNote ? 'added a note' : titleCase(ev.event_type)}</span>
              {isNote ? <span className="tag-internal">Internal note</span> : null}
              {statusChanged ? (
                <span className="timeline__status">
                  {ev.from_status} → {ev.to_status}
                </span>
              ) : null}
            </div>
            {ev.note ? <div className="timeline__note">“{ev.note}”</div> : null}
            <div className="timeline__time">{formatDateTime(ev.created_at)}</div>
          </li>
        )
      })}
    </ul>
  )
}

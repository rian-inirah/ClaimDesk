// Stage list: [{ key, title, next?, line?, done?, current? }]
// dot filled = done, ring = current, grey = future.
export default function Timeline({ stages }) {
  return (
    <ul className="timeline">
      {stages.map((s) => (
        <li
          key={s.key}
          className={s.done ? "tl-done" : s.current ? "tl-current" : "tl-future"}
        >
          <span className="timeline-dot" aria-hidden="true">
            {s.done ? (
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m5.5 12.5 4 4 9-9.5" />
              </svg>
            ) : null}
          </span>
          <div className="timeline-title">{s.title}</div>
          {s.line ? <div className="timeline-line">{s.line}</div> : null}
          {s.current && s.next ? <div className="timeline-next">{s.next}</div> : null}
        </li>
      ))}
    </ul>
  );
}

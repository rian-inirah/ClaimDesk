// Stage list: [{ key, title, next?, done?, current? }]
// dot filled = done, ring = current, grey = future.
export default function Timeline({ stages }) {
  return (
    <ul className="timeline">
      {stages.map((s) => (
        <li
          key={s.key}
          className={s.done ? "tl-done" : s.current ? "tl-current" : "tl-future"}
        >
          <span className="timeline-dot" aria-hidden="true" />
          <div className="timeline-title">{s.title}</div>
          {s.current && s.next ? <div className="timeline-next">{s.next}</div> : null}
        </li>
      ))}
    </ul>
  );
}

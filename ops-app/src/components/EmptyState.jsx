export default function EmptyState({ message, hint, action }) {
  return (
    <div className="empty">
      <div className="empty__title">{message}</div>
      {hint ? <div>{hint}</div> : null}
      {action}
    </div>
  )
}

export { EmptyState }

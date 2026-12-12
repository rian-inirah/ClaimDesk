import { STATUS_META } from '../lib/format.js'

export default function StatusPill({ status }) {
  const meta = STATUS_META[status] || { tone: 'grey', label: status }
  return <span className={`pill pill--${meta.tone}`}>{meta.label}</span>
}

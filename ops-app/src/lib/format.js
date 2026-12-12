// Shared formatting helpers + status metadata for the ops desk.

export const STATUSES = [
  'SETTLED',
  'FAST_TRACK_APPROVED',
  'APPROVED',
  'DOCS_PENDING',
  'CUSTOMER_CONFIRMATION_PENDING',
  'MANUAL_REVIEW',
  'SENIOR_REVIEW',
  'REJECTED',
  'REJECT_RECOMMENDED',
  'AUTO_CLOSED',
]

// status -> { tone, label }
// tone maps to the design-system colour groups.
export const STATUS_META = {
  SETTLED: { tone: 'success', label: 'Settled' },
  FAST_TRACK_APPROVED: { tone: 'success', label: 'Fast-track approved' },
  APPROVED: { tone: 'success', label: 'Approved' },
  DOCS_PENDING: { tone: 'warn', label: 'Docs pending' },
  CUSTOMER_CONFIRMATION_PENDING: { tone: 'warn', label: 'Customer confirmation pending' },
  MANUAL_REVIEW: { tone: 'accent', label: 'Manual review' },
  SENIOR_REVIEW: { tone: 'accent', label: 'Senior review' },
  REJECTED: { tone: 'danger', label: 'Rejected' },
  REJECT_RECOMMENDED: { tone: 'danger', label: 'Reject recommended' },
  AUTO_CLOSED: { tone: 'grey', label: 'Auto-closed' },
}

export const CLAIM_TYPES = [
  { value: 'accident', label: 'Accident' },
  { value: 'theft', label: 'Theft' },
  { value: 'flood', label: 'Flood' },
  { value: 'glass', label: 'Glass' },
]

export const DOC_LABELS = {
  driving_licence: "Driver's licence",
  rc_book: 'Registration certificate (RC)',
  fir: 'FIR copy',
  repair_estimate: 'Repair estimate',
  repair_invoice: 'Repair invoice',
  payment_receipt: 'Payment receipt',
  damage_photos: 'Damage photos',
  policy_copy: 'Policy copy',
  bank_details: 'Bank details / cancelled cheque',
  salvage_certificate: 'Salvage / total-loss certificate',
  key_deposition: 'Key deposition letter',
  discharge_voucher: 'Discharge voucher',
  glass_repair_invoice: 'Glass repair invoice',
  crane_receipt: 'Crane / towing receipt',
}

export function docLabel(key) {
  if (!key) return key
  return DOC_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

const inrFmt = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

export function formatINR(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return inrFmt.format(Number(value))
}

export function formatDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function formatDateTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return (
    d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) +
    ', ' +
    d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  )
}

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function titleCase(s) {
  if (!s) return ''
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

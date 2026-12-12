// Inline stroke SVG icons — 1.6px stroke, currentColor, no fills.
// Every icon accepts { size } and inherits colour from CSS `currentColor`.

function base(size, children, label) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : 'true'}
      role={label ? 'img' : undefined}
      aria-label={label}
      focusable="false"
    >
      {children}
    </svg>
  )
}

export function ShieldIcon({ size = 20, label }) {
  return base(
    size,
    <>
      <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </>,
    label,
  )
}

export function DashboardIcon({ size = 18, label }) {
  return base(
    size,
    <>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </>,
    label,
  )
}

export function QueueIcon({ size = 18, label }) {
  return base(
    size,
    <>
      <path d="M8 6h13" />
      <path d="M8 12h13" />
      <path d="M8 18h13" />
      <circle cx="3.5" cy="6" r="0.9" />
      <circle cx="3.5" cy="12" r="0.9" />
      <circle cx="3.5" cy="18" r="0.9" />
    </>,
    label,
  )
}

export function SearchIcon({ size = 16, label }) {
  return base(size, <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>, label)
}

export function WarningIcon({ size = 16, label }) {
  return base(
    size,
    <>
      <path d="M12 4l9 16H3l9-16z" />
      <path d="M12 10v4" />
      <path d="M12 17.2v.1" />
    </>,
    label,
  )
}

export function CheckCircleIcon({ size = 16, label }) {
  return base(
    size,
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12.5l2.3 2.3 4.7-5" />
    </>,
    label,
  )
}

export function CheckIcon({ size = 16, label }) {
  return base(size, <path d="M5 12.5l4.5 4.5L19 7.5" />, label)
}

export function CrossIcon({ size = 16, label }) {
  return base(size, <path d="M6 6l12 12M18 6L6 18" />, label)
}

export function XIcon({ size = 16, label }) {
  return base(size, <path d="M6 6l12 12M18 6L6 18" />, label)
}

export function ChevronLeftIcon({ size = 16, label }) {
  return base(size, <path d="M14.5 5.5L8 12l6.5 6.5" />, label)
}

export function ChevronRightIcon({ size = 16, label }) {
  return base(size, <path d="M9.5 5.5L16 12l-6.5 6.5" />, label)
}

export function NoteIcon({ size = 16, label }) {
  return base(
    size,
    <>
      <path d="M5 4h11l3 3v13H5V4z" />
      <path d="M8.5 10h7" />
      <path d="M8.5 14h7" />
      <path d="M8.5 17.5h4" />
    </>,
    label,
  )
}

export function StatusIcon({ size = 16, label }) {
  return base(
    size,
    <>
      <path d="M12 4v3" />
      <path d="M12 17v3" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M5.6 5.6l2.1 2.1" />
      <path d="M16.3 16.3l2.1 2.1" />
      <path d="M4 12h3" />
      <path d="M17 12h3" />
      <path d="M5.6 18.4l2.1-2.1" />
      <path d="M16.3 7.7l2.1-2.1" />
    </>,
    label,
  )
}

export function UserIcon({ size = 16, label }) {
  return base(
    size,
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c1.2-3.2 3.9-5 7-5s5.8 1.8 7 5" />
    </>,
    label,
  )
}

export function CameraIcon({ size = 16, label }) {
  return base(
    size,
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7l1.2-2.5h3.6L15 7" />
      <circle cx="12" cy="13.2" r="3.2" />
    </>,
    label,
  )
}

export function CarIcon({ size = 16, label }) {
  return base(
    size,
    <>
      <path d="M4 13l1.5-4.5A2 2 0 017.4 7h9.2a2 2 0 011.9 1.5L20 13v5h-2.5v-1.5h-11V18H4v-5z" />
      <path d="M5.5 13h13" />
      <path d="M7 15.5v.1" />
      <path d="M17 15.5v.1" />
    </>,
    label,
  )
}

export function ClockIcon({ size = 16, label }) {
  return base(
    size,
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>,
    label,
  )
}

export function ArrowRightIcon({ size = 14, label }) {
  return base(size, <path d="M4 12h15M13.5 6.5L20 12l-6.5 5.5" />, label)
}

export function PanelIcon({ size = 16, label }) {
  return base(
    size,
    <>
      <rect x="3.5" y="4" width="17" height="16" rx="2" />
      <path d="M9.5 4v16" />
    </>,
    label,
  )
}

export function AlertDotIcon({ size = 14, label }) {
  return base(
    size,
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8v5" />
      <path d="M12 16v.1" />
    </>,
    label,
  )
}

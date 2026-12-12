// Small inline SVG icon set — stroke 1.6, currentColor, no icon library.
// Every icon accepts size (px) and spreads the rest onto the <svg>.

const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
};

function Svg({ size = 18, children, ...rest }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...base}
      {...rest}
    >
      {children}
    </svg>
  );
}

export function ShieldIcon(props) {
  return (
    <Svg {...props}>
      <path d="M12 3 5 5.5v5.1c0 4.4 2.9 8 7 10.4 4.1-2.4 7-6 7-10.4V5.5L12 3Z" />
      <path d="m9.2 11.6 2 2 3.6-3.9" />
    </Svg>
  );
}

export function CarIcon(props) {
  return (
    <Svg {...props}>
      <path d="M4 13.5 5.6 8a2 2 0 0 1 1.9-1.4h9a2 2 0 0 1 1.9 1.4L20 13.5" />
      <path d="M3.5 13.5h17a1 1 0 0 1 1 1v2.6a1 1 0 0 1-1 1h-1.2M2.5 14.5v2.6a1 1 0 0 0 1 1h1.2" />
      <circle cx="7.2" cy="18.1" r="1.9" />
      <circle cx="16.8" cy="18.1" r="1.9" />
      <path d="M9.1 18.1h5.8" />
    </Svg>
  );
}

export function SearchIcon(props) {
  return (
    <Svg {...props}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m20 20-4.8-4.8" />
    </Svg>
  );
}

export function AccidentIcon(props) {
  return (
    <Svg {...props}>
      <path d="m13 3-6.5 9h4L9 21l7.5-10h-4.5L13 3Z" />
    </Svg>
  );
}

export function TheftIcon(props) {
  return (
    <Svg {...props}>
      <rect x="4" y="10" width="16" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      <circle cx="12" cy="15" r="1.4" />
    </Svg>
  );
}

export function FloodIcon(props) {
  return (
    <Svg {...props}>
      <path d="M12 3.5s5.2 5.4 5.2 9.2A5.2 5.2 0 0 1 12 18a5.2 5.2 0 0 1-5.2-5.3C6.8 8.9 12 3.5 12 3.5Z" />
      <path d="M4 20.5c1.5 1.2 3-1 4.5.2 1.4 1.1 2.6-.8 3.5-.2.9.6 2.1 1.4 3.5.2 1.5-1.2 3 1 4.5.2" />
    </Svg>
  );
}

export function GlassIcon(props) {
  return (
    <Svg {...props}>
      <path d="M4 5.5h16v9.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5.5Z" />
      <path d="m8 9 4 4m0-4-4 4" />
    </Svg>
  );
}

export function WrenchIcon(props) {
  return (
    <Svg {...props}>
      <path d="M14.3 6.3a4.2 4.2 0 0 1 5.6-4l-2.7 2.7 2.1 2.1L22 4.4a4.2 4.2 0 0 1-5.6 5.6L6.9 19.5a2 2 0 0 1-2.9-2.9l9.5-9.5Z" />
    </Svg>
  );
}

export function CardIcon(props) {
  return (
    <Svg {...props}>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="M3 10h18" />
    </Svg>
  );
}

export function CashIcon(props) {
  return (
    <Svg {...props}>
      <rect x="3" y="6.5" width="18" height="11" rx="2" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M6.5 12h.01M17.5 12h.01" />
    </Svg>
  );
}

export function PinIcon(props) {
  return (
    <Svg {...props}>
      <path d="M12 21s-6.5-5.3-6.5-10a6.5 6.5 0 0 1 13 0c0 4.7-6.5 10-6.5 10Z" />
      <circle cx="12" cy="10.6" r="2.3" />
    </Svg>
  );
}

export function CheckCircleIcon(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.3 12.3 2.4 2.4 4.9-5.2" />
    </Svg>
  );
}

export function CheckIcon(props) {
  return (
    <Svg {...props}>
      <path d="m5.5 12.5 4 4 9-9.5" />
    </Svg>
  );
}

export function WarnIcon(props) {
  return (
    <Svg {...props}>
      <path d="M12 4 3.3 19.2h17.4L12 4Z" />
      <path d="M12 10v4m0 2.8v.01" />
    </Svg>
  );
}

export function DocIcon(props) {
  return (
    <Svg {...props}>
      <path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" />
      <path d="M14 3.5v4h4M9.5 12.5h5m-5 3.5h5" />
    </Svg>
  );
}

export function CameraIcon(props) {
  return (
    <Svg {...props}>
      <path d="M4 8.2h3l1.4-2.2h7.2L17 8.2h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.2a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13.3" r="3.2" />
    </Svg>
  );
}

export function UploadIcon(props) {
  return (
    <Svg {...props}>
      <path d="M12 16V4.5m0 0L7.5 9m4.5-4.5L16.5 9" />
      <path d="M4.5 15.5v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3" />
    </Svg>
  );
}

export function ClockIcon(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Svg>
  );
}

export function ArrowRightIcon(props) {
  return (
    <Svg {...props}>
      <path d="M4.5 12h15m0 0-5.5-5.5M19.5 12 14 17.5" />
    </Svg>
  );
}

export function ArrowLeftIcon(props) {
  return (
    <Svg {...props}>
      <path d="M19.5 12h-15m0 0L10 6.5M4.5 12 10 17.5" />
    </Svg>
  );
}

export function XIcon(props) {
  return (
    <Svg {...props}>
      <path d="m6 6 12 12M18 6 6 18" />
    </Svg>
  );
}

export function ClipboardIcon(props) {
  return (
    <Svg {...props}>
      <rect x="5" y="4.5" width="14" height="16" rx="1.6" />
      <path d="M9 4.5V3.6A1.1 1.1 0 0 1 10.1 2.5h3.8A1.1 1.1 0 0 1 15 3.6v.9" />
      <path d="M9 10h6m-6 3.5h6m-6 3.5h3.5" />
    </Svg>
  );
}

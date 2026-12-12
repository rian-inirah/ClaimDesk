import { statusTone, statusInfo } from "../lib/status";

export default function StatusPill({ status }) {
  return (
    <span className={`pill pill-${statusTone(status)}`} data-testid="status-pill">
      {statusInfo(status).label}
    </span>
  );
}

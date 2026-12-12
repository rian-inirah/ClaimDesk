// Wizard progress: "Step 2 of 6" + progress bar.
export default function Stepper({ stepLabel, step, total }) {
  const pct = Math.round(((step - 1) / total) * 100);
  return (
    <div className="stepper" aria-live="polite">
      <div className="stepper-top">
        <span className="stepper-step-label">{stepLabel}</span>
        <span className="stepper-count">Step {step} of {total}</span>
      </div>
      <div className="progress-track" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={total}>
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

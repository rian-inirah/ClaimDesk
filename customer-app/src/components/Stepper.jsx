// Wizard progress: numbered circles + labels, "Step X of 7" + progress bar.
// Clicking a previously-visited step jumps back; future steps are inert.
export default function Stepper({ steps, step, maxVisited, onGo }) {
  const total = steps.length;
  const pct = Math.round(((step - 1) / (total - 1)) * 100);

  return (
    <div className="stepper">
      <div className="stepper-top">
        <span className="stepper-step-label">{steps[step - 1]}</span>
        <span className="stepper-count">
          Step {step} of {total}
        </span>
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={step}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-label={`Step ${step} of ${total}: ${steps[step - 1]}`}
      >
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <ol className="stepper-dots" aria-hidden="true">
        {steps.map((label, i) => {
          const n = i + 1;
          const state = n < step ? "done" : n === step ? "current" : "future";
          const clickable = n <= maxVisited && n !== step;
          const Inner = (
            <>
              <span className="stepper-num">
                {state === "done" ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m5.5 12.5 4 4 9-9.5" />
                  </svg>
                ) : (
                  n
                )}
              </span>
              <span className="stepper-dot-label">{label}</span>
            </>
          );
          return (
            <li key={label} className={`stepper-dot stepper-dot-${state}`}>
              {clickable ? (
                <button
                  type="button"
                  className="stepper-dot-btn"
                  onClick={() => onGo(n)}
                  aria-label={`Go back to step ${n}: ${label}`}
                >
                  {Inner}
                </button>
              ) : (
                <span className="stepper-dot-btn" aria-current={state === "current" ? "step" : undefined}>
                  {Inner}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

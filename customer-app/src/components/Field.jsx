import { cloneElement, isValidElement, useId } from "react";

// Label above the input, error text below (always with a ⚠ marker — never
// colour alone).
export default function Field({ label, hint, error, children }) {
  const generatedId = useId();
  let content = children;

  if (isValidElement(children) && !children.props.id) {
    content = cloneElement(children, { id: generatedId });
  }

  return (
    <div className="field">
      <label className="field-label" htmlFor={isValidElement(content) ? content.props.id : undefined}>
        {label}
      </label>
      {hint ? <p className="field-hint">{hint}</p> : null}
      {content}
      {error ? (
        <p className="field-error" role="alert">
          <span aria-hidden="true">⚠</span> {error}
        </p>
      ) : null}
    </div>
  );
}

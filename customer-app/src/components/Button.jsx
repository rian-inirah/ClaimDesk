export default function Button({ variant = "primary", block, className = "", children, ...rest }) {
  return (
    <button
      className={`btn btn-${variant} ${block ? "btn-block" : ""} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export default function Card({ title, children, className = "", ...rest }) {
  return (
    <section className={`card ${className}`} {...rest}>
      {title ? <h2 className="card-title">{title}</h2> : null}
      {children}
    </section>
  );
}

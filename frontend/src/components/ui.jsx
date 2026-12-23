import { forwardRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, LoaderCircle } from "lucide-react";

export function Button({
  as = "button",
  variant = "primary",
  size = "default",
  className = "",
  loading = false,
  children,
  ...props
}) {
  const Component = as === "link" ? Link : as;
  return (
    <Component
      className={`button button-${variant} button-${size} ${className}`}
      disabled={as === "button" ? (props.disabled || loading) : undefined}
      aria-busy={loading || undefined}
      type={as === "button" ? (props.type || "button") : undefined}
      {...props}
    >
      {loading && <LoaderCircle className="spin" size={17} aria-hidden="true" />}
      {children}
    </Component>
  );
}

export function GlassCard({ as: Component = "div", className = "", children, ...props }) {
  return <Component className={`glass-card ${className}`} {...props}>{children}</Component>;
}

export function Badge({ tone = "blue", className = "", children }) {
  return <span className={`badge badge-${tone} ${className}`}>{children}</span>;
}

export function PageHeading({ eyebrow, title, description, action, children }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
        {children}
      </div>
      {action && <div className="page-heading-action">{action}</div>}
    </div>
  );
}

export const TextField = forwardRef(function TextField({
  label,
  hint,
  error,
  className = "",
  id,
  ...props
}, ref) {
  const fieldId = id || props.name;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  return (
    <label className={`field ${className}`} htmlFor={fieldId}>
      <span className="field-label">{label}</span>
      <input
        id={fieldId}
        ref={ref}
        aria-invalid={Boolean(error)}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        {...props}
      />
      {hint && <span className="field-hint" id={hintId}>{hint}</span>}
      {error && <span className="field-error" id={errorId}>{error}</span>}
    </label>
  );
});

export function SelectField({ label, id, name, hint, children, className = "", ...props }) {
  const fieldId = id || name;
  return (
    <label className={`field ${className}`} htmlFor={fieldId}>
      <span className="field-label">{label}</span>
      <select id={fieldId} name={name} {...props}>{children}</select>
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="empty-state">
      {Icon && <span className="empty-state-icon"><Icon size={24} /></span>}
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function LoadingScreen({ label = "Preparing your trail…" }) {
  return (
    <div className="loading-screen" role="status">
      <span className="loading-mark">❄</span>
      <span>{label}</span>
    </div>
  );
}

export function InlineLink({ to, children, className = "" }) {
  return <Link className={`inline-link ${className}`} to={to}>{children}<ArrowRight size={15} /></Link>;
}

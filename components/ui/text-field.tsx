import { useId, type InputHTMLAttributes } from "react";

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string;
}

export function TextField({
  label,
  helperText,
  error,
  id,
  required,
  className = "",
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = `${inputId}-desc`;
  const hasDescription = Boolean(error || helperText);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
        {required && (
          <span className="ml-0.5 text-error" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        id={inputId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={hasDescription ? descriptionId : undefined}
        className={`h-11 w-full rounded-control border bg-surface-muted px-3.5 text-sm text-ink placeholder:text-ink-muted transition-colors duration-150 focus:bg-card focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 ${error ? "border-error focus-visible:outline-error" : "border-border-subtle hover:border-border-strong"} ${className}`}
        {...props}
      />
      {error ? (
        <p id={descriptionId} role="alert" className="text-xs text-error">
          {error}
        </p>
      ) : helperText ? (
        <p id={descriptionId} className="text-xs text-ink-muted">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

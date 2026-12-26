"use client";

import { useId, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface PasswordFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  helperText?: string;
  error?: string;
}

export function PasswordField({
  label,
  helperText,
  error,
  id,
  required,
  disabled,
  className = "",
  ...props
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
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
      <div className="relative">
        <input
          id={inputId}
          type={visible ? "text" : "password"}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={hasDescription ? descriptionId : undefined}
          className={`h-11 w-full rounded-control border bg-surface-muted pl-3.5 pr-11 text-sm text-ink placeholder:text-ink-muted transition-colors duration-150 focus:bg-card focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 ${error ? "border-error focus-visible:outline-error" : "border-border-subtle hover:border-border-strong"} ${className}`}
          {...props}
        />
        <button
          type="button"
          disabled={disabled}
          aria-pressed={visible}
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible((prev) => !prev)}
          className="absolute inset-y-0 right-1 my-auto flex h-9 w-9 items-center justify-center rounded-control text-ink-muted transition-colors duration-150 cursor-pointer hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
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

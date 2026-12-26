import type { ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";

export type ButtonVariant = "primary" | "navy" | "outline" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "h-11 px-4 bg-primary text-white hover:bg-primary-hover border border-transparent",
  navy:
    "h-11 px-4 bg-sidebar text-on-sidebar hover:bg-navy-surface border border-transparent",
  outline:
    "h-11 px-4 bg-card text-ink border border-border-subtle hover:bg-surface-muted hover:border-border-strong",
  icon:
    "h-10 w-10 p-0 bg-card text-ink-muted border border-border-subtle hover:bg-surface-muted hover:text-ink hover:border-border-strong",
};

export function Button({
  variant = "primary",
  loading = false,
  disabled = false,
  type = "button",
  className = "",
  children,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-control text-sm font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-55 disabled:cursor-not-allowed disabled:pointer-events-none ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {loading && (
        <Loader2
          className="h-4 w-4 shrink-0 animate-spin"
          aria-hidden="true"
        />
      )}
      {loading && variant === "icon" ? null : children}
    </button>
  );
}

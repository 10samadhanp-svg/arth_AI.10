import type { HTMLAttributes } from "react";

export type BadgeVariant =
  | "neutral"
  | "primary"
  | "navy"
  | "success"
  | "warning"
  | "error";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral: "bg-surface-muted text-ink-muted border-border-subtle",
  primary: "bg-highlight text-on-highlight border-highlight",
  navy: "bg-navy-surface text-on-sidebar border-navy-border",
  success: "bg-success-bg text-success border-success-bg",
  warning: "bg-warning-bg text-warning border-warning-bg",
  error: "bg-error-bg text-error border-error-bg",
};

export function Badge({
  variant = "neutral",
  className = "",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-badge border px-2 py-0.5 text-xs font-medium leading-5 whitespace-nowrap ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}

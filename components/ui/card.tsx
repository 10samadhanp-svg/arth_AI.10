import type { HTMLAttributes } from "react";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  floating?: boolean;
}

export function Card({
  floating = false,
  className = "",
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-card border border-border-subtle bg-card p-6 ${floating ? "shadow-float" : ""} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

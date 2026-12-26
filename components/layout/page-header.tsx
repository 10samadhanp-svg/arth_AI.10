import type { ReactNode } from "react";
import { Badge } from "@/components/ui";

export interface PageHeaderProps {
  title: string;
  badge?: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  badge,
  subtitle,
  actions,
  className = "",
}: PageHeaderProps) {
  return (
    <header
      className={`flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between ${className}`}
    >
      <div className="min-w-0 flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink sm:text-[26px]">
            {title}
          </h1>
          {badge && <Badge variant="primary">{badge}</Badge>}
        </div>
        {subtitle && (
          <p className="text-sm text-ink-muted">{subtitle}</p>
        )}
      </div>

      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          {actions}
        </div>
      )}
    </header>
  );
}

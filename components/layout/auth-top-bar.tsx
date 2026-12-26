import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui";

export interface AuthTopBarProps {
  backHref?: string;
  backLabel?: string;
  badgeLabel?: string;
  className?: string;
}

export function AuthTopBar({
  backHref = "/",
  backLabel = "Back to Role Selection",
  badgeLabel,
  className = "",
}: AuthTopBarProps) {
  return (
    <header
      className={`flex h-14 w-full items-center justify-between bg-sidebar px-4 text-on-sidebar sm:px-6 ${className}`}
    >
      <Link
        href={backHref}
        className="inline-flex items-center gap-2 rounded-control px-1 py-1 text-sm text-sidebar-muted transition-colors duration-150 hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{backLabel}</span>
      </Link>

      {badgeLabel && (
        <Badge variant="navy" className="rounded-full px-3">
          {badgeLabel}
        </Badge>
      )}
    </header>
  );
}

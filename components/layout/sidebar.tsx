"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  BookOpen,
  GitFork,
  LayoutGrid,
  Lightbulb,
  Network,
  PanelLeft,
  Settings,
  X,
} from "lucide-react";

export interface SidebarNavItem {
  label: string;
  href: string;
  icon: "dashboard" | "tutor" | "studio" | "explorer" | "bridge" | "library";
}

export interface SidebarUser {
  name: string;
  subtitle: string;
  initials: string;
}

export const defaultWorkspaceNavItems: SidebarNavItem[] = [
  { label: "Home / Dashboard", href: "/dashboard", icon: "dashboard" },
  { label: "AI Tutor", href: "/tutor", icon: "tutor" },
  { label: "Visual Studio", href: "/studio", icon: "studio" },
  { label: "Diagram Explorer", href: "/explorer", icon: "explorer" },
  { label: "Concept Bridge", href: "/concept-bridge", icon: "bridge" },
];

export const defaultUser: SidebarUser = {
  name: "Aarav Kulkarni",
  subtitle: "B.Tech ECE · Sem 4",
  initials: "AK",
};

const iconMap = {
  dashboard: LayoutGrid,
  tutor: Lightbulb,
  studio: BookOpen,
  explorer: Network,
  bridge: GitFork,
  library: Bookmark,
};

export interface SidebarProps {
  navItems?: SidebarNavItem[];
  activeHref?: string;
  user?: SidebarUser;
  onSettingsClick?: () => void;
  onNavigate?: () => void;
  onClose?: () => void;
  className?: string;
}

export function Sidebar({
  navItems = defaultWorkspaceNavItems,
  activeHref,
  user = defaultUser,
  onSettingsClick,
  onNavigate,
  onClose,
  className = "",
}: SidebarProps) {
  const pathname = usePathname();
  const currentPath = activeHref ?? pathname;

  const isItemActive = (href: string) =>
    currentPath === href || (href !== "/" && currentPath.startsWith(`${href}/`));

  const libraryActive = isItemActive("/library");

  return (
    <aside
      aria-label="Workspace navigation"
      className={`flex h-full w-[248px] shrink-0 flex-col bg-sidebar text-on-sidebar ${className}`}
    >
      {/* Brand header */}
      <div className="flex h-[72px] items-center justify-between px-4">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary font-heading text-base font-bold text-white"
            aria-hidden="true"
          >
            A
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-heading text-[15px] font-semibold text-on-sidebar">
              ArthAI
            </span>
            <span className="text-[11px] text-sidebar-muted">
              STEM Learning Studio
            </span>
          </span>
        </Link>

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="flex h-8 w-8 items-center justify-center rounded-control text-sidebar-muted transition-colors duration-150 cursor-pointer hover:bg-navy-surface hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <span
            className="flex h-8 w-8 items-center justify-center rounded-control text-sidebar-muted"
            aria-hidden="true"
          >
            <PanelLeft className="h-4 w-4" />
          </span>
        )}
      </div>

      {/* Primary workspace navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Workspace">
        <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-sidebar-muted">
          Workspace
        </p>
        <ul className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = iconMap[item.icon];
            const active = isItemActive(item.href);

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2.5 rounded-control border px-2.5 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    active
                      ? "border-navy-border bg-navy-surface text-on-sidebar"
                      : "border-transparent text-sidebar-muted hover:bg-navy-surface/60 hover:text-on-sidebar"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-badge ${
                      active ? "bg-primary text-white" : "text-sidebar-muted"
                    }`}
                    aria-hidden="true"
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Bottom links & user card */}
      <div className="flex flex-col gap-1 border-t border-navy-border/60 px-3 py-3">
        <Link
          href="/library"
          onClick={onNavigate}
          aria-current={libraryActive ? "page" : undefined}
          className={`flex items-center gap-2.5 rounded-control border px-3 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            libraryActive
              ? "border-navy-border bg-navy-surface text-on-sidebar"
              : "border-transparent text-sidebar-muted hover:bg-navy-surface/60 hover:text-on-sidebar"
          }`}
        >
          <Bookmark className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>My Library</span>
        </Link>

        {onSettingsClick ? (
          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              onSettingsClick();
            }}
            className="flex items-center gap-2.5 rounded-control border border-transparent px-3 py-2 text-left text-sm font-medium text-sidebar-muted transition-colors duration-150 cursor-pointer hover:bg-navy-surface/60 hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Settings</span>
          </button>
        ) : (
          <Link
            href="/dashboard#settings"
            onClick={onNavigate}
            className="flex items-center gap-2.5 rounded-control border border-transparent px-3 py-2 text-sm font-medium text-sidebar-muted transition-colors duration-150 hover:bg-navy-surface/60 hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Settings</span>
          </Link>
        )}

        <div className="mt-2 flex items-center gap-2.5 rounded-control border border-navy-border bg-navy-surface/50 px-2.5 py-2">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white"
            aria-hidden="true"
          >
            {user.initials}
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-xs font-semibold text-on-sidebar">
              {user.name}
            </p>
            <p className="truncate text-[11px] text-sidebar-muted">
              {user.subtitle}
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}

import type { ReactNode } from "react";
import { MobileTopBar } from "./mobile-top-bar";
import { Sidebar, type SidebarNavItem, type SidebarUser } from "./sidebar";

export interface AppShellProps {
  children: ReactNode;
  navItems?: SidebarNavItem[];
  activeHref?: string;
  user?: SidebarUser;
  onSettingsClick?: () => void;
  className?: string;
}

export function AppShell({
  children,
  navItems,
  activeHref,
  user,
  onSettingsClick,
  className = "",
}: AppShellProps) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-surface lg:flex-row">
      <div className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:shrink-0">
        <Sidebar
          navItems={navItems}
          activeHref={activeHref}
          user={user}
          onSettingsClick={onSettingsClick}
        />
      </div>

      <MobileTopBar
        navItems={navItems}
        activeHref={activeHref}
        user={user}
        onSettingsClick={onSettingsClick}
      />

      <main className={`min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-7 lg:py-6 ${className}`}>
        {children}
      </main>
    </div>
  );
}

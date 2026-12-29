"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Sidebar, type SidebarNavItem, type SidebarUser } from "./sidebar";

export interface MobileTopBarProps {
  navItems?: SidebarNavItem[];
  activeHref?: string;
  user?: SidebarUser;
  onSettingsClick?: () => void;
  logoutSlot?: ReactNode;
}

export function MobileTopBar({
  navItems,
  activeHref,
  user,
  onSettingsClick,
  logoutSlot,
}: MobileTopBarProps) {
  const { t } = useI18n();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (drawerOpen && !dialog.open) {
      dialog.showModal();
    } else if (!drawerOpen && dialog.open) {
      dialog.close();
    }
  }, [drawerOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    let pressedOutside = false;

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    const handleClose = () => {
      dialog.returnValue = "";
      setDrawerOpen(false);
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    dialog.addEventListener("close", handleClose);

    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
      dialog.removeEventListener("close", handleClose);
    };
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-navy-border bg-sidebar px-4 text-on-sidebar lg:hidden">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-control bg-primary font-heading text-sm font-bold text-white"
            aria-hidden="true"
          >
            A
          </span>
          <span className="font-heading text-sm font-semibold text-on-sidebar">
            ArthAI
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label={t("nav.openMenu")}
          aria-expanded={drawerOpen}
          className="flex h-10 w-10 items-center justify-center rounded-control border border-navy-border bg-navy-surface text-on-sidebar transition-colors duration-150 cursor-pointer hover:border-sidebar-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      <dialog
        ref={dialogRef}
        aria-label="Navigation menu"
        className="m-0 h-dvh max-h-dvh w-[248px] max-w-[85vw] border-0 bg-sidebar p-0 text-on-sidebar backdrop:bg-sidebar/55"
      >
        <Sidebar
          navItems={navItems}
          activeHref={activeHref}
          user={user}
          onSettingsClick={onSettingsClick}
          logoutSlot={logoutSlot}
          onNavigate={() => setDrawerOpen(false)}
          onClose={() => setDrawerOpen(false)}
          className="h-full w-full"
        />
      </dialog>
    </>
  );
}

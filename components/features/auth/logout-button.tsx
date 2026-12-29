"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { createClient } from "@/lib/supabase/client";
import { clearAllOfflineData } from "@/lib/offline/store";

export interface LogoutButtonProps {
  onBeforeSignOut?: () => void;
}

export function LogoutButton({ onBeforeSignOut }: LogoutButtonProps) {
  const router = useRouter();
  const { t } = useI18n();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await clearAllOfflineData();
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Redirect to login even if local config is missing or sign-out failed.
    } finally {
      onBeforeSignOut?.();
      router.push("/login/student");
      router.refresh();
    }
  };

  return (
    <button
      type="button"
      disabled={signingOut}
      onClick={handleSignOut}
      className="flex w-full items-center gap-2.5 rounded-control border border-transparent px-3 py-2 text-left text-sm font-medium text-sidebar-muted transition-colors duration-150 cursor-pointer hover:bg-navy-surface/60 hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-55"
    >
      <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{signingOut ? t("nav.signingOut") : t("nav.signOut")}</span>
    </button>
  );
}

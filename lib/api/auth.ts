import "server-only";

import { createClient } from "@/lib/supabase/server";
import { ApiError } from "./errors";

export async function requireUser() {
  const supabase = await createClient();
  if (!supabase) {
    throw new ApiError(
      "SERVER",
      "Supabase is not configured on the server.",
      false
    );
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new ApiError(
      "UNAUTHORIZED",
      "Please sign in to continue.",
      false
    );
  }

  return { supabase, user };
}

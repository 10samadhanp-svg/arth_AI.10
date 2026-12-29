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

/**
 * Requires a signed-in user whose database profile has BOTH
 * `role = 'teacher'` AND `teacher_approved = true`.
 * Enforced strictly on the server — never trusts client state or JWT metadata.
 */
export async function requireApprovedTeacher() {
  const { supabase, user } = await requireUser();

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, teacher_approved")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Failed to verify teacher role:", error);
    throw new ApiError("SERVER", "Could not verify account permissions.", true);
  }

  if (
    !profile ||
    profile.role !== "teacher" ||
    profile.teacher_approved !== true
  ) {
    throw new ApiError(
      "FORBIDDEN",
      "Approved teacher access is required for insights.",
      false
    );
  }

  return { supabase, user };
}

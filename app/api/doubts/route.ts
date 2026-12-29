import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validate";
import { SUPPORTED_LANGUAGES } from "@/lib/ai/schemas";
import { redactPii } from "@/lib/doubts/privacy";
import { createAdminClient } from "@/lib/supabase/admin";

const createDoubtSchema = z.object({
  topic: z.string().trim().min(1).max(120),
  question: z.string().trim().min(2).max(1000),
  language: z.enum(SUPPORTED_LANGUAGES).default("en"),
});

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, createDoubtSchema);

    // Strictly enforce opt-in consent on the server (never only in UI)
    const { data: profile, error: profError } = await supabase
      .from("profiles")
      .select("share_doubts")
      .eq("id", user.id)
      .maybeSingle();

    if (profError) {
      console.error("Failed to check doubt consent:", profError);
      throw new ApiError("SERVER", "Could not verify sharing consent.", true);
    }

    if (profile?.share_doubts !== true) {
      throw new ApiError(
        "FORBIDDEN",
        "Anonymous question sharing is turned off in your account.",
        false
      );
    }

    const sanitized = redactPii(body.question).slice(0, 1000);
    if (!sanitized) {
      throw new ApiError("VALIDATION", "Question cannot be empty.", false);
    }

    const admin = createAdminClient();
    const { error: insertError } = await admin.from("student_doubts").insert({
      user_id: user.id,
      topic: body.topic.slice(0, 120),
      question: sanitized,
      language: body.language,
      cluster_id: null,
      is_demo: false,
    });

    if (insertError) {
      console.error("Failed to save anonymous doubt:", insertError);
      throw new ApiError("SERVER", "Could not save question.", true);
    }

    return NextResponse.json({ saved: true });
  } catch (error) {
    return errorResponse(error);
  }
}

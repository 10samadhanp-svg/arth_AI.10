import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validate";

const consentSchema = z.object({
  shareDoubts: z.boolean(),
});

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("share_doubts")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Failed to read consent setting:", error);
      throw new ApiError("SERVER", "Could not read sharing setting.", true);
    }

    return NextResponse.json({
      shareDoubts: profile?.share_doubts === true,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, consentSchema);

    const { data: updated, error } = await supabase
      .from("profiles")
      .update({ share_doubts: body.shareDoubts })
      .eq("id", user.id)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Failed to update consent setting:", error);
      throw new ApiError("SERVER", "Could not update sharing setting.", true);
    }

    if (!updated) {
      throw new ApiError(
        "NOT_FOUND",
        "Your profile record was not found. Sharing setting was not updated.",
        false
      );
    }

    return NextResponse.json({ shareDoubts: body.shareDoubts });
  } catch (error) {
    return errorResponse(error);
  }
}

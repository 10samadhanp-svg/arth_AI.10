import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { errorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validate";
import { TOUR_KEYS } from "@/lib/tour/steps";

const completeSchema = z.object({
  tourKey: z.enum(TOUR_KEYS),
});

const resetSchema = z.object({
  tourKey: z.enum(TOUR_KEYS).optional(),
});

function isMissingTableError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code ?? "";
  return code === "42P01";
}

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    const { data, error } = await supabase
      .from("tour_progress")
      .select("tour_key")
      .eq("user_id", user.id);

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json(
          { completedKeys: [], dbAvailable: false },
          { headers: { "Cache-Control": "no-store" } }
        );
      }
      console.warn("Could not read tour_progress:", error.message);
      return NextResponse.json(
        { completedKeys: [], dbAvailable: false },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const completedKeys = (data ?? [])
      .map((r) => r.tour_key as string)
      .filter((k) => (TOUR_KEYS as readonly string[]).includes(k));

    return NextResponse.json(
      { completedKeys, dbAvailable: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, completeSchema);

    const { error } = await supabase.from("tour_progress").upsert(
      {
        user_id: user.id,
        tour_key: body.tourKey,
        completed_at: new Date().toISOString(),
      },
      { onConflict: "user_id,tour_key" }
    );

    if (error) {
      if (!isMissingTableError(error)) {
        console.warn("Could not save tour_progress:", error.message);
      }
      return NextResponse.json({ saved: false, tourKey: body.tourKey });
    }

    return NextResponse.json({ saved: true, tourKey: body.tourKey });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, resetSchema);

    let query = supabase.from("tour_progress").delete().eq("user_id", user.id);
    if (body.tourKey) {
      query = query.eq("tour_key", body.tourKey);
    }

    const { error } = await query;
    if (error && !isMissingTableError(error)) {
      console.warn("Could not reset tour_progress:", error.message);
      return NextResponse.json({ reset: false });
    }

    return NextResponse.json({ reset: true, tourKey: body.tourKey ?? "all" });
  } catch (error) {
    return errorResponse(error);
  }
}

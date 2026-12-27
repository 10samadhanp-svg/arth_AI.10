import type { z } from "zod";
import { ApiError } from "./errors";

export async function parseJson<T extends z.ZodTypeAny>(
  request: Request,
  schema: T
): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(
      "VALIDATION",
      "Request body must be valid JSON.",
      false
    );
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const path = firstIssue?.path?.join(".");
    const message = path
      ? `Invalid ${path}: ${firstIssue.message}`
      : firstIssue?.message || "Invalid request input.";
    throw new ApiError("VALIDATION", message, false);
  }

  return result.data;
}

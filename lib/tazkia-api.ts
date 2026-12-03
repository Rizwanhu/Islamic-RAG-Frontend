import { z } from "zod";

const responseSchema = z.object({
  answer: z.string(),
  english_translation: z.string().nullable().optional(),
  sources: z.array(
    z.object({
      url: z.string().nullable().optional(),
      source: z.string().nullable().optional(),
      title: z.string().nullable().optional(),
    }),
  ),
});

export type TazkiaResponse = z.infer<typeof responseSchema>;

export async function askTazkia(query: string): Promise<TazkiaResponse> {
  const response = await fetch("/api/ask/tazkia", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });

  if (!response.ok) {
    let message: string | undefined;
    try {
      const body: unknown = await response.json();
      if (body && typeof body === "object" && "message" in body && typeof body.message === "string") {
        message = body.message;
      }
    } catch {
      // Use the status-based message below when the error body is not JSON.
    }
    throw new Error(message ?? "The Tazkia service could not return an answer. Please try again.");
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error("The Tazkia service returned an unexpected response.");
  }

  const parsed = responseSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error("The Tazkia service returned an unexpected response.");
  }

  return parsed.data;
}

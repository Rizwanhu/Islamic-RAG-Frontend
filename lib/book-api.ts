import { z } from "zod";
import type { BookAnswer } from "./types";

export type BookEndpoint = "bahishti-zewar" | "tasawaff";

const sourceSchema = z.object({
  book_title: z.string().nullable().optional(),
  author: z.string().nullable().optional(),
  heading: z.string().nullable().optional(),
  chapter: z.string().nullable().optional(),
  section: z.string().nullable().optional(),
  chunk_id: z.union([z.string(), z.number()]).nullable().optional(),
  paragraph_ids: z.union([
    z.array(z.union([z.string(), z.number()])),
    z.string(),
  ]).nullable().optional(),
  record_id: z.union([z.string(), z.number()]).nullable().optional(),
  distance: z.number().nullable().optional(),
  snippet: z.string().nullable().optional(),
});

const responseSchema = z.object({
  answer: z.string(),
  english_translation: z.string().nullable().optional(),
  sources: z.array(sourceSchema).nullable().optional(),
});

export async function askBook(endpoint: BookEndpoint, query: string): Promise<BookAnswer> {
  const response = await fetch(`/api/ask/${endpoint}`, {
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
    throw new Error(message ?? "The book service could not return an answer. Please try again.");
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error("The book service returned an unexpected response.");
  }

  const parsed = responseSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error("The book service returned an unexpected response.");
  }

  return parsed.data;
}

import { synthesisResponseSchema, type SynthesisRequest } from "./types";

export async function synthesizeAllSources(input: SynthesisRequest): Promise<string> {
  const response = await fetch("/api/all-sources-synthesis", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error("The Gemini answer synthesis service returned an unexpected response.");
  }

  if (!response.ok) {
    const message = data && typeof data === "object" && "message" in data && typeof data.message === "string"
      ? data.message
      : "The Gemini answer synthesis service could not return a response.";
    throw new Error(message);
  }

  const parsed = synthesisResponseSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error("The Gemini answer synthesis service returned an unexpected response.");
  }

  return parsed.data.answer;
}

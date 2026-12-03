import { z } from "zod";
import { ALL_SOURCES_SYSTEM_PROMPT } from "@/lib/all-sources/system-prompt";
import { synthesisRequestSchema } from "@/lib/all-sources/types";

const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.8-flash";
const DEFAULT_GEMINI_LAST_RESORT_MODEL = "gemini-3.5-flash-lite";
const geminiResponseSchema = z.object({
  candidates: z.array(z.object({
    content: z.object({
      parts: z.array(z.object({ text: z.string().optional() })),
    }).optional(),
    finishReason: z.string().optional(),
  })).optional(),
  promptFeedback: z.object({
    blockReason: z.string().optional(),
  }).optional(),
});

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 1_000_000) {
    return Response.json({ message: "The synthesis request is too large." }, { status: 413 });
  }

  const parsed = synthesisRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ message: "The synthesis request was invalid." }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json(
      { message: "The answer synthesis service is not configured. Set GEMINI_API_KEY on the server." },
      { status: 503 },
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_GEMINI_FALLBACK_MODEL;
  const lastResortModel = process.env.GEMINI_LAST_RESORT_MODEL?.trim() || DEFAULT_GEMINI_LAST_RESORT_MODEL;
  const models = [...new Set([model, fallbackModel, lastResortModel])];

  try {
    const requestBody = JSON.stringify({
      systemInstruction: {
        parts: [{ text: ALL_SOURCES_SYSTEM_PROMPT }],
      },
      contents: [{
        role: "user",
        parts: [{
          text: JSON.stringify({
            question: parsed.data.query,
            language_hint: parsed.data.lang,
            retrieval_results: parsed.data.sources,
          }),
        }],
      }],
      generationConfig: {
        maxOutputTokens: 1200,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: { answer: { type: "STRING" } },
          required: ["answer"],
        },
      },
    });

    let activeModel = model;
    let upstream: Response | undefined;
    for (let index = 0; index < models.length; index += 1) {
      activeModel = models[index];
      upstream = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(activeModel)}:generateContent`,
        {
          method: "POST",
          headers: {
            "x-goog-api-key": apiKey,
            "Content-Type": "application/json",
          },
          body: requestBody,
          signal: AbortSignal.timeout(45_000),
        },
      );

      const canTryNextModel = index < models.length - 1
        && (upstream.status === 429 || upstream.status >= 500);
      if (upstream.ok || !canTryNextModel) break;

      console.warn("[All-sources synthesis] Gemini model unavailable; trying next model.", {
        status: upstream.status,
        model: activeModel,
        nextModel: models[index + 1],
      });
    }

    if (!upstream) {
      return Response.json(
        { message: "Gemini did not return a response. Please try again." },
        { status: 502 },
      );
    }

    if (!upstream.ok) {
      const errorBody = await upstream.json().catch(() => null);
      const providerMessage = errorBody
        && typeof errorBody === "object"
        && "error" in errorBody
        && errorBody.error
        && typeof errorBody.error === "object"
        && "message" in errorBody.error
        && typeof errorBody.error.message === "string"
        ? errorBody.error.message
        : "";
      console.error("[All-sources synthesis] Gemini request failed.", {
        status: upstream.status,
        model: activeModel,
        providerMessage: providerMessage.slice(0, 300),
      });

      if (upstream.status === 401 || upstream.status === 403) {
        return Response.json(
          { message: "Gemini rejected the API key. Check that GEMINI_API_KEY is valid and enabled for the Gemini API." },
          { status: 502 },
        );
      }
      if (upstream.status === 429) {
        return Response.json(
          { message: "Gemini API quota or rate limit reached on all configured models. Check the project's active limits in Google AI Studio and try again later." },
          { status: 429 },
        );
      }
      if (upstream.status === 503 || upstream.status >= 500) {
        return Response.json(
          { message: "Gemini is temporarily at capacity on all configured models. Please try again shortly." },
          { status: 503 },
        );
      }
      if (upstream.status === 400 && /model|decommission|retir|not found/i.test(providerMessage)) {
        return Response.json(
          { message: `Gemini rejected model "${activeModel}". Set GEMINI_MODEL to an active Gemini generateContent model.` },
          { status: 502 },
        );
      }

      return Response.json(
        { message: `Gemini returned HTTP ${upstream.status}. Check the server logs for the provider error.` },
        { status: 502 },
      );
    }

    const upstreamData: unknown = await upstream.json();
    const geminiResponse = geminiResponseSchema.safeParse(upstreamData);
    const responseText = geminiResponse.success
      ? geminiResponse.data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? "")
        .join("")
        .trim()
      : undefined;
    if (!responseText) {
      const blockReason = geminiResponse.success ? geminiResponse.data.promptFeedback?.blockReason : undefined;
      return Response.json(
        { message: blockReason
          ? `Gemini could not process this request (${blockReason}). Please rephrase the question.`
          : "Gemini returned an empty or unexpected response." },
        { status: 502 },
      );
    }

    let responseJson: unknown;
    try {
      responseJson = JSON.parse(responseText);
    } catch {
      return Response.json(
        { message: "Gemini returned an answer in an unexpected format." },
        { status: 502 },
      );
    }

    const parsedAnswer = z.object({ answer: z.string().trim().min(1).max(12000) }).safeParse(responseJson);
    if (!parsedAnswer.success) {
      return Response.json(
        { message: "Gemini returned an answer in an unexpected format." },
        { status: 502 },
      );
    }

    if (activeModel !== model) {
      console.info("[All-sources synthesis] Gemini fallback model succeeded.", { model: activeModel });
    }
    return Response.json(parsedAnswer.data);
  } catch {
    return Response.json(
      { message: "Could not reach Gemini. Please try again." },
      { status: 502 },
    );
  }
}

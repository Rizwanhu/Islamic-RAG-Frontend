import { z } from "zod";

export const synthesisRequestSchema = z.object({
  query: z.string().trim().min(1).max(1000),
  lang: z.enum(["en", "ur"]),
  sources: z.array(z.object({
    id: z.enum(["fatwa", "sunnah", "bahishti-zewar", "tasawwuf", "tazkia"]),
    status: z.enum(["available", "no-result", "unavailable"]),
    answer: z.string().max(30000).optional(),
    translation: z.string().max(15000).optional(),
    evidence: z.array(z.string().max(5000)).max(4).optional(),
  })).length(5),
}).strict().superRefine((request, context) => {
  const sourceIds = request.sources.map((source) => source.id);
  if (new Set(sourceIds).size !== sourceIds.length) {
    context.addIssue({ code: "custom", message: "Each dataset must appear exactly once.", path: ["sources"] });
  }

  const totalCharacters = request.sources.reduce((total, source) => (
    total
    + (source.answer?.length ?? 0)
    + (source.translation?.length ?? 0)
    + (source.evidence?.reduce((subtotal, evidence) => subtotal + evidence.length, 0) ?? 0)
  ), 0);
  if (totalCharacters > 400000) {
    context.addIssue({ code: "custom", message: "The retrieved results exceed the synthesis size limit.", path: ["sources"] });
  }
});

export type SynthesisRequest = z.infer<typeof synthesisRequestSchema>;

export const synthesisResponseSchema = z.object({
  answer: z.string().trim().min(1).max(12000),
}).strict();

export type SynthesisResponse = z.infer<typeof synthesisResponseSchema>;

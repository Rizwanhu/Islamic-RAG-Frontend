import type { AskResult, BookAnswer } from "@/lib/types";
import type { TazkiaResponse } from "@/lib/tazkia-api";
import type { SynthesisRequest } from "./types";

export type SourceOutcome<T> =
  | { status: "fulfilled"; value: T }
  | { status: "rejected"; reason: unknown }
  | null;

type SunnahResult = {
  answer: string;
  english_translation?: string;
  sources: Array<{ section?: string; snippet: string }>;
} | null;

type SourceInputs = {
  fatwa: SourceOutcome<AskResult>;
  sunnah: SourceOutcome<SunnahResult>;
  bahishtiZewar: SourceOutcome<BookAnswer>;
  tasawwuf: SourceOutcome<BookAnswer>;
  tazkia: SourceOutcome<TazkiaResponse>;
};

function clip(value: string | null | undefined, maxLength: number) {
  return value?.trim().slice(0, maxLength) || undefined;
}

function makeSource<T extends {
  answer: string;
  english_translation?: string | null;
  englishTranslation?: string;
  sources?: Array<{ snippet?: string | null; source?: string | null; title?: string | null; section?: string | null; url?: string | null }> | null;
  citations?: Array<{ source: string; excerpt: string }>;
}>(
  id: SynthesisRequest["sources"][number]["id"],
  outcome: SourceOutcome<T | null>,
): SynthesisRequest["sources"][number] {
  if (!outcome) return { id, status: "no-result" };
  if (outcome.status === "rejected") return { id, status: "unavailable" };

  const result = outcome.value;
  if (!result) return { id, status: "no-result" };

  const answer = clip(result.answer, 30000);
  if (!answer) return { id, status: "no-result" };

  const evidence = [
    ...(result.citations ?? []).map((citation) => `${citation.source}: ${citation.excerpt}`),
    ...(result.sources ?? []).map((source) => {
      const label = source.section ?? source.title ?? source.source;
      const citationUrl = source.url ? ` (${source.url})` : "";
      return label
        ? `${label}: ${source.snippet ?? ""}${citationUrl}`
        : `${source.snippet ?? ""}${citationUrl}`;
    }),
  ].map((item) => clip(item, 5000)).filter((item): item is string => Boolean(item)).slice(0, 4);

  return {
    id,
    status: "available",
    answer,
    translation: clip(result.english_translation ?? result.englishTranslation, 15000),
    evidence,
  };
}

export function prepareSynthesisSources(inputs: SourceInputs): SynthesisRequest["sources"] {
  return [
    makeSource("fatwa", inputs.fatwa),
    makeSource("sunnah", inputs.sunnah),
    makeSource("bahishti-zewar", inputs.bahishtiZewar),
    makeSource("tasawwuf", inputs.tasawwuf),
    makeSource("tazkia", inputs.tazkia),
  ];
}

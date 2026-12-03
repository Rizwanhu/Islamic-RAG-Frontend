"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { askQuestion } from "@/lib/api";
import type { AskResult, HistoryEntry } from "@/lib/types";
import { useLang } from "@/lib/lang";
import { QueryInput, type QuestionCategory } from "@/components/QueryInput";
import { AnswerCard } from "@/components/AnswerCard";
import { BookCollectionAnswer, type BookCollection } from "@/components/BookCollectionAnswer";
import { SourceCard } from "@/components/SourceCard";
import { NeedsReviewState } from "@/components/NeedsReviewState";
import { VerificationBadge } from "@/components/VerificationBadge";
import { PipelineDiagram } from "@/components/PipelineDiagram";
import { SunnahAnswerCard } from "@/components/SunnahAnswerCard";
import { askBook } from "@/lib/book-api";
import type { BookAnswer } from "@/lib/types";
import { askTazkia, type TazkiaResponse } from "@/lib/tazkia-api";
import { TazkiaAnswer } from "@/components/TazkiaAnswer";
import { AllSourcesAnswer } from "@/components/all-sources/AllSourcesAnswer";
import { prepareSynthesisSources } from "@/lib/all-sources/prepare-sources";
import { synthesizeAllSources } from "@/lib/all-sources/client";

const sunnahResponseSchema = z.object({
  answer: z.string().nullable().optional(),
  english_translation: z.string().nullable().optional(),
  sources: z.array(
    z.object({
      section: z.string().optional(),
      snippet: z.string(),
    }),
  ).nullable().optional(),
});

type SunnahResponse = {
  answer: string;
  english_translation?: string;
  sources: Array<{ section?: string; snippet: string }>;
};

type ConversationTurn = {
  id: number;
  query: string;
  category: QuestionCategory;
  status: "loading" | "complete";
  fatwa: AskResult | null;
  sunnah: SunnahResponse | null;
  tazkia: TazkiaResponse | null;
  bookAnswers: Array<{ collection: BookCollection; result: BookAnswer }>;
  synthesis: string | null;
  errors: string[];
};

const SUNNAH_BOOK = {
  en: "Pyarey Nabi ki Pyari Sunnatein",
  ur: "پیارے نبی ﷺ کی پیاری سنتیں",
};

function getSectionTitle(section?: string) {
  const title = section?.trim();
  return title && !/\$\{[^}]*\}|\{\{[^}]*\}\}/.test(title) ? title : null;
}

function normalizePassageText(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[\p{M}\p{P}\p{S}\p{Z}\p{Cf}]/gu, "");
}

function isPassageAlreadyInAnswer(answer: string, snippet: string) {
  const normalizedSnippet = normalizePassageText(snippet);
  return normalizedSnippet.length >= 40
    && normalizePassageText(answer).includes(normalizedSnippet);
}

async function askSunnah(query: string, lang: "en" | "ur"): Promise<SunnahResponse | null> {
  const response = await fetch("/api/sunnahs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, lang }),
  });

  if (!response.ok) {
    if (response.status === 503) {
      throw new Error("The Sunnah service is not configured.");
    }
    if (response.status === 502 || response.status === 504) {
      throw new Error("Could not reach the Sunnah service. Please try again.");
    }
    throw new Error("The Sunnah service did not return an answer. Please try again.");
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error("The Sunnah service returned an unexpected response.");
  }

  const parsed = sunnahResponseSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error("The Sunnah service returned an unexpected response.");
  }

  const answer = parsed.data.answer?.trim();
  if (!answer) return null;

  return {
    answer,
    english_translation: parsed.data.english_translation?.trim() || undefined,
    sources: parsed.data.sources ?? [],
  };
}

function settle<T>(request: Promise<T> | null) {
  return request
    ? request.then(
        (value) => ({ status: "fulfilled" as const, value }),
        (reason: unknown) => ({ status: "rejected" as const, reason }),
      )
    : Promise.resolve(null);
}

export default function Home() {
  const { t, lang, locale } = useLang();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<QuestionCategory>("all");
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [busy, setBusy] = useState(false);
  const [pinnedTurns, setPinnedTurns] = useState<number[]>([]);
  const [highlightedTurns, setHighlightedTurns] = useState<number[]>([]);
  const [activeCitations, setActiveCitations] = useState<Record<number, number | null>>({});
  const [copyStatus, setCopyStatus] = useState<Record<number, "copied" | "error">>({});
  const [historyError, setHistoryError] = useState("");
  const nextTurnId = useRef(1);
  const conversationEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (turns.length === 0) return;

    document.documentElement.classList.add("chat-active");
    return () => document.documentElement.classList.remove("chat-active");
  }, [turns.length]);

  useEffect(() => {
    if (turns.length > 0) {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth";
      conversationEnd.current?.scrollIntoView({ behavior, block: "end" });
    }
  }, [turns.length, busy]);

  async function submit() {
    const submittedQuery = query.trim();
    if (!submittedQuery || busy) return;

    const turnId = nextTurnId.current;
    nextTurnId.current += 1;
    const submittedCategory = category;
    setTurns((previous) => [...previous, {
      id: turnId,
      query: submittedQuery,
      category: submittedCategory,
      status: "loading",
      fatwa: null,
      sunnah: null,
      tazkia: null,
      bookAnswers: [],
      synthesis: null,
      errors: [],
    }]);
    setQuery("");
    setHistoryError("");
    setBusy(true);
    try {
      const [fatwaOutcome, sunnahOutcome, bahishtiOutcome, tasawwufOutcome, tazkiaOutcome] = await Promise.all([
        settle(submittedCategory === "all" || submittedCategory === "fatwa" ? askQuestion(submittedQuery, lang) : null),
        settle(submittedCategory === "all" || submittedCategory === "sunnah" ? askSunnah(submittedQuery, lang) : null),
        settle(submittedCategory === "all" || submittedCategory === "bahishti-zewar"
          ? askBook("bahishti-zewar", submittedQuery)
          : null),
        settle(submittedCategory === "all" || submittedCategory === "tasawwuf"
          ? askBook("tasawaff", submittedQuery)
          : null),
        settle(submittedCategory === "all" || submittedCategory === "tazkia"
          ? askTazkia(submittedQuery)
          : null),
      ]);

      const fatwa = fatwaOutcome?.status === "fulfilled" ? fatwaOutcome.value : null;
      const sunnah = sunnahOutcome?.status === "fulfilled" ? sunnahOutcome.value : null;
      const tazkia = tazkiaOutcome?.status === "fulfilled" ? tazkiaOutcome.value : null;
      const bookAnswers: ConversationTurn["bookAnswers"] = [
        bahishtiOutcome?.status === "fulfilled"
          ? { collection: "bahishti-zewar", result: bahishtiOutcome.value }
          : null,
        tasawwufOutcome?.status === "fulfilled"
          ? { collection: "tasawwuf", result: tasawwufOutcome.value }
          : null,
      ].filter((answer): answer is { collection: BookCollection; result: BookAnswer } => answer !== null);
      let synthesis: string | null = null;
      let synthesisError: string | null = null;
      if (submittedCategory === "all") {
        try {
          synthesis = await synthesizeAllSources({
            query: submittedQuery,
            lang,
            sources: prepareSynthesisSources({
              fatwa: fatwaOutcome,
              sunnah: sunnahOutcome,
              bahishtiZewar: bahishtiOutcome,
              tasawwuf: tasawwufOutcome,
              tazkia: tazkiaOutcome,
            }),
          });
        } catch (cause) {
          synthesisError = cause instanceof Error
            ? t(`Answer synthesis: ${cause.message}`, `جواب کی تیاری: ${cause.message}`)
            : t("The answer could not be synthesized.", "جواب مرتب نہیں ہو سکا۔");
        }
      }
      const requestErrors = [
        fatwaOutcome?.status === "rejected"
          ? fatwaOutcome.reason instanceof Error
            ? t(`Fatwa: ${fatwaOutcome.reason.message}`, `فتویٰ: ${fatwaOutcome.reason.message}`)
            : t("The Fatwa service could not be reached.", "فتویٰ کی خدمت سے رابطہ نہیں ہو سکا۔")
          : null,
        sunnahOutcome?.status === "rejected"
          ? sunnahOutcome.reason instanceof Error
            ? t(`Sunnah: ${sunnahOutcome.reason.message}`, `سنت: ${sunnahOutcome.reason.message}`)
            : t("The Sunnah service could not be reached.", "سنتوں کی خدمت سے رابطہ نہیں ہو سکا۔")
          : null,
        bahishtiOutcome?.status === "rejected"
          ? bahishtiOutcome.reason instanceof Error
            ? t(`Bahishti Zewar: ${bahishtiOutcome.reason.message}`, `بہشتی زیور: ${bahishtiOutcome.reason.message}`)
            : t("The Bahishti Zewar service could not be reached.", "بہشتی زیور کی خدمت سے رابطہ نہیں ہو سکا۔")
          : null,
        tasawwufOutcome?.status === "rejected"
          ? tasawwufOutcome.reason instanceof Error
            ? t(`Tasawwuf: ${tasawwufOutcome.reason.message}`, `تصوف: ${tasawwufOutcome.reason.message}`)
            : t("The Tasawwuf service could not be reached.", "تصوف کی خدمت سے رابطہ نہیں ہو سکا۔")
          : null,
        tazkiaOutcome?.status === "rejected"
          ? tazkiaOutcome.reason instanceof Error
            ? t(`Tazkia: ${tazkiaOutcome.reason.message}`, `تزکیہ: ${tazkiaOutcome.reason.message}`)
            : t("The Tazkia service could not be reached.", "تزکیہ کی خدمت سے رابطہ نہیں ہو سکا۔")
          : null,
        synthesisError,
      ].filter((message): message is string => message !== null);

      setTurns((previous) => previous.map((turn) => turn.id === turnId
        ? { ...turn, status: "complete", fatwa, sunnah, tazkia, bookAnswers, synthesis, errors: requestErrors }
        : turn,
      ));

      if (fatwa) {
        try {
          const history = JSON.parse(localStorage.getItem("sanad-history") ?? "[]") as HistoryEntry[];
          localStorage.setItem("sanad-history", JSON.stringify([{ query: submittedQuery, result: fatwa }, ...history].slice(0, 20)));
        } catch {
          setHistoryError(t(
            "The answer was retrieved, but could not be saved to browser history.",
            "جواب حاصل ہو گیا، لیکن اسے براؤزر کی سابقہ فہرست میں محفوظ نہیں کیا جا سکا۔",
          ));
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function copyTurn(turn: ConversationTurn) {
    const answer = [
      turn.synthesis,
      turn.fatwa?.answer,
      turn.sunnah?.answer,
      turn.tazkia?.answer,
      ...turn.bookAnswers.map(({ result }) => result.answer),
    ]
      .filter((text): text is string => Boolean(text))
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(answer);
      setCopyStatus((previous) => ({ ...previous, [turn.id]: "copied" }));
    } catch {
      setCopyStatus((previous) => ({ ...previous, [turn.id]: "error" }));
    }
  }

  function startNewChat() {
    setTurns([]);
    setQuery("");
    setCategory("all");
    setPinnedTurns([]);
    setHighlightedTurns([]);
    setActiveCitations({});
    setCopyStatus({});
    setHistoryError("");
    nextTurnId.current = 1;
  }

  const pinnedMessages = turns.filter((turn) => pinnedTurns.includes(turn.id));

  return (
    <div className="min-h-screen ">
      {turns.length === 0 ? (
        <main className="mx-auto w-full max-w-[1120px] px-5 py-14 sm:py-20">
          <section className="max-w-[760px]">
            <p className="text-[12px] uppercase tracking-[.18em] text-gold">Sanad · {t("Evidence before certainty", "یقین سے پہلے دلیل")}</p>
            <h1 dir={locale.dir} className="mt-4 font-display text-5xl leading-[1.05] text-text sm:text-7xl">{t("Ask. Retrieve. Verify.", "پوچھیے، تلاش کیجیے، تصدیق کیجیے۔")}</h1>
            <p className="mt-6 max-w-[58ch] text-[16px] leading-7 text-text-muted">{t("Ask about fiqh, Sunnah, Bahishti Zewar, Tasawwuf, or Tazkia and choose which sources to search.", "فقہ، سنت، بہشتی زیور، تصوف یا تزکیہ کے بارے میں پوچھیے اور منتخب ماخذ میں تلاش کریں۔")}</p>
          </section>
          <section aria-label={t("Choose a collection", "مجموعہ منتخب کریں")} className="mt-10 grid max-w-[1120px] gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Link href="/fatwas" className="panel block p-5 transition-colors hover:border-gold/40">
              <h2 className={`text-xl text-gold ${lang === "ur" ? "font-urdu" : "font-display"}`}>{t("Fatwa", "فتویٰ")}</h2>
              <p className={`mt-2 text-sm leading-6 text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
                {t("Search Islamic rulings and review their cited sources.", "شرعی مسائل کے جوابات اور ان کے مستند مآخذ تلاش کریں۔")}
              </p>
            </Link>
            <Link href="/sunnahs" className="panel block p-5 transition-colors hover:border-gold/40">
              <h2 className={`text-xl text-gold ${lang === "ur" ? "font-urdu" : "font-display"}`}>{t("Sunnah", "سنتیں")}</h2>
              <p className={`mt-2 text-sm leading-6 text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
                {t("Explore answers and passages from Pyarey Nabi ki Pyari Sunnatein.", "پیارے نبی ﷺ کی پیاری سنتیں کتاب سے جوابات اور اقتباسات تلاش کریں۔")}
              </p>
            </Link>
            <Link href="/bahishti-zewar" className="panel block p-5 transition-colors hover:border-gold/40">
              <h2 className={`text-xl text-gold ${lang === "ur" ? "font-urdu" : "font-display"}`}>{t("Bahishti Zewar", "بہشتی زیور")}</h2>
              <p className={`mt-2 text-sm leading-6 text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
                {t("Search guidance from Maulana Ashraf Ali Thanwi's Bahishti Zewar.", "مولانا اشرف علی تھانوی کی بہشتی زیور سے رہنمائی تلاش کریں۔")}
              </p>
            </Link>
            <Link href="/tasawwuf" className="panel block p-5 transition-colors hover:border-gold/40">
              <h2 className={`text-xl text-gold ${lang === "ur" ? "font-urdu" : "font-display"}`}>{t("Tasawwuf", "تصوف")}</h2>
              <p className={`mt-2 text-sm leading-6 text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
                {t("Search guidance from Rah-e-Sulook ke Adaab aur Huqooq-e-Sheikh.", "راہِ سلوک کے آداب اور حقوقِ شیخ سے رہنمائی حاصل کریں۔")}
              </p>
            </Link>
            <Link href="/tazkia" className="panel block p-5 transition-colors hover:border-gold/40">
              <h2 className={`text-xl text-gold ${lang === "ur" ? "font-urdu" : "font-display"}`}>{t("Tazkia", "تزکیہ")}</h2>
              <p className={`mt-2 text-sm leading-6 text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
                {t("Explore answers on purification of the heart and spiritual development.", "تزکیۂ قلب اور روحانی تربیت سے متعلق جوابات تلاش کریں۔")}
              </p>
            </Link>
          </section>
          <section className="mt-12">
            <QueryInput value={query} onChange={setQuery} onSubmit={submit} busy={busy} category={category} onCategoryChange={setCategory} />
          </section>
        </main>
      ) : (
        <main className="mx-auto  flex h-[calc(100dvh-4rem)] w-full max-w-[1440px] flex-col overflow-hidden px-5 pb-2 pt-8">
          <div className={`mx-auto grid min-h-0 w-full max-w-[1400px] flex-1 gap-6 ${pinnedMessages.length > 0 ? "lg:grid-cols-[minmax(0,1fr)_250px]" : "lg:grid-cols-1"} `}>
            <div className={`mx-auto flex min-h-0 min-w-0 flex-col ${pinnedMessages.length > 0 ? "w-full" : "w-full max-w-[1120px]"} `}>
              <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain scrollbar-hidden">
            <header className="mb-8 flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[.16em] text-gold">Sanad</p>
                <h1 className={`mt-1 text-xl text-text ${lang === "ur" ? "font-urdu" : "font-display"}`}>
                  {t("Research conversation", "تحقیقی گفتگو")}
                </h1>
              </div>
              <button
                type="button"
                onClick={startNewChat}
                disabled={busy}
                className={`rounded-[var(--radius-chip)] border border-line px-3 py-2 text-[13px] text-text-muted transition-colors hover:border-gold/40 hover:text-text disabled:opacity-50 ${lang === "ur" ? "font-urdu" : ""}`}
              >
                {t("New chat", "نئی گفتگو")}
              </button>
            </header>

            {historyError && (
              <p role="alert" className="mb-5 rounded-[var(--radius-chip)] border border-red-400/40 bg-red-950/30 p-3 text-[13px] text-red-200">
                {historyError}
              </p>
            )}

            <section aria-label={t("Conversation", "گفتگو")} className="space-y-8">
              {turns.map((turn) => {
                const hasAnswers = Boolean(turn.synthesis || turn.fatwa || turn.sunnah || turn.tazkia || turn.bookAnswers.length > 0);
                const pinned = pinnedTurns.includes(turn.id);
                const highlighted = highlightedTurns.includes(turn.id);

                return (
                  <article key={turn.id} id={`turn-${turn.id}`} className="scroll-mt-24">
                    <div className="mb-4 flex justify-end">
                      <p dir="auto" className={`max-w-[88%] rounded-2xl rounded-br-md bg-surface-2 px-4 py-3 text-[15px] leading-[1.8] text-text ${lang === "ur" ? "font-urdu" : ""}`}>
                        {turn.query}
                      </p>
                    </div>
                    <div className="grid grid-cols-[30px_minmax(0,1fr)] gap-3 sm:grid-cols-[36px_minmax(0,1fr)] sm:gap-4">
                      <span aria-hidden="true" className="mt-1 flex h-8 w-8 items-center justify-center rounded-full border border-gold/35 bg-gold/10 text-gold">✦</span>
                      <section className={`min-w-0 rounded-2xl border p-4 transition-colors sm:p-5 ${highlighted ? "border-gold/55 bg-gold/[0.04]" : "border-line bg-surface/60"}`}>
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                          <span className={`text-[12px] text-text-dim ${lang === "ur" ? "font-urdu" : ""}`}>
                            {turn.category === "all"
                              ? t("All sources", "تمام مآخذ")
                              : turn.category === "fatwa"
                                ? t("Original Fatwa", "اصل فتویٰ")
                                : turn.category === "bahishti-zewar"
                                  ? t("Bahishti Zewar", "بہشتی زیور")
                                  : turn.category === "sunnah"
                                    ? t("Sunnah", "سنت")
                                    : turn.category === "tasawwuf"
                                      ? t("Tasawwuf", "تصوف")
                                      : t("Tazkia", "تزکیہ")}
                          </span>
                          {turn.status === "complete" && hasAnswers && (
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                aria-pressed={pinned}
                                onClick={() => setPinnedTurns((previous) => pinned
                                  ? previous.filter((id) => id !== turn.id)
                                  : [...previous, turn.id],
                                )}
                                className={`rounded-[var(--radius-chip)] border px-3 py-1.5 text-[12px] transition-colors ${pinned ? "border-gold/60 bg-gold/10 text-gold" : "border-line text-text-muted hover:text-text"}`}
                              >
                                {pinned ? t("Pinned", "پن شدہ") : t("Pin", "پن کریں")}
                              </button>
                              <button
                                type="button"
                                aria-pressed={highlighted}
                                onClick={() => setHighlightedTurns((previous) => highlighted
                                  ? previous.filter((id) => id !== turn.id)
                                  : [...previous, turn.id],
                                )}
                                className={`rounded-[var(--radius-chip)] border px-3 py-1.5 text-[12px] transition-colors ${highlighted ? "border-gold/60 bg-gold/10 text-gold" : "border-line text-text-muted hover:text-text"}`}
                              >
                                {highlighted ? t("Highlighted", "نمایاں") : t("Highlight", "نمایاں کریں")}
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyTurn(turn)}
                                className="rounded-[var(--radius-chip)] border border-line px-3 py-1.5 text-[12px] text-text-muted transition-colors hover:text-text"
                              >
                                {copyStatus[turn.id] === "copied" ? t("Copied", "کاپی ہو گیا") : t("Copy", "کاپی کریں")}
                              </button>
                            </div>
                          )}
                        </div>
                        {copyStatus[turn.id] === "error" && (
                          <p role="alert" className="mb-3 text-[12px] text-red-300">
                            {t("Could not copy this answer. Check your browser clipboard permissions.", "جواب کاپی نہیں ہو سکا۔ براہِ کرم براؤزر کی کلپ بورڈ اجازتیں دیکھیں۔")}
                          </p>
                        )}
                        {turn.status === "loading" && (
                          <div aria-live="polite" className="rounded-xl border border-line bg-ink-2 p-4">
                            <PipelineDiagram activeKey="verify" compact />
                            <p className={`mt-4 text-center text-[13px] text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
                              {turn.category === "all"
                                ? t("Searching all datasets and preparing a concise answer…", "تمام ڈیٹاسیٹس میں تلاش اور مختصر جواب کی تیاری جاری ہے…")
                                : t("Searching the selected sources…", "منتخب مآخذ میں تلاش جاری ہے…")}
                            </p>
                          </div>
                        )}
                        {turn.synthesis && <AllSourcesAnswer answer={turn.synthesis} />}
                        {turn.errors.map((error) => (
                          <p key={error} role="alert" className="mb-3 rounded-[var(--radius-chip)] border border-red-400/40 bg-red-950/30 p-3 text-[13px] text-red-200">
                            {error}
                          </p>
                        ))}
                        <details
                          open={turn.category !== "all" || (turn.status === "complete" && !turn.synthesis)}
                          className="mt-4"
                        >
                          {turn.category === "all" && (
                            <summary className={`cursor-pointer rounded-[var(--radius-chip)] border border-line bg-ink-2 px-4 py-3 text-[14px] text-text-muted transition-colors hover:border-gold/40 hover:text-text ${lang === "ur" ? "font-urdu" : ""}`}>
                              {turn.status === "complete" && !turn.synthesis
                                ? t("Individual source results", "ہر ماخذ کے الگ جوابات")
                                : t("Show individual source results", "ہر ماخذ کا الگ جواب دیکھیں")}
                            </summary>
                          )}
                          <div className={turn.category === "all" ? "pt-2" : ""}>
                        {turn.fatwa && (
                          <section aria-labelledby={`fatwa-answer-heading-${turn.id}`} className="mt-4 space-y-3">
                            <h3 id={`fatwa-answer-heading-${turn.id}`} className={`text-[16px] text-gold ${lang === "ur" ? "font-urdu" : ""}`}>
                              {t("Fatwa answer", "فتویٰ کا جواب")}
                            </h3>
                            {turn.fatwa.confidence === "grounded" ? (
                              <AnswerCard
                                answer={turn.fatwa.answer}
                                englishTranslation={turn.fatwa.englishTranslation}
                                citations={turn.fatwa.citations}
                                activeCitation={activeCitations[turn.id] ?? null}
                                onActivate={(citation) => setActiveCitations((previous) => ({ ...previous, [turn.id]: citation }))}
                                idPrefix={`turn-${turn.id}`}
                              />
                            ) : (
                              <NeedsReviewState
                                reason={turn.fatwa.citations.length ? "weak-match" : "no-sources"}
                                sourceCount={turn.fatwa.citations.length}
                              />
                            )}
                            {turn.fatwa.citations.length > 0 && (
                              <aside aria-label={t("Fatwa verification and sources", "فتویٰ کی تصدیق اور مآخذ")} className="space-y-3">
                                <VerificationBadge confidence={turn.fatwa.confidence} sourceCount={turn.fatwa.citations.length} />
                                {turn.fatwa.citations.map((citation) => (
                                  <SourceCard
                                    key={citation.n}
                                    citation={citation}
                                    active={activeCitations[turn.id] === citation.n}
                                    onActivate={(value) => setActiveCitations((previous) => ({ ...previous, [turn.id]: value }))}
                                    showExcerpt={false}
                                    showMatch={false}
                                    idPrefix={`turn-${turn.id}`}
                                  />
                                ))}
                              </aside>
                            )}
                          </section>
                        )}
                        {turn.sunnah && (
                          <section aria-labelledby={`sunnah-answer-heading-${turn.id}`} className="mt-5 space-y-3">
                            <h3 id={`sunnah-answer-heading-${turn.id}`} className={`text-[16px] text-gold ${lang === "ur" ? "font-urdu" : ""}`}>
                              {t("Sunnah answer", "سنت کا جواب")}
                            </h3>
                            <SunnahAnswerCard
                              answer={turn.sunnah.answer}
                              englishTranslation={turn.sunnah.english_translation}
                              query={turn.query}
                            />
                            {turn.sunnah.sources.length > 0 && (
                              <aside aria-label={t("Sunnah references", "سنت کے حوالے")} className="space-y-3">
                                <h4 className={`text-[12px] text-text-dim ${lang === "ur" ? "font-urdu" : ""}`}>
                                  {t(SUNNAH_BOOK.en, SUNNAH_BOOK.ur)}
                                </h4>
                                {turn.sunnah.sources.map((source, index) => {
                                  const sectionTitle = getSectionTitle(source.section);
                                  const duplicate = turn.sunnah !== null
                                    && isPassageAlreadyInAnswer(turn.sunnah.answer, source.snippet);
                                  if (duplicate && !sectionTitle) return null;
                                  return (
                                    <article key={`${source.section ?? "source"}-${index}`} className="rounded-[var(--radius-source)] border border-line bg-surface p-4">
                                      {sectionTitle && <h5 dir="auto" className={`text-[14px] leading-[2] text-gold ${lang === "ur" ? "font-urdu" : ""}`}>{sectionTitle}</h5>}
                                      {!duplicate && (
                                        <p dir="auto" className={`mt-2 whitespace-pre-wrap text-[13px] leading-[2] text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
                                          {source.snippet}
                                        </p>
                                      )}
                                    </article>
                                  );
                                })}
                              </aside>
                            )}
                          </section>
                        )}
                        {turn.tazkia && (
                          <section aria-labelledby={`tazkia-answer-heading-${turn.id}`} className="mt-5 space-y-3">
                            <h3 id={`tazkia-answer-heading-${turn.id}`} className={`text-[16px] text-gold ${lang === "ur" ? "font-urdu" : ""}`}>
                              {t("Tazkia answer", "تزکیہ کا جواب")}
                            </h3>
                            <TazkiaAnswer result={turn.tazkia} lang={lang} />
                          </section>
                        )}
                        {turn.bookAnswers.map(({ collection, result }) => (
                          <section
                            key={collection}
                            aria-label={collection === "bahishti-zewar"
                              ? t("Bahishti Zewar answer", "بہشتی زیور کا جواب")
                              : t("Tasawwuf answer", "تصوف کا جواب")}
                            className="mt-5"
                          >
                            <h3 className={`mb-3 text-[16px] text-gold ${lang === "ur" ? "font-urdu" : ""}`}>
                              {collection === "bahishti-zewar" ? t("Bahishti Zewar", "بہشتی زیور") : t("Tasawwuf", "تصوف")}
                            </h3>
                            <BookCollectionAnswer collection={collection} result={result} />
                          </section>
                        ))}
                          </div>
                        </details>
                      </section>
                    </div>
                  </article>
                );
              })}
            </section>
            <div ref={conversationEnd} aria-hidden="true" className="h-4 scroll-mb-40" />
              </section>

          <div className="z-20 w-full shrink-0 bg-background pb-3 pt-3">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (query.trim() && !busy) void submit();
              }}
              className="rounded-2xl border border-line bg-surface p-3 shadow-[0_8px_32px_rgba(0,0,0,.24)] sm:p-4"
            >
              <label htmlFor="chat-query" className="sr-only">{t("Ask a follow-up question", "مزید سوال پوچھیے")}</label>
              <textarea
                id="chat-query"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && query.trim() && !busy) {
                    event.preventDefault();
                    void submit();
                  }
                }}
                dir={locale.dir}
                lang={locale.code}
                rows={2}
                placeholder={t("Ask a follow-up question…", "مزید سوال پوچھیے…")}
                className={`scrollbar-hidden max-h-32 w-full resize-none overflow-y-auto bg-transparent px-2 py-2 text-[15px] leading-[1.8] text-text outline-none placeholder:text-text-dim ${lang === "ur" ? "font-urdu" : ""}`}
                disabled={busy}
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                <div className="flex items-center gap-2">
                  <label htmlFor="chat-category" className="sr-only">{t("Search in", "تلاش کریں")}</label>
                  <select
                    id="chat-category"
                    value={category}
                    onChange={(event) => {
                      const selected = event.currentTarget.value;
                      if (
                        selected === "all"
                        || selected === "fatwa"
                        || selected === "bahishti-zewar"
                        || selected === "sunnah"
                        || selected === "tasawwuf"
                        || selected === "tazkia"
                      ) {
                        setCategory(selected);
                      }
                    }}
                    className="recessed max-w-[180px] rounded-[var(--radius-chip)] px-3 py-2 text-[12px] text-text outline-none"
                  >
                    <option value="all">{t("All sources", "تمام مآخذ")}</option>
                    <option value="fatwa">{t("Original Fatwa", "اصل فتویٰ")}</option>
                    <option value="bahishti-zewar">{t("Bahishti Zewar", "بہشتی زیور")}</option>
                    <option value="sunnah">{t("Sunnah", "سنت")}</option>
                    <option value="tasawwuf">{t("Tasawwuf", "تصوف")}</option>
                    <option value="tazkia">{t("Tazkia", "تزکیہ")}</option>
                  </select>
                  <span className="hidden text-[11px] text-text-dim sm:inline">
                    {t("Enter to send · Shift+Enter for a new line", "بھیجنے کے لیے Enter · نئی سطر کے لیے Shift+Enter")}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={!query.trim() || busy}
                  className={`rounded-[var(--radius-chip)] bg-gold px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:bg-[color-mix(in_oklab,var(--gold)_88%,white)] disabled:cursor-not-allowed disabled:bg-line disabled:text-text-dim ${lang === "ur" ? "font-urdu" : ""}`}
                >
                  {busy ? t("Searching…", "تلاش جاری ہے…") : t("Send", "بھیجیں")}
                </button>
              </div>
            </form>
          </div>
            </div>

            {pinnedMessages.length > 0 && (
              <aside
                aria-label={t("Pinned answers", "پن کیے گئے جوابات")}
                className="panel h-fit w-full p-4 lg:sticky lg:top-24 lg:w-[250px] lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"
              >
                <h2 className={`text-[14px] text-gold ${lang === "ur" ? "font-urdu" : ""}`}>
                  {t("Pinned answers", "پن کیے گئے جوابات")}
                </h2>
                <ul className="mt-3 space-y-2">
                  {pinnedMessages.map((turn) => (
                    <li key={turn.id} className="flex items-center justify-between gap-2 rounded-[var(--radius-chip)] border border-line bg-ink-2 px-3 py-2">
                      <a href={`#turn-${turn.id}`} className="min-w-0 text-[13px] text-text-muted hover:text-text">
                        <span className="block truncate">{turn.query}</span>
                        <span className="mt-1 block truncate text-text-dim">
                          {[turn.fatwa?.answer, turn.sunnah?.answer, turn.tazkia?.answer, ...turn.bookAnswers.map(({ result }) => result.answer)].filter(Boolean).join(" · ")}
                        </span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setPinnedTurns((previous) => previous.filter((id) => id !== turn.id))}
                        className="shrink-0 text-[12px] text-text-dim hover:text-text"
                      >
                        {t("Unpin", "پن ہٹائیں")}
                      </button>
                    </li>
                  ))}
                </ul>
              </aside>
            )}
          </div>
        </main>
      )}
    </div>
  );
}

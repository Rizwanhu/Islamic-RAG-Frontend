"use client";

import { useState } from "react";
import { askBook } from "@/lib/book-api";
import { askQuestion } from "@/lib/api";
import type { AskResult, BookAnswer, HistoryEntry } from "@/lib/types";
import { useLang } from "@/lib/lang";
import { AnswerCard } from "@/components/AnswerCard";
import { BookCollectionAnswer } from "@/components/BookCollectionAnswer";
import { NeedsReviewState } from "@/components/NeedsReviewState";
import { PipelineDiagram } from "@/components/PipelineDiagram";
import { SourceCard } from "@/components/SourceCard";
import { VerificationBadge } from "@/components/VerificationBadge";

type FatwaCollection = "original" | "bahishti-zewar" | "all";

function settle<T>(request: Promise<T> | null) {
  return request
    ? request.then(
        (value) => ({ status: "fulfilled" as const, value }),
        (reason: unknown) => ({ status: "rejected" as const, reason }),
      )
    : Promise.resolve(null);
}

const EXAMPLES = {
  en: [
    "Is bank interest permissible?",
    "What is the ruling on fasting while traveling?",
    "How should missed prayers be made up?",
  ],
  ur: [
    "بینک کے سود اور منافع کا شرعی حکم کیا ہے؟",
    "سفر میں روزہ رکھنے کا کیا حکم ہے؟",
    "قضا نمازیں کیسے ادا کی جائیں؟",
  ],
};

export default function FatwasPage() {
  const { lang, locale, t } = useLang();
  const [query, setQuery] = useState("");
  const [collection, setCollection] = useState<FatwaCollection>("original");
  const [result, setResult] = useState<{ original: AskResult | null; bahishtiZewar: BookAnswer | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [activeCitation, setActiveCitation] = useState<number | null>(null);

  async function submit() {
    const submittedQuery = query.trim();
    const submittedCollection = collection;
    if (!submittedQuery || busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    setActiveCitation(null);

    try {
      const [originalOutcome, bahishtiOutcome] = await Promise.all([
        settle(submittedCollection !== "bahishti-zewar" ? askQuestion(submittedQuery, lang) : null),
        settle(submittedCollection !== "original" ? askBook("bahishti-zewar", submittedQuery) : null),
      ]);
      const original = originalOutcome?.status === "fulfilled" ? originalOutcome.value : null;
      const bahishtiZewar = bahishtiOutcome?.status === "fulfilled" ? bahishtiOutcome.value : null;
      setResult({ original, bahishtiZewar });

      const errors = [
        originalOutcome?.status === "rejected"
          ? `Original Fatwa: ${originalOutcome.reason instanceof Error ? originalOutcome.reason.message : "The service could not be reached."}`
          : null,
        bahishtiOutcome?.status === "rejected"
          ? `Bahishti Zewar: ${bahishtiOutcome.reason instanceof Error ? bahishtiOutcome.reason.message : "The service could not be reached."}`
          : null,
      ].filter((message): message is string => message !== null);
      if (errors.length > 0) setError(errors.join("\n"));

      const historyItems: HistoryEntry[] = [
        ...(original ? [{ query: submittedQuery, result: original, collection: "original-fatwa" }] : []),
        ...(bahishtiZewar ? [{ query: submittedQuery, result: bahishtiZewar, collection: "bahishti-zewar" }] : []),
      ];
      if (historyItems.length > 0) {
        try {
          const history = JSON.parse(localStorage.getItem("sanad-history") ?? "[]") as HistoryEntry[];
          localStorage.setItem("sanad-history", JSON.stringify([...historyItems, ...history].slice(0, 20)));
        } catch {
          setError((current) => [
            current,
            t(
              "The answer was retrieved, but could not be saved to browser history.",
              "جواب حاصل ہو گیا، لیکن اسے براؤزر کی سابقہ فہرست میں محفوظ نہیں کیا جا سکا۔",
            ),
          ].filter(Boolean).join("\n"));
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-14 sm:py-20" dir={locale.dir} lang={locale.code}>
      <section className="max-w-[800px]">
        <p className="text-[12px] uppercase tracking-[.18em] text-gold">Sanad · {t("Fatwa research", "فتویٰ کی تحقیق")}</p>
        <h1 className={`mt-4 text-4xl leading-[1.4] text-text sm:text-6xl ${lang === "ur" ? "font-urdu" : "font-display"}`}>
          {t("Ask about a Fatwa.", "فتویٰ کے بارے میں پوچھیے۔")}
        </h1>
        <p className={`mt-5 max-w-[60ch] text-[17px] leading-[2.2] text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
          {t(
            "Search the original Fatwa collection, Bahishti Zewar, or both, and review their references alongside each answer.",
            "اصل فتاویٰ، بہشتی زیور یا دونوں میں تلاش کریں اور ہر جواب کے ساتھ اس کا حوالہ دیکھیں۔",
          )}
        </p>
      </section>

      <form
        className="panel mt-10 max-w-[800px] p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (query.trim() && !busy) void submit();
        }}
      >
        <label htmlFor="fatwa-collection" className={`text-[15px] text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
          {t("Search in", "تلاش کریں")}
        </label>
        <select
          id="fatwa-collection"
          value={collection}
          onChange={(event) => {
            const selected = event.currentTarget.value;
            if (selected === "original" || selected === "bahishti-zewar" || selected === "all") {
              setCollection(selected);
            }
          }}
          className="recessed mt-3 block rounded-[var(--radius-chip)] px-3 py-2 text-[13px] text-text outline-none focus:border-gold/60"
        >
          <option value="original">{t("Original Fatwa (default)", "اصل فتویٰ (طے شدہ)")}</option>
          <option value="bahishti-zewar">{t("Bahishti Zewar", "بہشتی زیور")}</option>
          <option value="all">{t("Select all Fatwa sources", "تمام فتاویٰ کے مآخذ")}</option>
        </select>
        <label htmlFor="fatwa-query" className={`mt-4 block text-[15px] text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
          {t("Your question", "آپ کا سوال")}
        </label>
        <textarea
          id="fatwa-query"
          dir={locale.dir}
          lang={locale.code}
          rows={3}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && query.trim() && !busy) {
              event.preventDefault();
              void submit();
            }
          }}
          placeholder={t("Ask a question about an Islamic ruling.", "کسی شرعی مسئلے کے بارے میں سوال پوچھیے۔")}
          className={`recessed mt-4 w-full resize-y p-4 text-[16px] leading-[2.2] text-text outline-none ${lang === "ur" ? "font-urdu" : ""}`}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          {EXAMPLES[lang].map((example) => (
            <button
              key={example}
              type="button"
              dir={locale.dir}
              onClick={() => setQuery(example)}
              className={`rounded-[var(--radius-chip)] border border-line bg-ink-2 px-3 py-2 text-start text-text-muted transition-colors hover:border-gold/40 hover:text-text ${lang === "ur" ? "font-urdu text-[13px] leading-[2]" : "text-[13px]"}`}
            >
              {example}
            </button>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className={`text-[13px] text-text-dim ${lang === "ur" ? "font-urdu" : ""}`}>
            {t("References are shown for each selected source.", "منتخب ماخذ کا حوالہ ہر جواب کے ساتھ دکھایا جائے گا۔")}
          </p>
          <button
            type="submit"
            disabled={!query.trim() || busy}
            className={`rounded-[var(--radius-chip)] bg-gold px-5 py-2.5 text-[15px] text-ink transition-colors hover:bg-[color-mix(in_oklab,var(--gold)_88%,white)] disabled:cursor-not-allowed disabled:bg-line disabled:text-text-dim ${lang === "ur" ? "font-urdu" : ""}`}
          >
            {busy ? t("Searching…", "تلاش جاری ہے…") : t("Ask Fatwa", "فتویٰ پوچھیں")}
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className={`mt-5 max-w-[800px] whitespace-pre-line rounded-[var(--radius-chip)] border border-red-400/40 bg-red-950/30 p-4 text-red-200 ${lang === "ur" ? "font-urdu" : ""}`}>
          {error}
        </p>
      )}

      {busy && (
        <div className="panel mt-8 max-w-[800px] p-6">
          <PipelineDiagram activeKey="verify" compact />
          <p className={`mt-5 text-center text-sm text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
            {collection === "original"
              ? t("Searching the original Fatwa collection…", "اصل فتاویٰ میں تلاش جاری ہے…")
              : collection === "bahishti-zewar"
                ? t("Searching Bahishti Zewar…", "بہشتی زیور میں تلاش جاری ہے…")
                : t("Searching all Fatwa sources…", "تمام فتاویٰ کے مآخذ میں تلاش جاری ہے…")}
          </p>
        </div>
      )}

      {result && (
        <section className="mt-8 max-w-[800px] space-y-8">
          {result.original && (
            <section aria-label={t("Original Fatwa answer", "اصل فتویٰ کا جواب")} className="space-y-4">
              <h2 className={`text-2xl text-gold ${lang === "ur" ? "font-urdu" : ""}`}>{t("Original Fatwa", "اصل فتویٰ")}</h2>
              {result.original.confidence === "grounded" ? (
                <AnswerCard
                  answer={result.original.answer}
                  englishTranslation={result.original.englishTranslation}
                  citations={result.original.citations}
                  activeCitation={activeCitation}
                  onActivate={setActiveCitation}
                />
              ) : (
                <NeedsReviewState
                  reason={result.original.citations.length ? "weak-match" : "no-sources"}
                  sourceCount={result.original.citations.length}
                />
              )}
              {result.original.citations.length > 0 && (
                <aside aria-label={t("Original Fatwa references", "اصل فتویٰ کے مآخذ")} className="space-y-4">
                  <VerificationBadge confidence={result.original.confidence} sourceCount={result.original.citations.length} />
                  {result.original.citations.map((citation) => (
                    <SourceCard
                      key={citation.n}
                      citation={citation}
                      active={activeCitation === citation.n}
                      onActivate={setActiveCitation}
                      showExcerpt={false}
                      showMatch={false}
                    />
                  ))}
                </aside>
              )}
            </section>
          )}
          {result.bahishtiZewar && (
            <section aria-label={t("Bahishti Zewar answer and reference", "بہشتی زیور کا جواب اور حوالہ")}>
              <BookCollectionAnswer collection="bahishti-zewar" result={result.bahishtiZewar} />
            </section>
          )}
        </section>
      )}
    </main>
  );
}

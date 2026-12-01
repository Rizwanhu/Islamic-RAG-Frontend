"use client";

import { useState } from "react";
import { BookAnswerCard } from "@/components/BookAnswerCard";
import { BookReferenceCard } from "@/components/BookReferenceCard";
import { PipelineDiagram } from "@/components/PipelineDiagram";
import { askBook } from "@/lib/book-api";
import { useLang } from "@/lib/lang";
import type { BookAnswer, BookSource } from "@/lib/types";

const BOOK_TITLE = "راہِ سلوک کے آداب اور حقوقِ شیخ";
const BOOK_AUTHOR = "حضرت مولانا شاہ حکیم محمد اختر صاحب رحمۃ اللہ علیہ";

const SUGGESTIONS = {
  en: [
    "What are the etiquettes of spiritual companionship?",
    "What are the rights of a spiritual guide?",
    "How should a seeker benefit from their shaykh?",
  ],
  ur: [
    "راہِ سلوک کے آداب کیا ہیں؟",
    "شیخ کے کیا حقوق ہیں؟",
    "طالبِ حق اپنے شیخ سے کس طرح فائدہ اٹھائے؟",
  ],
};

function traceDetails(source?: BookSource) {
  const trace: Array<{ label: string; value: string }> = [];
  if (source?.record_id !== undefined && source.record_id !== null) {
    trace.push({ label: "Record ID", value: String(source.record_id) });
  }
  if (source?.distance !== undefined && source.distance !== null) {
    trace.push({ label: "Distance", value: String(source.distance) });
  }
  return trace;
}

export default function TasawwufPage() {
  const { lang, locale, t } = useLang();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<BookAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    const submittedQuery = query.trim();
    if (!submittedQuery || busy) return;

    setBusy(true);
    setError("");
    setResult(null);
    try {
      setResult(await askBook("tasawaff", submittedQuery));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t(
        "The Tasawwuf service could not be reached.",
        "تصوف کی خدمت سے رابطہ نہیں ہو سکا۔",
      ));
    } finally {
      setBusy(false);
    }
  }

  const source = result?.sources?.[0];

  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-14 sm:py-20" dir={locale.dir} lang={locale.code}>
      <section className="max-w-[800px]">
        <p className="text-[12px] uppercase tracking-[.18em] text-gold">Sanad · {t("Tasawwuf", "تصوف")}</p>
        <h1 className={`mt-4 text-4xl leading-[1.8] text-text sm:text-6xl ${lang === "ur" ? "font-urdu" : "font-display"}`}>
          {BOOK_TITLE}
        </h1>
        <p className={`mt-5 max-w-[60ch] text-[17px] leading-[2.2] text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
          {t(
            "Ask about the etiquettes of the spiritual path and the rights of the shaykh, with the relevant chapter and section.",
            "راہِ سلوک کے آداب اور حقوقِ شیخ کے بارے میں سوال پوچھیے اور متعلقہ باب و فصل کے ساتھ جواب حاصل کیجیے۔",
          )}
        </p>
      </section>

      <form
        className="panel mt-10 max-w-[800px] p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label htmlFor="tasawwuf-query" className={`text-[15px] text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
          {t("Your question", "آپ کا سوال")}
        </label>
        <textarea
          id="tasawwuf-query"
          dir={locale.dir}
          lang={locale.code}
          rows={3}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("Ask a question about Tasawwuf.", "تصوف کے بارے میں سوال پوچھیے۔")}
          className={`recessed mt-4 w-full resize-y p-4 text-[16px] leading-[2.2] text-text outline-none ${lang === "ur" ? "font-urdu" : ""}`}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          {SUGGESTIONS[lang].map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setQuery(suggestion)}
              className={`rounded-[var(--radius-chip)] border border-line bg-ink-2 px-3 py-2 text-start text-text-muted transition-colors hover:border-gold/40 hover:text-text ${lang === "ur" ? "font-urdu text-[13px] leading-[2]" : "text-[13px]"}`}
            >
              {suggestion}
            </button>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className={`text-[13px] text-text-dim ${lang === "ur" ? "font-urdu" : ""}`}>
            {t("Relevant chapters and sections are shown with each answer.", "ہر جواب کے ساتھ متعلقہ باب اور فصل دکھائے جائیں گے۔")}
          </p>
          <button
            type="submit"
            disabled={!query.trim() || busy}
            className={`rounded-[var(--radius-chip)] bg-gold px-5 py-2.5 text-[15px] text-ink transition-colors hover:bg-[color-mix(in_oklab,var(--gold)_88%,white)] disabled:cursor-not-allowed disabled:bg-line disabled:text-text-dim ${lang === "ur" ? "font-urdu" : ""}`}
          >
            {busy ? t("Searching…", "تلاش جاری ہے…") : t("Ask question", "سوال پوچھیں")}
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className={`mt-5 max-w-[800px] rounded-[var(--radius-chip)] border border-red-400/40 bg-red-950/30 p-4 text-red-200 ${lang === "ur" ? "font-urdu" : ""}`}>
          {error}
        </p>
      )}

      {busy && (
        <div className="panel mt-8 max-w-[800px] p-6">
          <PipelineDiagram activeKey="verify" compact />
          <p className={`mt-5 text-center text-sm text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
            {t("Searching Tasawwuf sources…", "تصوف کے مآخذ میں تلاش جاری ہے…")}
          </p>
        </div>
      )}

      {result && (
        <section className="mt-8 grid max-w-[1120px] gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <BookAnswerCard answer={result.answer} englishTranslation={result.english_translation} />
          <BookReferenceCard
            bookTitle={source?.book_title?.trim() || BOOK_TITLE}
            author={source?.author?.trim() || BOOK_AUTHOR}
            fields={[
              {
                label: t("Chapter", "باب"),
                value: source?.chapter?.trim() || t("Chapter not provided", "باب دستیاب نہیں"),
              },
              {
                label: t("Section", "فصل"),
                value: source?.section?.trim() || t("Section not provided", "فصل دستیاب نہیں"),
              },
            ]}
            trace={traceDetails(source)}
            snippet={source?.snippet}
          />
        </section>
      )}
    </main>
  );
}

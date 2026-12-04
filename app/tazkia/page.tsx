"use client";

import { useState } from "react";
import { PipelineDiagram } from "@/components/PipelineDiagram";
import { TazkiaAnswer } from "@/components/TazkiaAnswer";
import { askTazkia, type TazkiaResponse } from "@/lib/tazkia-api";
import { useLang } from "@/lib/lang";

const SUGGESTIONS = {
  en: [
    "What are the virtues of glorifying Allah and declaring His perfection?",
    "What are the virtues of earning halal provision and showing selflessness toward one another?",
    "What are the virtues and etiquettes of visiting the sick?",
  ],
  ur: [
    "تسبیح اور اللہ کی پاکی بیان کرنے کی کیا فضیلت ہے؟",
    "رزقِ حلال کمانے اور باہمی ایثار کی کیا فضیلت ہے؟",
    "بیمار کی عیادت کرنے کی فضیلت اور آداب کیا ہیں؟",
  ],
};

export default function TazkiaPage() {
  const { lang, locale, t } = useLang();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<TazkiaResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    const submittedQuery = query.trim();
    if (!submittedQuery || busy) return;

    setBusy(true);
    setError("");
    setResult(null);
    try {
      setResult(await askTazkia(submittedQuery));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t(
        "The Tazkia service could not be reached.",
        "تزکیہ کی خدمت سے رابطہ نہیں ہو سکا۔",
      ));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-14 sm:py-20" dir={locale.dir} lang={locale.code}>
      <section className="max-w-[800px]">
        <p className="text-[12px] uppercase tracking-[.18em] text-gold">Sanad · {t("Tazkia", "تزکیہ")}</p>
        <h1 className={`mt-4 text-4xl leading-[1.4] text-text sm:text-6xl ${lang === "ur" ? "font-urdu" : "font-display"}`}>
          {t("Ask about Tazkia.", "تزکیہ کے بارے میں پوچھیے۔")}
        </h1>
        <p className={`mt-5 max-w-[60ch] text-[17px] leading-[2.2] text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
          {t(
            "Explore guidance on purification of the heart and spiritual development.",
            "تزکیۂ قلب اور روحانی تربیت سے متعلق رہنمائی حاصل کریں۔",
          )}
        </p>
      </section>

      <aside className={`panel mt-8 max-w-[800px] border-gold/25 p-4 text-[14px] leading-7 text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
        {t(
          "Answers are retrieved from the Tazkia collection. A source link appears when a relevant record is matched.",
          "جوابات تزکیہ کے مجموعے سے تلاش کیے جاتے ہیں۔ متعلقہ ریکارڈ ملنے پر اس کا ماخذی لنک دکھایا جائے گا۔",
        )}
      </aside>

      <form
        className="panel mt-6 max-w-[800px] p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label htmlFor="tazkia-query" className={`text-[15px] text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
          {t("Your question", "آپ کا سوال")}
        </label>
        <textarea
          id="tazkia-query"
          dir={locale.dir}
          lang={locale.code}
          rows={3}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("Ask a question about Tazkia.", "تزکیہ کے بارے میں سوال پوچھیے۔")}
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
            {t("Matched source references are linked with the answer.", "جواب کے ساتھ متعلقہ ماخذ کا لنک دیا جائے گا۔")}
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
        <p role="alert" className={`mt-5 max-w-[800px] whitespace-pre-wrap rounded-[var(--radius-chip)] border border-red-400/40 bg-red-950/30 p-4 text-red-200 ${lang === "ur" ? "font-urdu" : ""}`}>
          {error}
        </p>
      )}

      {busy && (
        <div className="panel mt-8 max-w-[800px] p-6">
          <PipelineDiagram activeKey="verify" compact />
          <p className={`mt-5 text-center text-sm text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
            {t("Searching Tazkia sources…", "تزکیہ کے مآخذ میں تلاش جاری ہے…")}
          </p>
        </div>
      )}

      {result && (
        <section className="mt-8 max-w-[800px] space-y-4">
          <h2 className={`text-[16px] text-gold ${lang === "ur" ? "font-urdu" : ""}`}>
            {t("Tazkia answer", "تزکیہ کا جواب")}
          </h2>
          <TazkiaAnswer result={result} lang={lang} />
        </section>
      )}
    </main>
  );
}

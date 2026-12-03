"use client";

import { useState } from "react";
import type { Language } from "@/lib/types";
import type { TazkiaResponse } from "@/lib/tazkia-api";
import { useLang } from "@/lib/lang";
import { BoldText } from "./BoldText";

export function TazkiaAnswer({ result, lang }: { result: TazkiaResponse; lang: Language }) {
  const { t } = useLang();
  const [showTranslation, setShowTranslation] = useState(false);
  const englishTranslation = result.english_translation?.trim();
  const source = result.sources[0];
  const href = source?.url || source?.source;
  const isHttpUrl = (() => {
    if (!href) return false;
    try {
      const protocol = new URL(href).protocol;
      return protocol === "http:" || protocol === "https:";
    } catch {
      return false;
    }
  })();

  return (
    <article className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className={`text-[18px] text-text ${lang === "ur" ? "font-urdu" : "font-display"}`}>
          {t("Answer", "جواب")}
        </h3>
        {englishTranslation && (
          <button
            type="button"
            aria-expanded={showTranslation}
            onClick={() => setShowTranslation((visible) => !visible)}
            className="rounded-[var(--radius-chip)] border border-line px-3 py-1.5 text-[12px] text-text-muted transition-colors hover:border-gold/40 hover:text-text"
          >
            {showTranslation ? t("Hide English", "انگریزی چھپائیں") : t("Translate to English", "انگریزی میں ترجمہ")}
          </button>
        )}
      </div>
      <p dir="rtl" lang="ur" className="mt-4 whitespace-pre-wrap text-[16px] leading-[2.1] text-text font-urdu">
        <BoldText>{result.answer}</BoldText>
      </p>
      {showTranslation && englishTranslation && (
        <div className="mt-5 border-t border-line pt-5" dir="ltr" lang="en">
          <p className="text-[12px] font-semibold uppercase tracking-[.12em] text-gold">
            {t("English translation", "انگریزی ترجمہ")}
          </p>
          <p className="mt-3 whitespace-pre-wrap text-[16px] leading-[1.75] text-text">
            <BoldText>{englishTranslation}</BoldText>
          </p>
        </div>
      )}
      {isHttpUrl && href && (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className={`mt-4 inline-flex text-[13px] text-gold underline-offset-4 hover:underline ${lang === "ur" ? "font-urdu" : ""}`}
        >
          {source.title || source.url || source.source}
        </a>
      )}
    </article>
  );
}

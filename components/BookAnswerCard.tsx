"use client";

import { useState } from "react";
import { useLang } from "@/lib/lang";
import { BoldText } from "./BoldText";

export function BookAnswerCard({
  answer,
  englishTranslation,
}: {
  answer: string;
  englishTranslation?: string | null;
}) {
  const { lang, t } = useLang();
  const [showTranslation, setShowTranslation] = useState(false);

  return (
    <article className="panel p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className={`text-[26px] text-text ${lang === "ur" ? "font-urdu" : "font-display"}`}>
          {t("Answer", "جواب")}
        </h2>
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
      <hr className="rule my-5" />
      <p dir="auto" className={`whitespace-pre-wrap text-[16px] leading-[2] text-text ${lang === "ur" ? "font-urdu" : ""}`}>
        <BoldText>{answer}</BoldText>
      </p>
      {showTranslation && englishTranslation && (
        <div className="mt-5 border-t border-line pt-5" dir="ltr">
          <p className="text-[12px] font-semibold uppercase tracking-[.12em] text-gold">
            {t("English translation", "انگریزی ترجمہ")}
          </p>
          <p className="mt-3 whitespace-pre-wrap text-[16px] leading-[1.75] text-text">
            <BoldText>{englishTranslation}</BoldText>
          </p>
        </div>
      )}
    </article>
  );
}

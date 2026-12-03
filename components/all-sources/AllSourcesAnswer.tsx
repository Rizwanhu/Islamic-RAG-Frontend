"use client";

import { useLang } from "@/lib/lang";
import { BoldText } from "@/components/BoldText";

export function AllSourcesAnswer({ answer }: { answer: string }) {
  const { lang, t } = useLang();

  return (
    <section aria-label={t("Answer synthesized from all sources", "تمام مآخذ سے مرتب جواب")} className="mt-4">
      <h3 className={`mb-3 text-[16px] text-gold ${lang === "ur" ? "font-urdu" : ""}`}>
        {t("Answer from all sources", "تمام مآخذ سے جواب")}
      </h3>
      <article className="panel p-6 sm:p-8">
        <p dir="auto" className={`whitespace-pre-wrap text-[16px] leading-[1.9] text-text ${lang === "ur" ? "font-urdu" : ""}`}>
          <BoldText>{answer}</BoldText>
        </p>
        <p className={`mt-5 border-t border-line pt-4 text-[12px] text-text-dim ${lang === "ur" ? "font-urdu" : ""}`}>
          {t(
            "Based only on retrieved results; missing or irrelevant information is not inferred.",
            "یہ جواب صرف حاصل شدہ نتائج پر مبنی ہے؛ غیر موجود یا غیر متعلق معلومات فرض نہیں کی گئیں۔",
          )}
        </p>
      </article>
    </section>
  );
}

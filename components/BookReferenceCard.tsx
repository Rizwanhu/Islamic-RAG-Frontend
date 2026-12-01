"use client";

import { useLang } from "@/lib/lang";

type BookReferenceField = {
  label: string;
  value: string;
};

export function BookReferenceCard({
  bookTitle,
  author,
  fields,
  trace = [],
  snippet,
}: {
  bookTitle: string;
  author: string;
  fields: BookReferenceField[];
  trace?: BookReferenceField[];
  snippet?: string | null;
}) {
  const { lang, t } = useLang();

  return (
    <article className="rounded-[var(--radius-source)] border border-line bg-surface p-5">
      <p className="text-[11px] uppercase tracking-[.14em] text-text-dim">
        {t("Reference", "حوالہ")}
      </p>
      <h2 dir="auto" className={`mt-2 text-[18px] leading-[2] text-gold ${lang === "ur" ? "font-urdu" : ""}`}>
        {bookTitle}
      </h2>
      <dl className={`mt-3 space-y-2 text-[14px] leading-[2] text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
        <div>
          <dt className="inline text-text-dim">{t("Author: ", "مصنف: ")}</dt>
          <dd dir="auto" className="inline">{author}</dd>
        </div>
        {fields.map((field) => (
          <div key={field.label}>
            <dt className="inline text-text-dim">{field.label}: </dt>
            <dd dir="auto" className="inline">{field.value}</dd>
          </div>
        ))}
        {trace.map((field) => (
          <div key={field.label} className="text-[12px] text-text-dim">
            <dt className="inline">{field.label}: </dt>
            <dd dir="auto" className="inline">{field.value}</dd>
          </div>
        ))}
      </dl>
      {snippet && (
        <p dir="auto" className={`mt-4 whitespace-pre-wrap border-t border-line pt-4 text-[14px] leading-[2.1] text-text-muted ${lang === "ur" ? "font-urdu" : ""}`}>
          {snippet}
        </p>
      )}
    </article>
  );
}

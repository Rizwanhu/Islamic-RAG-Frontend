"use client";

import { BookAnswerCard } from "@/components/BookAnswerCard";
import { BookReferenceCard } from "@/components/BookReferenceCard";
import { useLang } from "@/lib/lang";
import type { BookAnswer, BookSource } from "@/lib/types";

export type BookCollection = "bahishti-zewar" | "tasawwuf";

const BOOK_DETAILS = {
  "bahishti-zewar": {
    en: "Bahishti Zewar",
    ur: "بہشتی زیور",
    author: "حکیم الامت مجدد ملت مولانا اشرف علی تھانوی نور اللہ مرقدہ",
  },
  tasawwuf: {
    en: "Etiquettes of the Spiritual Path and the Rights of the Shaykh",
    ur: "راہِ سلوک کے آداب اور حقوقِ شیخ",
    author: "حضرت مولانا شاہ حکیم محمد اختر صاحب رحمۃ اللہ علیہ",
  },
};

function getTraceDetails(source: BookSource | undefined, t: (en: string, ur: string) => string) {
  const trace: Array<{ label: string; value: string }> = [];
  if (source?.chunk_id !== undefined && source.chunk_id !== null) {
    trace.push({ label: t("Chunk ID", "حصہ نمبر"), value: String(source.chunk_id) });
  }
  if (source?.paragraph_ids) {
    const ids = Array.isArray(source.paragraph_ids)
      ? source.paragraph_ids.join(", ")
      : source.paragraph_ids;
    if (ids) trace.push({ label: t("Paragraph IDs", "پیراگراف نمبر"), value: ids });
  }
  if (source?.record_id !== undefined && source.record_id !== null) {
    trace.push({ label: t("Record ID", "ریکارڈ نمبر"), value: String(source.record_id) });
  }
  if (source?.distance !== undefined && source.distance !== null) {
    trace.push({ label: t("Distance", "فاصلہ"), value: String(source.distance) });
  }
  return trace;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripLeadingMetadata(text: string, label: string, value?: string | null) {
  if (!value?.trim()) return text;
  const prefix = new RegExp(`^\\s*${label}\\s*[:：]\\s*${escapeRegExp(value.trim())}\\s*`);
  return text.replace(prefix, "").trimStart();
}

function getDisplayedAnswer(collection: BookCollection, result: BookAnswer, source?: BookSource) {
  if (collection !== "tasawwuf" || !source?.snippet?.trim()) return result.answer;

  let answer = source.snippet.trim();
  const metadataAnswer = result.answer.trim();
  if (metadataAnswer && answer.startsWith(metadataAnswer)) {
    answer = answer.slice(metadataAnswer.length).trimStart();
  } else {
    answer = stripLeadingMetadata(answer, "کتاب", source.book_title);
    answer = stripLeadingMetadata(answer, "مصنف", source.author);
  }
  answer = stripLeadingMetadata(answer, "باب", source.chapter);
  answer = stripLeadingMetadata(answer, "عنوان", source.section);
  return answer || result.answer;
}

export function BookCollectionAnswer({
  collection,
  result,
}: {
  collection: BookCollection;
  result: BookAnswer;
}) {
  const { lang, t } = useLang();
  const source = result.sources?.[0];
  const details = BOOK_DETAILS[collection];
  const sourceTitle = source?.book_title?.trim();
  const bookTitle = lang === "ur"
    ? sourceTitle || details.ur
    : sourceTitle && !/[\u0600-\u06ff]/.test(sourceTitle)
      ? sourceTitle
      : details.en;

  const fields = collection === "bahishti-zewar"
    ? [{
        label: t("Heading", "عنوان"),
        value: source?.heading?.trim() || t("Heading not provided", "عنوان دستیاب نہیں"),
      }]
    : [
        {
          label: t("Chapter", "باب"),
          value: source?.chapter?.trim() || t("Chapter not provided", "باب دستیاب نہیں"),
        },
        {
          label: t("Section", "فصل"),
          value: source?.section?.trim() || t("Section not provided", "فصل دستیاب نہیں"),
        },
      ];

  return (
    <div className="space-y-5">
      <BookAnswerCard answer={getDisplayedAnswer(collection, result, source)} englishTranslation={result.english_translation} />
      <BookReferenceCard
        bookTitle={bookTitle}
        author={source?.author?.trim() || details.author}
        fields={fields}
        trace={getTraceDetails(source, t)}
        snippet={collection === "bahishti-zewar" ? source?.snippet : undefined}
      />
    </div>
  );
}

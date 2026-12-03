"use client";

import { BookAnswerCard } from "@/components/BookAnswerCard";
import type { BookAnswer, BookSource } from "@/lib/types";

export type BookCollection = "bahishti-zewar" | "tasawwuf";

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
  const source = result.sources?.[0];

  return (
    <BookAnswerCard answer={getDisplayedAnswer(collection, result, source)} englishTranslation={result.english_translation} />
  );
}

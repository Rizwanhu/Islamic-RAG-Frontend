import { proxyTazkiaQuestion } from "@/lib/book-proxy";

export function POST(request: Request) {
  return proxyTazkiaQuestion(request);
}

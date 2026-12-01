import { proxyBookQuestion } from "@/lib/book-proxy";

export function POST(request: Request) {
  return proxyBookQuestion(request, "bahishti-zewar");
}

import { z } from "zod";

const requestSchema = z.object({
  query: z.string().trim().min(1).max(1000),
});

async function proxyQuestion(
  request: Request,
  endpoint: "bahishti-zewar" | "tasawaff" | "tazkia",
  service: "book" | "Tazkia",
) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { message: "Send a question between 1 and 1000 characters." },
      { status: 400 },
    );
  }

  const configuredUrl = process.env.NEXT_PUBLIC_FATWA_API_URL;
  if (!configuredUrl) {
    return Response.json({ message: `The ${service} service is not configured.` }, { status: 503 });
  }

  let targetUrl: URL;
  try {
    targetUrl = new URL(configuredUrl);
  } catch {
    return Response.json({ message: `The ${service} service URL is invalid.` }, { status: 503 });
  }

  const configuredPath = targetUrl.pathname.replace(/\/+$/, "");
  const askRoot = configuredPath.replace(/\/ask\/[^/]+$/i, "/ask");
  targetUrl.pathname = /\/ask$/i.test(askRoot)
    ? `${askRoot}/${endpoint}`
    : `${askRoot}/ask/${endpoint}`;

  try {
    const upstream = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: parsed.data.query }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!upstream.ok) {
      console.error(`[${endpoint} API] Backend returned an error.`, { status: upstream.status });
      return Response.json({ message: `The ${service} service returned an error.` }, { status: 502 });
    }

    try {
      return Response.json(await upstream.json());
    } catch {
      console.error(`[${endpoint} API] Backend returned invalid JSON.`);
      return Response.json({ message: `The ${service} service returned an unexpected response.` }, { status: 502 });
    }
  } catch (cause) {
    console.error(`[${endpoint} API] Backend request failed.`, {
      error: cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause),
    });
    return Response.json({ message: `Could not connect to the ${service} service.` }, { status: 502 });
  }
}

export function proxyBookQuestion(request: Request, endpoint: "bahishti-zewar" | "tasawaff") {
  return proxyQuestion(request, endpoint, "book");
}

export function proxyTazkiaQuestion(request: Request) {
  return proxyQuestion(request, "tazkia", "Tazkia");
}

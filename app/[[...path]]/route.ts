import { spaHtml } from "../../src/spa";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(request: Request) {
  const { pathname } = new URL(request.url);
  if (pathname.startsWith("/api") || pathname.startsWith("/_next")) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(spaHtml, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

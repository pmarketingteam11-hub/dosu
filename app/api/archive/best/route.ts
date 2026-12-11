import { listBest } from "../../../../src/lib/voting";
import { json, logDb } from "../../../../src/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function numberParam(value: string | null): number | null {
  if (!value) return null;
  if (!/^\d{1,4}$/.test(value)) return Number.NaN;
  return Number(value);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const year = numberParam(url.searchParams.get("year"));
  const quarter = numberParam(url.searchParams.get("quarter"));
  if (Number.isNaN(year) || Number.isNaN(quarter) || (quarter != null && (quarter < 1 || quarter > 4))) {
    return json({ ok: false, error: "연도 또는 분기를 확인하지 못했습니다." }, 400);
  }
  try {
    const result = await listBest(year, quarter);
    return json({ ok: true, entries: result.entries, quarters: result.quarters });
  } catch (error) {
    logDb(error);
    return json({ ok: false, error: "QUARTERLY BEST를 읽지 못했습니다." }, 500);
  }
}

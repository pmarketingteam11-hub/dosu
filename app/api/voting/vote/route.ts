import { viewerFromRequest } from "../../../../src/lib/auth";
import { asRecord, json, logDb, readJson, sameOrigin } from "../../../../src/lib/http";
import { castVote } from "../../../../src/lib/voting";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = sameOrigin(request);
  if (blocked) return blocked;
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer) {
      return json(
        { ok: false, saved: false, error: "투표하려면 로그인해야 합니다. 메뉴의 로그인 칸을 사용해 주세요." },
        401,
      );
    }
    const body = asRecord(await readJson(request));
    const result = await castVote(viewer, typeof body?.entryId === "string" ? body.entryId : "");
    if (!result.ok) return json({ ok: false, saved: false, error: result.error }, result.status);
    return json({ ok: true, saved: true });
  } catch (error) {
    logDb(error);
    return json({ ok: false, saved: false, error: "투표를 저장하지 못했습니다." }, 500);
  }
}

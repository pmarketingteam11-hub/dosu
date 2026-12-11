import { viewerFromRequest } from "../../../../src/lib/auth";
import { asRecord, json, logDb, readJson, sameOrigin } from "../../../../src/lib/http";
import { deleteEntry, finalizeQuarter, hideEntry } from "../../../../src/lib/voting";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = sameOrigin(request);
  if (blocked) return blocked;
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer?.isAdmin) return json({ ok: false, saved: false, error: "관리자만 이 작업을 할 수 있습니다." }, 403);
    const body = asRecord(await readJson(request));
    const action = body?.action;
    if (action === "finalize") {
      const result = await finalizeQuarter();
      if (!result.ok) return json({ ok: false, saved: false, error: result.error }, 400);
      return json({ ok: true, saved: true });
    }
    const entryId = typeof body?.entryId === "string" ? body.entryId : "";
    if (action === "hide") {
      const hidden = await hideEntry(entryId);
      if (!hidden) return json({ ok: false, saved: false, error: "룩을 숨기지 못했습니다." }, 404);
      return json({ ok: true, saved: true });
    }
    if (action === "delete") {
      const removed = await deleteEntry(viewer, entryId);
      if (!removed) return json({ ok: false, saved: false, error: "룩을 지우지 못했습니다." }, 404);
      return json({ ok: true, saved: true });
    }
    return json({ ok: false, saved: false, error: "알 수 없는 관리 작업입니다." }, 400);
  } catch (error) {
    logDb(error);
    return json({ ok: false, saved: false, error: "관리 작업을 저장하지 못했습니다." }, 500);
  }
}

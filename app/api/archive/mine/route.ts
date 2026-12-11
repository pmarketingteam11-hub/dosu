import { viewerFromRequest } from "../../../../src/lib/auth";
import { listMine } from "../../../../src/lib/archive";
import { json, logDb } from "../../../../src/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer) {
      return json(
        { ok: false, saved: false, error: "로그인 후 내 룩을 볼 수 있습니다. 메뉴의 로그인 칸을 사용해 주세요." },
        401,
      );
    }
    const items = await listMine(viewer.id);
    return json({ ok: true, items });
  } catch (error) {
    logDb(error);
    return json({ ok: false, saved: false, error: "MY ARCHIVE를 읽지 못했습니다." }, 500);
  }
}

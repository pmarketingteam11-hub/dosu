import { viewerFromRequest } from "../../../../src/lib/auth";
import { deleteLook, readLook, saveLook } from "../../../../src/lib/archive";
import { cleanText, json, logDb, sameOrigin } from "../../../../src/lib/http";
import { readUpload } from "../../../../src/lib/media";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SIGN_IN = "룩을 저장하려면 로그인해야 합니다. 메뉴의 로그인 칸에서 가입하거나 로그인한 뒤 다시 시도해 주세요.";

export async function GET(request: Request) {
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer) return json({ ok: false, saved: false, error: SIGN_IN }, 401);
    const id = new URL(request.url).searchParams.get("id") ?? "";
    const look = await readLook(viewer.id, id);
    if (!look) return json({ ok: false, saved: false, error: "이 계정의 룩을 찾지 못했습니다." }, 404);
    return json({ ok: true, look });
  } catch (error) {
    logDb(error);
    return json({ ok: false, saved: false, error: "룩을 읽지 못했습니다." }, 500);
  }
}

export async function POST(request: Request) {
  const blocked = sameOrigin(request);
  if (blocked) return blocked;
  const length = Number(request.headers.get("content-length") || "0");
  if (length > 5_500_000) return json({ ok: false, saved: false, error: "파일이 너무 큽니다." }, 413);
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer) return json({ ok: false, saved: false, error: SIGN_IN }, 401);
    const form = await request.formData();
    const image = await readUpload(form.get("image"));
    if ("error" in image) return json({ ok: false, saved: false, error: image.error }, 400);
    const title = cleanText(form.get("title"), 80);
    if (!title) return json({ ok: false, saved: false, error: "CHARACTER NAME을 입력해 주세요." }, 400);
    const saved = await saveLook({
      userId: viewer.id,
      id: String(form.get("id") ?? ""),
      title,
      description: cleanText(form.get("description"), 500),
      baseId: String(form.get("baseId") ?? "woman"),
      layers: form.get("layers"),
      items: form.get("itemList"),
      image: image.bytes,
      imageType: image.type,
    });
    if (!saved.ok) return json({ ok: false, saved: false, error: saved.error }, saved.status);
    return json({ ok: true, saved: true });
  } catch (error) {
    logDb(error);
    return json({ ok: false, saved: false, error: "룩을 저장하지 못했습니다. 다시 SAVE LOOK을 눌러 주세요." }, 500);
  }
}

export async function DELETE(request: Request) {
  const blocked = sameOrigin(request);
  if (blocked) return blocked;
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer) return json({ ok: false, saved: false, error: SIGN_IN }, 401);
    const id = new URL(request.url).searchParams.get("id") ?? "";
    const removed = await deleteLook(viewer.id, id);
    if (!removed) return json({ ok: false, saved: false, error: "이 계정의 룩을 지우지 못했습니다." }, 404);
    return json({ ok: true, saved: true });
  } catch (error) {
    logDb(error);
    return json({ ok: false, saved: false, error: "룩을 지우지 못했습니다." }, 500);
  }
}

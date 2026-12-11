import { viewerFromRequest } from "../../../../src/lib/auth";
import { cleanText, json, logDb, sameOrigin } from "../../../../src/lib/http";
import { itemList, readUpload } from "../../../../src/lib/media";
import { deleteEntry, listPublicEntries, saveEntry } from "../../../../src/lib/voting";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SIGN_IN = "룩을 저장하려면 로그인해야 합니다. 메뉴의 로그인 칸을 사용해 주세요.";

export async function GET(request: Request) {
  try {
    const viewer = await viewerFromRequest(request);
    const entries = await listPublicEntries(viewer?.id ?? null);
    return json({ ok: true, entries });
  } catch (error) {
    logDb(error);
    return json({ ok: false, error: "룩 목록을 읽지 못했습니다.", entries: [] }, 500);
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
    const entryType = form.get("entryType") === "real" ? "real" : form.get("entryType") === "digital" ? "digital" : "";
    if (!entryType) return json({ ok: false, saved: false, error: "룩 종류를 확인하지 못했습니다." }, 400);
    const image = await readUpload(form.get("image"));
    if ("error" in image) return json({ ok: false, saved: false, error: image.error }, 400);
    const saved = await saveEntry({
      viewer,
      entryType,
      title: cleanText(form.get("title"), 120),
      description: cleanText(form.get("description"), 500),
      photoConsent: form.get("photoConsent") === "true",
      usesRealDosu: form.get("usesRealDosu") === "true",
      items: itemList(form.get("itemList")),
      archiveLookId: typeof form.get("archiveLookId") === "string" ? String(form.get("archiveLookId")) : null,
      image: image.bytes,
      imageType: image.type,
    });
    if (!saved.ok) return json({ ok: false, saved: false, error: saved.error }, saved.status);
    return json({ ok: true, saved: true });
  } catch (error) {
    logDb(error);
    return json({ ok: false, saved: false, error: "룩을 저장하지 못했습니다." }, 500);
  }
}

export async function DELETE(request: Request) {
  const blocked = sameOrigin(request);
  if (blocked) return blocked;
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer) return json({ ok: false, saved: false, error: SIGN_IN }, 401);
    const id = new URL(request.url).searchParams.get("id") ?? "";
    const removed = await deleteEntry(viewer, id);
    if (!removed) return json({ ok: false, saved: false, error: "이 계정의 룩을 지우지 못했습니다." }, 404);
    return json({ ok: true, saved: true });
  } catch (error) {
    logDb(error);
    return json({ ok: false, saved: false, error: "룩을 지우지 못했습니다." }, 500);
  }
}

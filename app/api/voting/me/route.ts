import { viewerFromRequest } from "../../../../src/lib/auth";
import { IMAGE_LIMIT } from "../../../../src/lib/media";
import { getSettings } from "../../../../src/lib/voting";
import { json, logDb } from "../../../../src/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const viewer = await viewerFromRequest(request);
    const settings = await getSettings();
    return json({
      ok: true,
      signedIn: Boolean(viewer),
      name: viewer?.name ?? "",
      email: viewer?.email ?? "",
      simulated: false,
      isAdmin: viewer?.isAdmin === true,
      reason: viewer ? null : "signed_out",
      settings,
      persistence: { database: "postgres", limits: { maxImageBytes: IMAGE_LIMIT } },
    });
  } catch (error) {
    logDb(error);
    return json({ ok: false, signedIn: false, error: "투표 정보를 읽지 못했습니다." }, 500);
  }
}

import { viewerFromRequest } from "../../../../src/lib/auth";
import { json, logDb } from "../../../../src/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer) return json({ ok: true, signedIn: false, user: null });
    return json({
      ok: true,
      signedIn: true,
      user: { name: viewer.name, email: viewer.email, isAdmin: viewer.isAdmin },
    });
  } catch (error) {
    logDb(error);
    return json({ ok: false, signedIn: false, user: null, error: "계정을 확인하지 못했습니다." }, 500);
  }
}

import { logoutAccount } from "../../../../src/lib/auth";
import { json, logDb, sameOrigin } from "../../../../src/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = sameOrigin(request);
  if (blocked) return blocked;
  try {
    const cookies = await logoutAccount(request);
    return json({ ok: true }, 200, cookies);
  } catch (error) {
    logDb(error);
    return json({ ok: false, error: "로그아웃하지 못했습니다." }, 500);
  }
}

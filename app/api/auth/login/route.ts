import { loginAccount } from "../../../../src/lib/auth";
import { asRecord, clientKey, json, logDb, rateLimit, readJson, sameOrigin } from "../../../../src/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = sameOrigin(request);
  if (blocked) return blocked;
  const body = asRecord(await readJson(request));
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
  if (!rateLimit(`login:${clientKey(request)}:${email}`)) {
    return json({ ok: false, error: "시도가 너무 많습니다. 잠시 후 다시 로그인해 주세요." }, 429);
  }
  if (!body) return json({ ok: false, error: "로그인 내용을 읽지 못했습니다." }, 400);
  try {
    const result = await loginAccount(body, request);
    return json(result.body, result.status, result.cookies);
  } catch (error) {
    logDb(error);
    return json({ ok: false, error: "로그인하지 못했습니다." }, 500);
  }
}

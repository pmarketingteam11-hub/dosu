import { registerAccount } from "../../../../src/lib/auth";
import { asRecord, clientKey, json, logDb, rateLimit, readJson, sameOrigin } from "../../../../src/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = sameOrigin(request);
  if (blocked) return blocked;
  if (!rateLimit(`register:${clientKey(request)}`)) {
    return json({ ok: false, error: "시도가 너무 많습니다. 잠시 후 다시 가입해 주세요." }, 429);
  }
  const body = asRecord(await readJson(request));
  if (!body) return json({ ok: false, error: "가입 내용을 읽지 못했습니다." }, 400);
  try {
    const result = await registerAccount(body, request);
    return json(result.body, result.status, result.cookies);
  } catch (error) {
    logDb(error);
    return json({ ok: false, error: "가입을 저장하지 못했습니다." }, 500);
  }
}

import { viewerFromRequest } from "../../../../src/lib/auth";
import { asRecord, cleanText, json, logDb, readJson, sameOrigin } from "../../../../src/lib/http";
import { iso } from "../../../../src/lib/media";
import { saveSettings } from "../../../../src/lib/voting";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function optionalDate(value: unknown): string | null | undefined {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return undefined;
  return iso(value) ?? undefined;
}

function optionalInt(value: unknown): number | null | undefined {
  if (value == null || value === "") return null;
  if (typeof value !== "number" || !Number.isInteger(value)) return undefined;
  return value;
}

export async function PUT(request: Request) {
  const blocked = sameOrigin(request);
  if (blocked) return blocked;
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer?.isAdmin) return json({ ok: false, saved: false, error: "관리자만 규칙을 저장할 수 있습니다." }, 403);
    const body = asRecord(await readJson(request));
    if (!body) return json({ ok: false, saved: false, error: "규칙을 읽지 못했습니다." }, 400);
    const entryStart = optionalDate(body.entryStart);
    const entryEnd = optionalDate(body.entryEnd);
    const voteStart = optionalDate(body.voteStart);
    const voteEnd = optionalDate(body.voteEnd);
    const quarterYear = optionalInt(body.quarterYear);
    const quarterNumber = optionalInt(body.quarterNumber);
    if (
      entryStart === undefined ||
      entryEnd === undefined ||
      voteStart === undefined ||
      voteEnd === undefined ||
      quarterYear === undefined ||
      quarterNumber === undefined
    ) {
      return json({ ok: false, saved: false, error: "기간 또는 분기 형식을 확인하지 못했습니다." }, 400);
    }
    const saved = await saveSettings({
      rulesText: cleanText(body.rulesText, 2000),
      entryStart,
      entryEnd,
      voteStart,
      voteEnd,
      quarterYear,
      quarterNumber,
    });
    if (!saved.ok) return json({ ok: false, saved: false, error: saved.error }, 400);
    return json({ ok: true, saved: true, settings: saved.settings });
  } catch (error) {
    logDb(error);
    return json({ ok: false, saved: false, error: "규칙을 저장하지 못했습니다." }, 500);
  }
}

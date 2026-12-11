import { viewerFromRequest } from "../../../../../src/lib/auth";
import { logDb } from "../../../../../src/lib/http";
import { imageResponse } from "../../../../../src/lib/media";
import { entryImage } from "../../../../../src/lib/voting";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await viewerFromRequest(request);
    const { id } = await context.params;
    const image = await entryImage(id, viewer?.id ?? null);
    if (!image) return new Response("Not found", { status: 404 });
    const response = imageResponse(image.bytes, image.type);
    return response ?? new Response("Not found", { status: 404 });
  } catch (error) {
    logDb(error);
    return new Response("Not found", { status: 500 });
  }
}

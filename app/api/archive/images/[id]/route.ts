import { viewerFromRequest } from "../../../../../src/lib/auth";
import { lookImage } from "../../../../../src/lib/archive";
import { logDb } from "../../../../../src/lib/http";
import { imageResponse } from "../../../../../src/lib/media";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer) return new Response("Not found", { status: 404 });
    const { id } = await context.params;
    const image = await lookImage(viewer.id, id);
    if (!image) return new Response("Not found", { status: 404 });
    const response = imageResponse(image.bytes, image.type);
    return response ?? new Response("Not found", { status: 404 });
  } catch (error) {
    logDb(error);
    return new Response("Not found", { status: 500 });
  }
}

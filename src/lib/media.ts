const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export const IMAGE_LIMIT = MAX_IMAGE_BYTES;

export function sniffImage(bytes: Uint8Array): string | null {
  if (bytes.length < 12 || bytes.length > MAX_IMAGE_BYTES) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export async function readUpload(file: unknown): Promise<{ bytes: Buffer; type: string } | { error: string }> {
  if (!(file instanceof File)) return { error: "이미지를 첨부해 주세요." };
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) return { error: "이미지는 4MB 이하의 JPEG, PNG, WebP만 저장됩니다." };
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) return { error: "이미지는 JPEG, PNG, WebP만 저장됩니다." };
  return { bytes, type };
}

export function imageResponse(bytes: unknown, type: string): Response | null {
  const body = asBytes(bytes);
  if (!body) return null;
  if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") return null;
  return new Response(Buffer.from(body), {
    headers: {
      "content-type": type,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

export function asBytes(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value;
  if (typeof value === "string") {
    if (value.startsWith("\\x")) return Buffer.from(value.slice(2), "hex");
    return null;
  }
  return null;
}

export type ItemRef = {
  id?: string;
  label: string;
  category?: string;
  era?: string;
  reference?: string;
  color?: string;
};

export function itemList(value: unknown): ItemRef[] {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const items: ItemRef[] = [];
  for (const entry of parsed.slice(0, 40)) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const label = typeof row.label === "string" ? row.label.replace(/[\u0000-\u001F]/g, "").trim().slice(0, 80) : "";
    if (!label) continue;
    const item: ItemRef = { label };
    if (typeof row.id === "string") item.id = row.id.slice(0, 80);
    if (typeof row.category === "string") item.category = row.category.slice(0, 40);
    if (typeof row.era === "string") item.era = row.era.slice(0, 20);
    if (typeof row.reference === "string") item.reference = row.reference.slice(0, 200);
    if (typeof row.color === "string") item.color = row.color.slice(0, 20);
    items.push(item);
  }
  return items;
}

export function finite(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(-10000, Math.min(10000, number));
}

export function layersOf(value: unknown): Record<string, unknown>[] | null {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(parsed) || parsed.length > 40) return null;
  const layers: Record<string, unknown>[] = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== "object") return null;
    const row = entry as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.slice(0, 80) : "";
    const itemId = typeof row.itemId === "string" ? row.itemId.slice(0, 80) : "";
    if (!id || !itemId) return null;
    const layer: Record<string, unknown> = {
      id,
      itemId,
      x: finite(row.x),
      y: finite(row.y),
      scale: finite(row.scale),
      rotation: finite(row.rotation),
      z: finite(row.z),
    };
    if (typeof row.tint === "string" && /^#[0-9a-fA-F]{3,8}$/.test(row.tint)) layer.tint = row.tint;
    layers.push(layer);
  }
  return layers;
}

export function seoulQuarter(now = new Date()): { year: number; quarter: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return { year, quarter: Math.floor((month - 1) / 3) + 1 };
}

export function iso(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function windowState(start: unknown, end: unknown, now = Date.now()): "before" | "after" | "open" {
  const startIso = iso(start);
  const endIso = iso(end);
  if (startIso && now < Date.parse(startIso)) return "before";
  if (endIso && now > Date.parse(endIso)) return "after";
  return "open";
}

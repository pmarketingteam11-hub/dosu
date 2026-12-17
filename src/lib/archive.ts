import { sql } from "./db";
import { isUuid } from "./http";
import { type ItemRef, itemList, layersOf } from "./media";

const MAX_LOOKS = 80;

export type ArchiveItem = {
  id: string;
  kind: "time_mixer" | "digital" | "real";
  title: string;
  description: string;
  imageUrl: string;
  createdAt: string | null;
  submittedAt: string | null;
  itemList: ItemRef[];
  rank: number | null;
};

type LookRow = {
  id: string;
  title: string;
  description: string;
  base_id: string;
  layers: unknown;
  item_list: unknown;
  created_at: unknown;
  user_id?: string;
};

function stamp(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function listMine(userId: string): Promise<ArchiveItem[]> {
  const looks = await sql<LookRow>(
    `select id, title, description, item_list, created_at
     from looks where user_id = $1 order by created_at desc limit 80`,
    [userId],
  );
  const entries = await sql<{
    id: string;
    entry_type: string;
    title: string;
    description: string;
    item_list: unknown;
    rank: number | null;
    created_at: unknown;
  }>(
    `select id, entry_type, title, description, item_list, rank, created_at
     from entries where user_id = $1 order by created_at desc limit 40`,
    [userId],
  );
  const items: ArchiveItem[] = [
    ...looks.map((row) => ({
      id: row.id,
      kind: "time_mixer" as const,
      title: row.title,
      description: row.description,
      imageUrl: `/api/archive/images/${row.id}`,
      createdAt: stamp(row.created_at),
      submittedAt: null,
      itemList: itemList(row.item_list),
      rank: null,
    })),
    ...entries.map((row) => ({
      id: row.id,
      kind: row.entry_type === "real" ? ("real" as const) : ("digital" as const),
      title: row.title,
      description: row.description,
      imageUrl: `/api/voting/images/${row.id}`,
      createdAt: stamp(row.created_at),
      submittedAt: stamp(row.created_at),
      itemList: itemList(row.item_list),
      rank: row.rank,
    })),
  ];
  items.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  return items;
}

export async function saveLook(input: {
  userId: string;
  id: string;
  title: string;
  description: string;
  baseId: string;
  layers: unknown;
  items: unknown;
  image: Buffer;
  imageType: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!isUuid(input.id)) return { ok: false, status: 400, error: "룩 식별자를 확인하지 못했습니다." };
  const layers = layersOf(input.layers);
  if (!layers || layers.length === 0) return { ok: false, status: 400, error: "마네킹 위의 아이템을 읽지 못했습니다." };
  const baseId = input.baseId === "man" ? "man" : "woman";
  const existing = await sql<{ user_id: string }>("select user_id from looks where id = $1", [input.id]);
  if (existing[0] && existing[0].user_id !== input.userId) {
    return { ok: false, status: 403, error: "이 룩은 다른 계정의 것입니다." };
  }
  if (!existing[0]) {
    const counts = await sql<{ n: number }>("select count(*)::int as n from looks where user_id = $1", [input.userId]);
    if ((counts[0]?.n ?? 0) >= MAX_LOOKS) {
      return { ok: false, status: 400, error: "저장할 수 있는 룩은 계정당 80개입니다. 아카이브에서 지운 뒤 다시 저장해 주세요." };
    }
  }
  const items = itemList(input.items);
  const saved = await sql<{ id: string }>(
    `insert into looks (id, user_id, title, description, base_id, layers, item_list, image, image_type)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9)
     on conflict (id) do update set
       title = excluded.title,
       description = excluded.description,
       base_id = excluded.base_id,
       layers = excluded.layers,
       item_list = excluded.item_list,
       image = excluded.image,
       image_type = excluded.image_type,
       updated_at = now()
     where looks.user_id = excluded.user_id
     returning id`,
    [
      input.id,
      input.userId,
      input.title,
      input.description,
      baseId,
      JSON.stringify(layers),
      JSON.stringify(items),
      input.image,
      input.imageType,
    ],
  );
  if (!saved[0]) return { ok: false, status: 403, error: "이 룩은 다른 계정의 것입니다." };
  return { ok: true };
}

export async function readLook(userId: string, id: string): Promise<Record<string, unknown> | null> {
  if (!isUuid(id)) return null;
  const rows = await sql<LookRow>(
    `select id, title, description, base_id, layers, item_list, created_at
     from looks where id = $1 and user_id = $2`,
    [id, userId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    baseId: row.base_id,
    layers: layersOf(row.layers) ?? [],
    itemList: itemList(row.item_list),
    createdAt: stamp(row.created_at),
  };
}

export async function deleteLook(userId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await sql<{ id: string }>("delete from looks where id = $1 and user_id = $2 returning id", [id, userId]);
  return Boolean(rows[0]);
}

export async function lookImage(userId: string, id: string): Promise<{ bytes: unknown; type: string } | null> {
  if (!isUuid(id)) return null;
  const rows = await sql<{ image: unknown; image_type: string }>(
    "select image, image_type from looks where id = $1 and user_id = $2",
    [id, userId],
  );
  const row = rows[0];
  if (!row) return null;
  return { bytes: row.image, type: row.image_type };
}

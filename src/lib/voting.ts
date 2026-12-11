import { sql } from "./db";
import { isUuid } from "./http";
import { type ItemRef, iso, itemList, seoulQuarter, windowState } from "./media";
import type { Viewer } from "./auth";

const MAX_ENTRIES = 40;

export type Settings = {
  rulesText: string;
  entryStart: string | null;
  entryEnd: string | null;
  voteStart: string | null;
  voteEnd: string | null;
  quarterYear: number | null;
  quarterNumber: number | null;
};

type SettingsRow = {
  rules_text: string;
  entry_start: unknown;
  entry_end: unknown;
  vote_start: unknown;
  vote_end: unknown;
  quarter_year: number | null;
  quarter_number: number | null;
};

function mapSettings(row: SettingsRow): Settings {
  return {
    rulesText: row.rules_text,
    entryStart: iso(row.entry_start),
    entryEnd: iso(row.entry_end),
    voteStart: iso(row.vote_start),
    voteEnd: iso(row.vote_end),
    quarterYear: row.quarter_year,
    quarterNumber: row.quarter_number,
  };
}

export async function getSettings(): Promise<Settings> {
  await sql(
    `insert into voting_settings (id, rules_text)
     values (1, '한 사람당 항목마다 한 표. 사용자 투표 100%. 심사위원 점수는 없습니다.')
     on conflict (id) do nothing`,
  );
  const rows = await sql<SettingsRow>(
    `select rules_text, entry_start, entry_end, vote_start, vote_end, quarter_year, quarter_number
     from voting_settings where id = 1`,
  );
  return mapSettings(rows[0]);
}

export function quarterOf(settings: Settings): { year: number; quarter: number } {
  if (
    settings.quarterYear &&
    settings.quarterNumber &&
    settings.quarterNumber >= 1 &&
    settings.quarterNumber <= 4
  ) {
    return { year: settings.quarterYear, quarter: settings.quarterNumber };
  }
  return seoulQuarter();
}

type EntryRow = {
  id: string;
  entry_type: string;
  title: string;
  description: string;
  item_list: unknown;
  rank: number | null;
  award_marked: boolean;
  quarter_year: number | null;
  quarter_number: number | null;
  owner_name: string;
  vote_count: number;
  viewer_has_voted: boolean;
};

function publicEntry(row: EntryRow) {
  return {
    id: row.id,
    imageUrl: `/api/voting/images/${row.id}`,
    title: row.title,
    description: row.description,
    entryType: row.entry_type,
    rank: row.rank,
    awardMarked: row.award_marked === true,
    voteCount: Number(row.vote_count) || 0,
    ownerName: row.owner_name,
    itemList: itemList(row.item_list),
    viewerHasVoted: row.viewer_has_voted === true,
  };
}

const entrySelect = `select e.id, e.entry_type, e.title, e.description, e.item_list, e.rank, e.award_marked,
  e.quarter_year, e.quarter_number, u.name as owner_name,
  (select count(*)::int from votes v where v.entry_id = e.id) as vote_count,
  exists(select 1 from votes v where v.entry_id = e.id and v.user_id = $1::uuid) as viewer_has_voted
  from entries e
  join users u on u.id = e.user_id`;

export async function listPublicEntries(viewerId: string | null) {
  const rows = await sql<EntryRow>(
    `${entrySelect}
     where e.hidden = false and e.photo_consent = true
     order by e.created_at desc
     limit 200`,
    [viewerId],
  );
  return rows.map(publicEntry);
}

export async function saveEntry(input: {
  viewer: Viewer;
  entryType: "digital" | "real";
  title: string;
  description: string;
  photoConsent: boolean;
  usesRealDosu: boolean;
  items: ItemRef[];
  archiveLookId: string | null;
  image: Buffer;
  imageType: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!input.title) return { ok: false, status: 400, error: "제목을 입력해 주세요." };
  const settings = await getSettings();
  const entryWindow = windowState(settings.entryStart, settings.entryEnd);
  if (entryWindow === "before") return { ok: false, status: 400, error: "참가 기간이 아직 시작되지 않았습니다." };
  if (entryWindow === "after") return { ok: false, status: 400, error: "참가 기간이 종료되었습니다." };
  const counts = await sql<{ n: number }>("select count(*)::int as n from entries where user_id = $1", [
    input.viewer.id,
  ]);
  if ((counts[0]?.n ?? 0) >= MAX_ENTRIES) {
    return { ok: false, status: 400, error: "제출할 수 있는 룩은 계정당 40개입니다." };
  }
  const quarter = quarterOf(settings);
  await sql(
    `insert into entries (
       id, user_id, entry_type, title, description, photo_consent, uses_real_dosu,
       item_list, image, image_type, archive_look_id, quarter_year, quarter_number
     ) values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13)`,
    [
      crypto.randomUUID(),
      input.viewer.id,
      input.entryType,
      input.title,
      input.description,
      input.photoConsent,
      input.usesRealDosu,
      JSON.stringify(input.items),
      input.image,
      input.imageType,
      input.archiveLookId && isUuid(input.archiveLookId) ? input.archiveLookId : null,
      quarter.year,
      quarter.quarter,
    ],
  );
  return { ok: true };
}

export async function deleteEntry(viewer: Viewer, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await sql<{ id: string }>(
    "delete from entries where id = $1 and (user_id = $2 or $3::boolean) returning id",
    [id, viewer.id, viewer.isAdmin],
  );
  return Boolean(rows[0]);
}

export async function castVote(viewer: Viewer, entryId: string): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!isUuid(entryId)) return { ok: false, status: 400, error: "투표할 룩을 찾지 못했습니다." };
  const settings = await getSettings();
  const voteWindow = windowState(settings.voteStart, settings.voteEnd);
  if (voteWindow === "before") return { ok: false, status: 400, error: "투표 기간이 아직 시작되지 않았습니다." };
  if (voteWindow === "after") return { ok: false, status: 400, error: "투표 기간이 종료되었습니다." };
  const rows = await sql<{ entry_id: string }>(
    `insert into votes (entry_id, user_id)
     select e.id, $2 from entries e
     where e.id = $1 and e.hidden = false and e.photo_consent = true
     on conflict do nothing
     returning entry_id`,
    [entryId, viewer.id],
  );
  if (!rows[0]) {
    const exists = await sql<{ id: string }>(
      "select id from entries where id = $1 and hidden = false and photo_consent = true",
      [entryId],
    );
    if (!exists[0]) return { ok: false, status: 404, error: "공개된 룩을 찾지 못했습니다." };
    return { ok: false, status: 409, error: "이 룩에는 이미 투표했습니다." };
  }
  return { ok: true };
}

export async function saveSettings(
  input: Settings,
): Promise<{ ok: true; settings: Settings } | { ok: false; error: string }> {
  const quarterNumber = input.quarterNumber;
  if (quarterNumber != null && (quarterNumber < 1 || quarterNumber > 4)) {
    return { ok: false, error: "분기는 1부터 4까지입니다." };
  }
  if (input.quarterYear != null && (input.quarterYear < 2000 || input.quarterYear > 2100)) {
    return { ok: false, error: "연도를 확인해 주세요." };
  }
  const rows = await sql<SettingsRow>(
    `update voting_settings set
       rules_text = $1,
       entry_start = $2,
       entry_end = $3,
       vote_start = $4,
       vote_end = $5,
       quarter_year = $6,
       quarter_number = $7
     where id = 1
     returning rules_text, entry_start, entry_end, vote_start, vote_end, quarter_year, quarter_number`,
    [
      input.rulesText,
      input.entryStart,
      input.entryEnd,
      input.voteStart,
      input.voteEnd,
      input.quarterYear,
      input.quarterNumber,
    ],
  );
  return { ok: true, settings: mapSettings(rows[0]) };
}

export async function hideEntry(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await sql<{ id: string }>("update entries set hidden = true where id = $1 returning id", [id]);
  return Boolean(rows[0]);
}

export async function finalizeQuarter(): Promise<{ ok: true } | { ok: false; error: string }> {
  const settings = await getSettings();
  const quarter = quarterOf(settings);
  const rows = await sql<{ id: string }>(
    `select e.id
     from entries e
     where e.hidden = false and e.photo_consent = true
       and e.quarter_year = $1 and e.quarter_number = $2
     order by (select count(*) from votes v where v.entry_id = e.id) desc, e.created_at asc
     limit 3`,
    [quarter.year, quarter.quarter],
  );
  if (rows.length === 0) return { ok: false, error: "이 분기에 순위를 매길 공개 룩이 없습니다." };
  await sql(
    "update entries set rank = null, award_marked = false where quarter_year = $1 and quarter_number = $2",
    [quarter.year, quarter.quarter],
  );
  for (let index = 0; index < rows.length; index += 1) {
    await sql("update entries set rank = $1, award_marked = true where id = $2", [index + 1, rows[index].id]);
  }
  return { ok: true };
}

export async function listBest(year: number | null, quarter: number | null) {
  const params: unknown[] = [null];
  const filters = ["e.hidden = false", "e.photo_consent = true", "e.rank is not null"];
  if (year) {
    params.push(year);
    filters.push(`e.quarter_year = $${params.length}`);
  }
  if (quarter) {
    params.push(quarter);
    filters.push(`e.quarter_number = $${params.length}`);
  }
  const rows = await sql<EntryRow>(
    `${entrySelect}
     where ${filters.join(" and ")}
     order by e.quarter_year desc, e.quarter_number desc, e.rank asc
     limit 100`,
    params,
  );
  const quarters = await sql<{ year: number; quarter: number }>(
    `select distinct quarter_year as year, quarter_number as quarter
     from entries
     where rank is not null and photo_consent = true and hidden = false and quarter_year is not null
     order by year desc, quarter desc`,
  );
  return {
    entries: rows.map((row) => ({
      id: row.id,
      imageUrl: `/api/voting/images/${row.id}`,
      title: row.title,
      description: row.description,
      quarterYear: row.quarter_year,
      quarterNumber: row.quarter_number,
      rank: row.rank,
      entryType: row.entry_type,
      ownerName: row.owner_name,
      voteCount: Number(row.vote_count) || 0,
      itemList: itemList(row.item_list),
    })),
    quarters,
  };
}

export async function entryImage(
  id: string,
  viewerId: string | null,
): Promise<{ bytes: unknown; type: string } | null> {
  if (!isUuid(id)) return null;
  const rows = await sql<{ image: unknown; image_type: string }>(
    `select image, image_type from entries
     where id = $1::uuid and (user_id = $2::uuid or (hidden = false and photo_consent = true))`,
    [id, viewerId],
  );
  const row = rows[0];
  if (!row) return null;
  return { bytes: row.image, type: row.image_type };
}

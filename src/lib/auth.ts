import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getIdentity } from "../../cursor/identity";
import { sql } from "./db";
import { cleanEmail, cleanPassword, cleanText, isUuid } from "./http";

/** Cursor user id of the person who owns this app. Signup never grants admin. */
const APP_OWNER_USER_ID = 565498287;

const scryptAsync = promisify(scrypt);
const SESSION_SECONDS = 60 * 60 * 24 * 30;

export type Viewer = {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
};

type UserRow = {
  id: string;
  email: string;
  name: string;
  password_hash: string;
};

let dummyHash: Promise<string> | null = null;

function dummy(): Promise<string> {
  dummyHash ??= hashPassword("dosu-dummy-password");
  return dummyHash;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = (await scryptAsync(password, salt, 32)) as Buffer;
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltB64, hashB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
  const salt = Buffer.from(saltB64, "base64");
  const expected = Buffer.from(hashB64, "base64");
  if (salt.length === 0 || expected.length === 0) return false;
  const hash = (await scryptAsync(password, salt, expected.length)) as Buffer;
  if (hash.length !== expected.length) return false;
  return timingSafeEqual(hash, expected);
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function https(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0].trim() === "https";
  return new URL(request.url).protocol === "https:";
}

function cookie(name: string, value: string, request: Request, maxAge: number, httpOnly: boolean): string {
  const secure = https(request) ? "; Secure" : "";
  const only = httpOnly ? "; HttpOnly" : "";
  return `${name}=${value}; Path=/; SameSite=Lax; Max-Age=${maxAge}${only}${secure}`;
}

export function sessionCookies(userId: string, token: string, request: Request): string[] {
  return [
    cookie("dosu_session", token, request, SESSION_SECONDS, true),
    cookie("dosu_uid", userId, request, SESSION_SECONDS, false),
  ];
}

export function clearCookies(request: Request): string[] {
  return [cookie("dosu_session", "", request, 0, true), cookie("dosu_uid", "", request, 0, false)];
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    if (trimmed.slice(0, eq) !== name) continue;
    try {
      return decodeURIComponent(trimmed.slice(eq + 1));
    } catch {
      return null;
    }
  }
  return null;
}

export async function viewerFromRequest(request: Request): Promise<Viewer | null> {
  const token = readCookie(request, "dosu_session");
  if (!token || token.length < 20 || token.length > 200) return null;
  const rows = await sql<UserRow>(
    `select u.id, u.email, u.name, u.password_hash
     from sessions s
     join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [tokenHash(token)],
  );
  const row = rows[0];
  if (!row || !isUuid(row.id)) return null;
  return { id: row.id, email: row.email, name: row.name, isAdmin: await appOwnerIsViewing(request) };
}

async function appOwnerIsViewing(request: Request): Promise<boolean> {
  const identity = await getIdentity(request);
  if (!identity.verified || identity.kind !== "person") return false;
  return identity.userId === APP_OWNER_USER_ID;
}

async function openSession(userId: string, request: Request): Promise<string[]> {
  const token = randomBytes(32).toString("base64url");
  await sql(
    "insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '30 days')",
    [tokenHash(token), userId],
  );
  return sessionCookies(userId, token, request);
}

export async function registerAccount(
  input: Record<string, unknown>,
  request: Request,
): Promise<{ status: number; body: Record<string, unknown>; cookies?: string[] }> {
  const email = cleanEmail(input.email);
  const password = cleanPassword(input.password);
  const name = cleanText(input.name, 40);
  if (!email || !password || !name) {
    return {
      status: 400,
      body: { ok: false, error: "이메일, 비밀번호(8자 이상), 이름을 확인해 주세요." },
    };
  }
  const passwordHash = await hashPassword(password);
  const id = crypto.randomUUID();
  try {
    const rows = await sql<{ id: string }>(
      `insert into users (id, email, name, password_hash, is_admin)
       values ($1, $2, $3, $4, false)
       returning id`,
      [id, email, name, passwordHash],
    );
    const userId = rows[0]?.id;
    if (!userId) return { status: 500, body: { ok: false, error: "가입을 저장하지 못했습니다." } };
    const cookies = await openSession(userId, request);
    return {
      status: 200,
      cookies,
      body: { ok: true, user: { name, email } },
    };
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String((error as { code: unknown }).code) : "";
    const message = error instanceof Error ? error.message : "";
    if (code === "23505" || /unique/i.test(message)) {
      return { status: 409, body: { ok: false, error: "이미 가입된 이메일입니다. 로그인해 주세요." } };
    }
    throw error;
  }
}

export async function loginAccount(
  input: Record<string, unknown>,
  request: Request,
): Promise<{ status: number; body: Record<string, unknown>; cookies?: string[] }> {
  const email = cleanEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  if (!email || password.length < 8 || password.length > 72) {
    return { status: 401, body: { ok: false, error: "이메일 또는 비밀번호가 올바르지 않습니다." } };
  }
  const rows = await sql<UserRow>("select id, email, name, password_hash from users where email = $1", [email]);
  const row = rows[0];
  const match = await verifyPassword(password, row?.password_hash ?? (await dummy()));
  if (!row || !match) {
    return { status: 401, body: { ok: false, error: "이메일 또는 비밀번호가 올바르지 않습니다." } };
  }
  const cookies = await openSession(row.id, request);
  return { status: 200, cookies, body: { ok: true, user: { name: row.name, email: row.email } } };
}

export async function logoutAccount(request: Request): Promise<string[]> {
  const token = readCookie(request, "dosu_session");
  if (token) await sql("delete from sessions where token_hash = $1", [tokenHash(token)]);
  return clearCookies(request);
}

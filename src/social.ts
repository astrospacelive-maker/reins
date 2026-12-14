// Reins Socials: a professional network for founders, developers, marketers and investors.
// Feed with votes and threaded replies (Reddit-like), spaces with live chat, direct messages and
// private team rooms (Discord-like), a shared calendar, startups and pitch decks.
//
// One handler serves two places: inside Reins (your own profile, data on this computer) and as a
// hub (`reins hub`) that several people's Reins connect to. Access rules live here, on the server:
//  - code in rooms: founders and developers who are members; marketers can join rooms but never see code;
//  - pitch decks: their founder and investors they are shared with;
//  - rooms, DMs and invites: members only.
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { join } from "node:path";
import { HOME } from "./db.js";

export const ROLES = ["founder", "developer", "marketer", "investor"] as const;
export const DEV_TYPES = ["frontend", "backend", "full-stack", "mobile", "ai-ml", "devops", "data", "game", "security", "embedded"] as const;
export const STAGES = ["idea", "pre-seed", "seed", "series-a", "series-b+", "profitable"] as const;
export const SPACES = [
  { id: "general", name: "General", about: "Say hello, ask anything" },
  { id: "showcase", name: "Show your startup", about: "Launches, demos and updates from founders" },
  { id: "dev-help", name: "Dev help", about: "Developers helping each other with code" },
  { id: "marketing", name: "Marketing", about: "Growth, launches, content" },
  { id: "investors", name: "Investors", about: "Founders and investors meet here" },
  { id: "news", name: "News", about: "Announcements and industry news" },
] as const;
type Role = (typeof ROLES)[number];
export const canCode = (role: string) => role === "founder" || role === "developer";

export interface SocialUser { id: string; handle: string; name: string; role: Role; dev_type: string; headline: string; bio: string; location: string; links: string[]; skills: string[]; color: string; admin: number; created: number }
export interface Reply { status: number; body: unknown; type?: string; raw?: Buffer }

class HttpError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}
const fail = (status: number, msg: string): never => {
  throw new HttpError(status, msg);
};

let db: DatabaseSync | undefined;
let dbFile = "";
export function socialDb(file = process.env.REINS_SOCIAL_DB || join(HOME, "social.db")): DatabaseSync {
  if (db && dbFile === file) return db;
  db = new DatabaseSync(file);
  dbFile = file;
  db.exec(`
    PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000; PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, handle TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL,
      dev_type TEXT NOT NULL DEFAULT '', headline TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '',
      links TEXT NOT NULL DEFAULT '[]', skills TEXT NOT NULL DEFAULT '[]', color TEXT NOT NULL DEFAULT '', token_hash TEXT UNIQUE NOT NULL,
      admin INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS follows (follower TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, followee TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, ts INTEGER NOT NULL, PRIMARY KEY (follower, followee));
    CREATE TABLE IF NOT EXISTS startups (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, tagline TEXT NOT NULL DEFAULT '',
      stage TEXT NOT NULL DEFAULT 'idea', industry TEXT NOT NULL DEFAULT '', website TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
      raising TEXT NOT NULL DEFAULT '', team_size INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS posts (id TEXT PRIMARY KEY, author TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, space TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '',
      startup_id TEXT, kind TEXT NOT NULL DEFAULT 'post', created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS votes (post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user_id TEXT NOT NULL, value INTEGER NOT NULL, PRIMARY KEY (post_id, user_id));
    CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, author TEXT NOT NULL, parent TEXT, body TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, scope TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS messages_scope ON messages(scope, id);
    CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, name TEXT NOT NULL, topic TEXT NOT NULL DEFAULT '', owner TEXT NOT NULL, startup_id TEXT, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS room_members (room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, joined INTEGER NOT NULL, PRIMARY KEY (room_id, user_id));
    CREATE TABLE IF NOT EXISTS room_files (id TEXT PRIMARY KEY, room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, path TEXT NOT NULL, content TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL, updated INTEGER NOT NULL, UNIQUE (room_id, path));
    CREATE TABLE IF NOT EXISTS proposals (id TEXT PRIMARY KEY, file_id TEXT NOT NULL REFERENCES room_files(id) ON DELETE CASCADE, author TEXT NOT NULL, content TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '', base_version INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, proposal_id TEXT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE, author TEXT NOT NULL, line INTEGER, body TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', start INTEGER NOT NULL, end INTEGER NOT NULL,
      kind TEXT NOT NULL DEFAULT 'event', room_id TEXT, link TEXT NOT NULL DEFAULT '', public INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS invites (event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, user_id TEXT NOT NULL, rsvp TEXT NOT NULL DEFAULT 'invited', PRIMARY KEY (event_id, user_id));
    CREATE TABLE IF NOT EXISTS decks (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, startup_id TEXT, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '',
      ask TEXT NOT NULL DEFAULT '', file BLOB, mime TEXT NOT NULL DEFAULT '', size INTEGER NOT NULL DEFAULT 0, audience TEXT NOT NULL DEFAULT 'all', created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS deck_shares (deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE, investor TEXT NOT NULL, PRIMARY KEY (deck_id, investor));
    CREATE TABLE IF NOT EXISTS deck_views (deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE, user_id TEXT NOT NULL, ts INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS boosts (startup_id TEXT NOT NULL REFERENCES startups(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created INTEGER NOT NULL, PRIMARY KEY (startup_id, user_id));
    CREATE TABLE IF NOT EXISTS startup_invites (code TEXT PRIMARY KEY, startup_id TEXT UNIQUE NOT NULL REFERENCES startups(id) ON DELETE CASCADE, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, link TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
  `);
  // Columns added after the first release.
  for (const sql of [
    "ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE startups ADD COLUMN looking TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN ref_startup TEXT NOT NULL DEFAULT ''",
    // The startup's own page: everything here is written by its founder.
    ...["links", "metrics"].map((c) => `ALTER TABLE startups ADD COLUMN ${c} TEXT NOT NULL DEFAULT '[]'`),
    ...["problem", "solution", "market", "model", "traction", "location", "founded", "logo"].map((c) => `ALTER TABLE startups ADD COLUMN ${c} TEXT NOT NULL DEFAULT ''`),
    "ALTER TABLE startups ADD COLUMN updated INTEGER NOT NULL DEFAULT 0",
  ]) {
    try {
      db.exec(sql);
    } catch {
      /* already there */
    }
  }
  return db;
}

// ------------------------------------------------------------------ helpers
const now = () => Date.now();
const id = () => randomUUID();
const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
const str = (v: unknown, max: number, name: string, min = 0): string => {
  const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
  if (s.length < min) fail(400, `${name} is required`);
  if (s.length > max) fail(400, `${name} is too long (max ${max})`);
  return s;
};
/** Code is kept exactly as written: no trimming, so indentation and the last newline survive. */
const code = (v: unknown, max: number, name: string): string => {
  const s = typeof v === "string" ? v : v == null ? "" : String(v);
  if (s.length > max) fail(400, `${name} is too long (max ${max})`);
  return s;
};
const list = (v: unknown, max: number, each: number) => (Array.isArray(v) ? v : String(v ?? "").split(",")).map((x) => String(x).trim()).filter(Boolean).slice(0, max).map((x) => x.slice(0, each));
const url = (v: unknown) => {
  const s = str(v, 300, "link");
  if (s && !/^https:\/\/[^\s<>"']+$/i.test(s) && !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/i.test(s)) fail(400, "Links must start with https://");
  return s;
};
const COLORS = ["#7c83f2", "#5bb98c", "#e0a458", "#e07a7a", "#5aa9e6", "#b38cf0", "#4cc0b5", "#d98cb3"];
const all = <T>(sql: string, ...a: unknown[]) => socialDb().prepare(sql).all(...(a as never[])) as T[];
const one = <T>(sql: string, ...a: unknown[]) => socialDb().prepare(sql).get(...(a as never[])) as T | undefined;
const run = (sql: string, ...a: unknown[]) => socialDb().prepare(sql).run(...(a as never[]));
const pub = (u: Record<string, unknown> | undefined) => {
  if (!u) return null;
  const { token_hash: _t, avatar, ...rest } = u;
  return { ...rest, has_avatar: !!avatar, links: JSON.parse(String(u.links || "[]")), skills: JSON.parse(String(u.skills || "[]")) };
};
const AVATAR_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const avatarOf = (v: unknown) => {
  const a = str(v, 420_000, "photo");
  if (a && !AVATAR_RE.test(a)) fail(400, "The photo must be a PNG, JPEG or WebP image");
  return a;
};
const colorOf = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : "");
/** Sends a direct message from one person to another, with a notification. */
function dm(from: SocialUser, to: Record<string, unknown>, body: string, kind = "message") {
  run("INSERT INTO messages (scope, author, body, created) VALUES (?,?,?,?)", dmScope(from.id, String(to.id)), from.id, body.slice(0, 4000), now());
  notify(String(to.id), kind, `${from.name}: ${body.slice(0, 80)}`, `#/dm/${from.handle}`);
}
const userById = (uid: string) => one<Record<string, unknown>>("SELECT * FROM users WHERE id = ?", uid);
const userByHandle = (h: string) => one<Record<string, unknown>>("SELECT * FROM users WHERE handle = ?", h.replace(/^@/, "").toLowerCase());
const notify = (uid: string, kind: string, text: string, link = "") => uid && run("INSERT INTO notifications (user_id, kind, text, link, created) VALUES (?,?,?,?,?)", uid, kind, text.slice(0, 300), link, now());
const dmScope = (a: string, b: string) => `dm:${[a, b].sort().join(":")}`;
const isMember = (roomId: string, uid: string) => !!one("SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?", roomId, uid);
function room(roomId: string, me: SocialUser) {
  const r = one<Record<string, unknown>>("SELECT * FROM rooms WHERE id = ?", roomId);
  if (!r) fail(404, "Room not found");
  if (!isMember(roomId, me.id)) fail(403, "Only members of this room can open it");
  return r!;
}
function codeRoom(roomId: string, me: SocialUser) {
  const r = room(roomId, me);
  if (!canCode(me.role)) fail(403, "Code in rooms is for founders and developers. Marketers and investors see the chat only.");
  return r;
}

// ------------------------------------------------------------------ accounts
export function signup(input: Record<string, unknown>): { token: string; user: unknown } {
  const handle = str(input.handle, 24, "handle", 3).toLowerCase().replace(/^@/, "");
  if (!/^[a-z0-9_]{3,24}$/.test(handle)) fail(400, "handle: 3-24 letters, digits or _");
  if (userByHandle(handle)) fail(409, "That handle is taken");
  const role = str(input.role, 20, "role", 1) as Role;
  if (!ROLES.includes(role)) fail(400, "role must be founder, developer, marketer or investor");
  const devType = role === "developer" ? str(input.devType ?? input.dev_type, 20, "developer type", 1) : "";
  if (devType && !DEV_TYPES.includes(devType as never)) fail(400, "Unknown developer type");
  const token = randomBytes(32).toString("hex");
  const uid = id();
  const first = !one("SELECT 1 FROM users LIMIT 1");
  const ref = startupForInvite(input.code)?.startup_id ?? "";
  run(
    "INSERT INTO users (id, handle, name, role, dev_type, headline, bio, location, links, skills, color, avatar, token_hash, admin, created, ref_startup) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    uid, handle, str(input.name, 60, "name", 1), role, devType, str(input.headline, 120, "headline"), str(input.bio, 2000, "bio"), str(input.location, 80, "location"),
    JSON.stringify(list(input.links, 5, 300).map(url).filter(Boolean)), JSON.stringify(list(input.skills, 20, 30)),
    colorOf(input.color) || COLORS[Math.floor(Math.random() * COLORS.length)], avatarOf(input.avatar), hashToken(token), first ? 1 : 0, now(), ref,
  );
  if (ref) {
    const st = one<{ owner: string; name: string }>("SELECT owner, name FROM startups WHERE id = ?", ref);
    if (st) notify(st.owner, "referral", `${str(input.name, 60, "name")} joined Reins Socials through your invite for ${st.name}`, `#/people/${handle}`);
  }
  return { token, user: pub(userById(uid)) };
}
/** The startup a startup invite code belongs to, if any. Invite codes also let people join a hub. */
export function startupForInvite(code: unknown): { startup_id: string } | undefined {
  const c = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9]{10,16}$/.test(c)) return undefined;
  return one<{ startup_id: string }>("SELECT startup_id FROM startup_invites WHERE code = ?", c);
}
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newInvite = () => [...randomBytes(12)].map((n) => INVITE_ALPHABET[n % INVITE_ALPHABET.length]).join("");
/** Boosts and people who joined through the startup's invite: score = boosts + 3 x referrals. */
const STATS = `(SELECT COUNT(*) FROM boosts b WHERE b.startup_id = s.id) AS boosts,
  (SELECT COUNT(*) FROM users r WHERE r.ref_startup = s.id) AS referrals,
  EXISTS(SELECT 1 FROM boosts b WHERE b.startup_id = s.id AND b.user_id = ?) AS boosted`;
/** A startup as others see it: the logo is served on its own, JSON columns are parsed. Ranked by boosts only. */
const pubSt = (st: Record<string, unknown>): Record<string, unknown> & { score: number } => {
  const { logo, ...rest } = st;
  const json = (v: unknown) => {
    try {
      return JSON.parse(String(v || "[]")) as unknown[];
    } catch {
      return [];
    }
  };
  return { ...rest, has_logo: !!logo, links: json(st.links), metrics: json(st.metrics), boosted: !!st.boosted, score: Number(st.boosts ?? 0) };
};
const withScore = pubSt;
const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** On your own computer only: a new key for an account that already exists here (the old key stops working). */
export function reissueLocal(handle: string): string | null {
  const u = userByHandle(handle);
  if (!u) return null;
  const token = randomBytes(32).toString("hex");
  run("UPDATE users SET token_hash = ? WHERE id = ?", hashToken(token), u.id);
  return token;
}
export function userForToken(token: string | undefined): SocialUser | null {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return (pub(one("SELECT * FROM users WHERE token_hash = ?", hashToken(token))) as unknown as SocialUser) ?? null;
}

// ------------------------------------------------------------------ the API
const MAX_DECK = 15 * 1024 * 1024;
const DECK_TYPES = ["application/pdf", "image/png", "image/jpeg"];

/** Handles one request. `path` is relative, e.g. "/feed". `me` is null only for signup. */
export function handleSocial(method: string, path: string, body: Record<string, unknown>, q: URLSearchParams, me: SocialUser | null): Reply {
  try {
    return { status: 200, ...route(method, path, body, q, me) };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
    if (/UNIQUE constraint/.test(String((e as Error).message))) return { status: 409, body: { error: "That already exists" } };
    throw e;
  }
}

function route(m: string, p: string, b: Record<string, unknown>, q: URLSearchParams, me: SocialUser | null): Omit<Reply, "status"> {
  const ok = (body: unknown) => ({ body });
  if (p === "/meta") return ok({ roles: ROLES, devTypes: DEV_TYPES, stages: STAGES, spaces: SPACES });
  if (p === "/signup" && m === "POST") return ok(signup(b));
  if (!me) fail(401, "Sign in to Reins Socials first");
  const u = me!;
  let x: RegExpMatchArray | null;

  // ---------- me and people
  if (p === "/me" && m === "GET") {
    const counts = one<Record<string, number>>(
      "SELECT (SELECT COUNT(*) FROM follows WHERE followee = ?) followers, (SELECT COUNT(*) FROM follows WHERE follower = ?) following, (SELECT COUNT(*) FROM notifications WHERE user_id = ? AND seen = 0) unread",
      u.id, u.id, u.id,
    );
    return ok({ ...u, ...counts, canCode: canCode(u.role) });
  }
  if (p === "/me" && m === "POST") {
    const role = b.role ? (str(b.role, 20, "role") as Role) : u.role;
    if (!ROLES.includes(role)) fail(400, "Unknown role");
    const devType = role === "developer" ? str(b.devType ?? u.dev_type, 20, "developer type") : "";
    if (devType && !DEV_TYPES.includes(devType as never)) fail(400, "Unknown developer type");
    run(
      "UPDATE users SET name = ?, role = ?, dev_type = ?, headline = ?, bio = ?, location = ?, links = ?, skills = ? WHERE id = ?",
      str(b.name ?? u.name, 60, "name", 1), role, devType, str(b.headline ?? u.headline, 120, "headline"), str(b.bio ?? u.bio, 2000, "bio"), str(b.location ?? u.location, 80, "location"),
      JSON.stringify((b.links ? list(b.links, 5, 300) : u.links).map(url).filter(Boolean)), JSON.stringify(b.skills ? list(b.skills, 20, 30) : u.skills), u.id,
    );
    if ("avatar" in b) run("UPDATE users SET avatar = ? WHERE id = ?", avatarOf(b.avatar), u.id);
    if (colorOf(b.color)) run("UPDATE users SET color = ? WHERE id = ?", colorOf(b.color), u.id);
    return ok(pub(userById(u.id)));
  }
  if ((x = p.match(/^\/avatar\/@?([a-z0-9_]{3,24})$/)) && m === "GET") {
    const a = String(one<{ avatar: string }>("SELECT avatar FROM users WHERE handle = ?", x[1])?.avatar ?? "");
    const mm = a.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/) ?? fail(404, "No photo");
    return { body: null, raw: Buffer.from(mm![2], "base64"), type: mm![1] };
  }
  if (p === "/overview" && m === "GET") {
    const t = now();
    return ok({
      startups: all<Record<string, unknown>>("SELECT * FROM startups WHERE owner = ? ORDER BY created DESC", u.id).map(pubSt),
      rooms: all("SELECT r.id, r.name, r.topic FROM rooms r JOIN room_members mm ON mm.room_id = r.id AND mm.user_id = ? ORDER BY r.created DESC LIMIT 12", u.id),
      events: all(
        `SELECT DISTINCT e.id, e.title, e.start, e.end, e.kind FROM events e LEFT JOIN invites i ON i.event_id = e.id AND i.user_id = ?
         LEFT JOIN room_members rm ON rm.room_id = e.room_id AND rm.user_id = ?
         WHERE e.end > ? AND (e.public = 1 OR e.owner = ? OR i.user_id IS NOT NULL OR rm.user_id IS NOT NULL) ORDER BY e.start LIMIT 5`,
        u.id, u.id, t, u.id,
      ),
      suggest: all<Record<string, unknown>>(
        `SELECT u.* FROM users u WHERE u.id != ? AND u.id NOT IN (SELECT followee FROM follows WHERE follower = ?)
         ORDER BY (SELECT COUNT(*) FROM follows WHERE followee = u.id) DESC, u.created DESC LIMIT 5`,
        u.id, u.id,
      ).map(pub),
      people: one<{ n: number }>("SELECT COUNT(*) n FROM users")!.n,
      unread: one<{ n: number }>("SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND seen = 0", u.id)!.n,
    });
  }
  if (p === "/people" && m === "GET") {
    const term = `%${q.get("q") ?? ""}%`;
    const role = q.get("role") ?? "";
    const rows = all<Record<string, unknown>>(
      `SELECT u.*, EXISTS(SELECT 1 FROM follows f WHERE f.follower = ? AND f.followee = u.id) AS followed, (SELECT COUNT(*) FROM follows WHERE followee = u.id) AS followers
       FROM users u WHERE u.id != ? AND (u.name LIKE ? OR u.handle LIKE ? OR u.headline LIKE ? OR u.skills LIKE ?) AND (? = '' OR u.role = ?) ORDER BY followers DESC, u.created DESC LIMIT 60`,
      u.id, u.id, term, term, term, term, role, role,
    );
    return ok(rows.map(pub));
  }
  if ((x = p.match(/^\/people\/@?([a-z0-9_]{3,24})$/)) && m === "GET") {
    const who = userByHandle(x[1]) ?? fail(404, "No such person");
    const wid = String(who!.id);
    return ok({
      ...pub(who),
      followers: one<{ n: number }>("SELECT COUNT(*) n FROM follows WHERE followee = ?", wid)!.n,
      following: one<{ n: number }>("SELECT COUNT(*) n FROM follows WHERE follower = ?", wid)!.n,
      followed: !!one("SELECT 1 FROM follows WHERE follower = ? AND followee = ?", u.id, wid),
      startups: all<Record<string, unknown>>("SELECT * FROM startups WHERE owner = ? ORDER BY created DESC", wid).map(pubSt),
      posts: feed(u, { author: wid }),
    });
  }
  if ((x = p.match(/^\/people\/@?([a-z0-9_]{3,24})\/(follow|unfollow)$/)) && m === "POST") {
    const who = userByHandle(x[1]) ?? fail(404, "No such person");
    if (who!.id === u.id) fail(400, "You cannot follow yourself");
    if (x[2] === "follow") {
      const r = run("INSERT OR IGNORE INTO follows (follower, followee, ts) VALUES (?,?,?)", u.id, who!.id, now());
      if (r.changes) notify(String(who!.id), "follow", `${u.name} (@${u.handle}) followed you`, `#/people/${u.handle}`);
    } else run("DELETE FROM follows WHERE follower = ? AND followee = ?", u.id, who!.id);
    return ok({ followed: x[2] === "follow" });
  }

  // ---------- feed, posts, votes, replies
  if (p === "/feed" && m === "GET") return ok(feed(u, { space: q.get("space") ?? "", sort: q.get("sort") ?? "new", following: q.get("following") === "1", kind: q.get("kind") ?? "" }));
  if (p === "/posts" && m === "POST") {
    const space = str(b.space || "general", 30, "space");
    if (!SPACES.some((s) => s.id === space)) fail(400, "Unknown space");
    const kind = space === "news" ? "news" : b.startupId ? "showcase" : "post";
    let startup: string | null = null;
    if (b.startupId) startup = String((one<{ id: string }>("SELECT id FROM startups WHERE id = ? AND owner = ?", String(b.startupId), u.id) ?? fail(403, "You can only show your own startups"))!.id);
    const pid = id();
    run("INSERT INTO posts (id, author, space, title, body, startup_id, kind, created) VALUES (?,?,?,?,?,?,?,?)", pid, u.id, space, str(b.title, 200, "title", 3), str(b.body, 20000, "text"), startup, kind, now());
    return ok(feed(u, { id: pid })[0]);
  }
  if ((x = p.match(/^\/posts\/([\w-]{36})$/))) {
    const post = one<Record<string, unknown>>("SELECT * FROM posts WHERE id = ?", x[1]) ?? fail(404, "Post not found");
    if (m === "DELETE") {
      if (post!.author !== u.id && !u.admin) fail(403, "Only the author can delete this post");
      run("DELETE FROM posts WHERE id = ?", x[1]);
      return ok({ deleted: true });
    }
    const comments = all<Record<string, unknown>>(
      "SELECT c.*, u.handle, u.name, u.role, u.color, u.dev_type, u.avatar != '' AS has_avatar FROM comments c JOIN users u ON u.id = c.author WHERE c.post_id = ? ORDER BY c.created",
      x[1],
    );
    return ok({ post: feed(u, { id: x[1] })[0], comments });
  }
  if ((x = p.match(/^\/posts\/([\w-]{36})\/vote$/)) && m === "POST") {
    const post = one<Record<string, unknown>>("SELECT author, title FROM posts WHERE id = ?", x[1]) ?? fail(404, "Post not found");
    const v = Number(b.value);
    if (v === 0) run("DELETE FROM votes WHERE post_id = ? AND user_id = ?", x[1], u.id);
    else if (v === 1 || v === -1) run("INSERT INTO votes (post_id, user_id, value) VALUES (?,?,?) ON CONFLICT(post_id, user_id) DO UPDATE SET value = excluded.value", x[1], u.id, v);
    else fail(400, "value must be 1, -1 or 0");
    void post;
    return ok(feed(u, { id: x[1] })[0]);
  }
  if ((x = p.match(/^\/posts\/([\w-]{36})\/comments$/)) && m === "POST") {
    const post = one<Record<string, unknown>>("SELECT author, title FROM posts WHERE id = ?", x[1]) ?? fail(404, "Post not found");
    const parent = b.parent ? String((one<{ id: string; author: string }>("SELECT id, author FROM comments WHERE id = ? AND post_id = ?", String(b.parent), x[1]) ?? fail(400, "Reply target not found"))!.id) : null;
    const cid = id();
    run("INSERT INTO comments (id, post_id, author, parent, body, created) VALUES (?,?,?,?,?,?)", cid, x[1], u.id, parent, str(b.body, 5000, "reply", 1), now());
    const to = parent ? String(one<{ author: string }>("SELECT author FROM comments WHERE id = ?", parent)!.author) : String(post!.author);
    if (to !== u.id) notify(to, "reply", `${u.name} replied: ${String(b.body).slice(0, 80)}`, `#/post/${x[1]}`);
    return ok({ id: cid });
  }

  // ---------- startups
  if (p === "/startups" && m === "GET") {
    const term = `%${q.get("q") ?? ""}%`;
    return ok(all<Record<string, unknown>>(`SELECT s.*, u.handle, u.name AS founder, u.color, u.avatar != '' AS has_avatar, ${STATS} FROM startups s JOIN users u ON u.id = s.owner WHERE s.name LIKE ? OR s.tagline LIKE ? OR s.industry LIKE ? ORDER BY s.created DESC LIMIT 100`, u.id, term, term, term).map(withScore));
  }
  if (p === "/leaderboard" && m === "GET") {
    const rows = all<Record<string, unknown>>(
      `SELECT s.id, s.name, s.tagline, s.stage, s.industry, s.created, s.owner, s.updated, s.logo != '' AS logo, u.handle, u.name AS founder, u.color, u.avatar != '' AS has_avatar, ${STATS}
       FROM startups s JOIN users u ON u.id = s.owner`,
      u.id,
    ).map(withScore);
    rows.sort((a, b) => b.score - a.score || Number(a.created) - Number(b.created));
    return ok({ startups: rows.slice(0, 10).map((r, i) => ({ ...r, rank: i + 1, mine: r.owner === u.id })) });
  }
  if (p === "/startups" && m === "POST") {
    if (u.role !== "founder") fail(403, "Only founders add startups");
    const stage = str(b.stage || "idea", 20, "stage");
    if (!STAGES.includes(stage as never)) fail(400, "Unknown stage");
    const sid = b.id ? String(b.id) : id();
    const existing = b.id ? one<{ owner: string }>("SELECT owner FROM startups WHERE id = ?", sid) : undefined;
    if (b.id && existing?.owner !== u.id) fail(403, "Not your startup");
    const vals = [str(b.name, 80, "name", 2), str(b.tagline, 160, "tagline"), stage, str(b.industry, 60, "industry"), url(b.website), str(b.description, 5000, "description"), str(b.raising, 80, "raising"), Math.max(1, Math.min(10000, Number(b.teamSize) || 1)), list(b.looking, 8, 40).join(", ")];
    const pairs = (v: unknown, max: number, a: string, b: string, check: (x: string) => string) =>
      (Array.isArray(v) ? v : []).slice(0, max).map((r) => {
        const o = (r ?? {}) as Record<string, unknown>;
        return { label: str(o.label, 40, a), value: check(str(o.value, 300, b)) };
      }).filter((r) => r.value);
    const links = pairs(b.links, 8, "link name", "link", (x) => url(x));
    const metrics = pairs(b.metrics, 6, "number name", "number", (x) => (x.length > 40 ? fail(400, "A number is too long (max 40)") : x)).map((r) => (r.label ? r : fail(400, "Give each number a name")));
    const page = [JSON.stringify(links), JSON.stringify(metrics), str(b.problem, 3000, "problem"), str(b.solution, 3000, "solution"), str(b.market, 3000, "market"), str(b.model, 3000, "business model"),
      str(b.traction, 3000, "traction"), str(b.location, 80, "location"), str(b.founded, 4, "year founded")];
    if (page[8] && !/^(19|20)\d\d$/.test(String(page[8]))) fail(400, "Year founded: four digits, like 2024");
    if (existing) run("UPDATE startups SET name=?, tagline=?, stage=?, industry=?, website=?, description=?, raising=?, team_size=?, looking=? WHERE id=?", ...vals, sid);
    else run("INSERT INTO startups (id, owner, name, tagline, stage, industry, website, description, raising, team_size, looking, created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", sid, u.id, ...vals, now());
    run("UPDATE startups SET links=?, metrics=?, problem=?, solution=?, market=?, model=?, traction=?, location=?, founded=?, updated=? WHERE id=?", ...page, now(), sid);
    if ("logo" in b) {
      const logo = str(b.logo, 420_000, "logo");
      if (logo && !LOGO_RE.test(logo)) fail(400, "The logo must be a PNG, JPEG or WebP image");
      run("UPDATE startups SET logo = ? WHERE id = ?", logo, sid);
    }
    return ok(pubSt(one<Record<string, unknown>>("SELECT * FROM startups WHERE id = ?", sid)!));
  }
  if ((x = p.match(/^\/startups\/([\w-]{36})$/))) {
    const st = one<Record<string, unknown>>(`SELECT s.*, u.handle, u.name AS founder, u.color, u.avatar != '' AS has_avatar, ${STATS} FROM startups s JOIN users u ON u.id = s.owner WHERE s.id = ?`, u.id, x[1]) ?? fail(404, "Startup not found");
    if (m === "DELETE") {
      if (st!.owner !== u.id && !u.admin) fail(403, "Not your startup");
      run("DELETE FROM startups WHERE id = ?", x[1]);
      return ok({ deleted: true });
    }
    const rank = 1 + one<{ n: number }>("SELECT COUNT(*) n FROM startups o WHERE (SELECT COUNT(*) FROM boosts b WHERE b.startup_id = o.id) > ?", Number(st!.boosts))!.n;
    const total = one<{ n: number }>("SELECT COUNT(*) n FROM startups")!.n;
    return ok({ ...withScore(st!), rank, total, posts: feed(u, { startup: x[1] }), mine: st!.owner === u.id });
  }
  if ((x = p.match(/^\/startups\/([\w-]{36})\/logo$/)) && m === "GET") {
    const a = String(one<{ logo: string }>("SELECT logo FROM startups WHERE id = ?", x[1])?.logo ?? "");
    const mm = a.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/) ?? fail(404, "No logo");
    return { body: null, raw: Buffer.from(mm![2], "base64"), type: mm![1] };
  }
  if ((x = p.match(/^\/startups\/([\w-]{36})\/boost$/)) && m === "POST") {
    const st = one<{ owner: string; name: string }>("SELECT owner, name FROM startups WHERE id = ?", x[1]) ?? fail(404, "Startup not found");
    if (st!.owner === u.id) fail(400, "You cannot boost your own startup");
    const had = one("SELECT 1 FROM boosts WHERE startup_id = ? AND user_id = ?", x[1], u.id);
    if (had) run("DELETE FROM boosts WHERE startup_id = ? AND user_id = ?", x[1], u.id);
    else {
      run("INSERT INTO boosts (startup_id, user_id, created) VALUES (?,?,?)", x[1], u.id, now());
      notify(st!.owner, "boost", `${u.name} boosted ${st!.name}`, `#/startup/${x[1]}`);
    }
    const n = one<{ n: number }>("SELECT COUNT(*) n FROM boosts WHERE startup_id = ?", x[1])!.n;
    return ok({ boosted: !had, boosts: n });
  }
  if ((x = p.match(/^\/startups\/([\w-]{36})\/invite$/)) && (m === "GET" || m === "POST")) {
    const st = one<{ owner: string }>("SELECT owner FROM startups WHERE id = ?", x[1]) ?? fail(404, "Startup not found");
    if (st!.owner !== u.id) fail(403, "Only the founder sees the invite code");
    let inv = one<{ code: string }>("SELECT code FROM startup_invites WHERE startup_id = ?", x[1]);
    if (!inv || m === "POST") {
      run("DELETE FROM startup_invites WHERE startup_id = ?", x[1]);
      inv = { code: newInvite() };
      run("INSERT INTO startup_invites (code, startup_id, created) VALUES (?,?,?)", inv.code, x[1], now());
    }
    const joined = all("SELECT handle, name, role, color, avatar != '' AS has_avatar FROM users WHERE ref_startup = ? ORDER BY created DESC LIMIT 50", x[1]);
    return ok({ code: inv!.code, joined });
  }
  if ((x = p.match(/^\/startups\/([\w-]{36})\/join$/)) && m === "POST") {
    const st = one<Record<string, unknown>>("SELECT * FROM startups WHERE id = ?", x[1]) ?? fail(404, "Startup not found");
    if (st!.owner === u.id) fail(400, "This is your startup");
    if (u.role === "investor") fail(400, "Investors reach founders through pitch decks and messages");
    const note = str(b.note, 600, "note");
    dm(u, userById(String(st!.owner))!, `I'd like to join ${st!.name} as ${u.role === "developer" && u.dev_type ? `a ${u.dev_type} developer` : `a ${u.role}`}.${note ? ` ${note}` : ""}`, "join");
    return ok({ sent: true });
  }

  // ---------- chat: spaces and direct messages (poll with ?after=<id>)
  if ((x = p.match(/^\/chat\/(space|dm|room)\/([\w-]{2,40})$/))) {
    let scope = "";
    if (x[1] === "space") {
      if (!SPACES.some((s) => s.id === x![2])) fail(404, "Unknown space");
      scope = `space:${x[2]}`;
    } else if (x[1] === "room") {
      room(x[2], u);
      scope = `room:${x[2]}`;
    } else {
      const other = userByHandle(x[2]) ?? fail(404, "No such person");
      if (other!.id === u.id) fail(400, "Pick someone else");
      scope = dmScope(u.id, String(other!.id));
    }
    if (m === "POST") {
      const r = run("INSERT INTO messages (scope, author, body, created) VALUES (?,?,?,?)", scope, u.id, str(b.body, 4000, "message", 1), now());
      if (x[1] === "dm") notify(String(userByHandle(x[2])!.id), "message", `${u.name}: ${String(b.body).slice(0, 80)}`, `#/dm/${u.handle}`);
      return ok({ id: Number(r.lastInsertRowid) });
    }
    const after = Number(q.get("after") || 0);
    return ok(
      all(
        "SELECT * FROM (SELECT m.id, m.body, m.created, u.handle, u.name, u.role, u.color, u.avatar != '' AS has_avatar FROM messages m JOIN users u ON u.id = m.author WHERE m.scope = ? AND m.id > ? ORDER BY m.id DESC LIMIT 200) ORDER BY id",
        scope, after,
      ),
    );
  }
  if (p === "/dms" && m === "GET") {
    const rows = all<{ scope: string; last: number; body: string }>(
      "SELECT scope, MAX(id) last, body FROM messages WHERE scope LIKE 'dm:%' AND (scope LIKE ? OR scope LIKE ?) GROUP BY scope ORDER BY last DESC LIMIT 50",
      `dm:${u.id}:%`, `dm:%:${u.id}`,
    );
    return ok(rows.map((r) => {
      const other = r.scope.slice(3).split(":").find((s) => s !== u.id)!;
      const ou = pub(userById(other));
      return { with: ou, last: one<{ body: string; created: number }>("SELECT body, created FROM messages WHERE id = ?", r.last) };
    }));
  }

  // ---------- private team rooms
  if ((x = p.match(/^\/rooms\/([\w-]{36})\/leave$/)) && m === "POST") {
    const r = room(x[1], u);
    if (r.owner === u.id) fail(400, "The founder stays in the room; delete it instead");
    run("DELETE FROM room_members WHERE room_id = ? AND user_id = ?", x[1], u.id);
    return ok({ left: true });
  }
  if ((x = p.match(/^\/rooms\/([\w-]{36})$/)) && m === "DELETE") {
    const r = room(x[1], u);
    if (r.owner !== u.id) fail(403, "Only the room's founder can delete it");
    run("DELETE FROM messages WHERE scope = ?", `room:${x[1]}`);
    run("DELETE FROM rooms WHERE id = ?", x[1]);
    return ok({ deleted: true });
  }
  if (p === "/rooms" && m === "GET") {
    return ok(all("SELECT r.*, (SELECT COUNT(*) FROM room_members WHERE room_id = r.id) members FROM rooms r JOIN room_members mm ON mm.room_id = r.id AND mm.user_id = ? ORDER BY r.created DESC", u.id));
  }
  if (p === "/rooms" && m === "POST") {
    if (u.role !== "founder") fail(403, "Founders create team rooms; others are invited to them");
    const rid = id();
    if (b.startupId && !one("SELECT 1 FROM startups WHERE id = ? AND owner = ?", String(b.startupId), u.id)) fail(403, "Not your startup");
    run("INSERT INTO rooms (id, name, topic, owner, startup_id, created) VALUES (?,?,?,?,?,?)", rid, str(b.name, 60, "room name", 2), str(b.topic, 200, "topic"), u.id, b.startupId ? String(b.startupId) : null, now());
    run("INSERT INTO room_members (room_id, user_id, joined) VALUES (?,?,?)", rid, u.id, now());
    return ok(one("SELECT * FROM rooms WHERE id = ?", rid));
  }
  if ((x = p.match(/^\/rooms\/([\w-]{36})$/)) && m === "GET") {
    const r = room(x[1], u);
    const members = all("SELECT u.id, u.handle, u.name, u.role, u.dev_type, u.color, u.avatar != '' AS has_avatar FROM room_members mm JOIN users u ON u.id = mm.user_id WHERE mm.room_id = ? ORDER BY mm.joined", x[1]);
    return ok({ ...r, members, canCode: canCode(u.role), isOwner: r.owner === u.id });
  }
  if ((x = p.match(/^\/rooms\/([\w-]{36})\/(invite|remove)$/)) && m === "POST") {
    const r = room(x[1], u);
    if (r.owner !== u.id) fail(403, "Only the room's founder adds or removes people");
    const who = userByHandle(String(b.handle ?? "")) ?? fail(404, "No such person");
    if (x[2] === "invite") {
      if (who!.role === "investor") fail(400, "Investors are not added to team rooms; share a pitch deck with them instead");
      run("INSERT OR IGNORE INTO room_members (room_id, user_id, joined) VALUES (?,?,?)", x[1], who!.id, now());
      notify(String(who!.id), "room", `${u.name} added you to the room "${r.name}"`, `#/room/${x[1]}`);
    } else {
      if (who!.id === u.id) fail(400, "The founder stays in the room");
      run("DELETE FROM room_members WHERE room_id = ? AND user_id = ?", x[1], who!.id);
    }
    return ok({ ok: true });
  }
  // code: shared files, proposals (pull requests), reviews and merges
  if ((x = p.match(/^\/rooms\/([\w-]{36})\/files$/))) {
    codeRoom(x[1], u);
    if (m === "POST") {
      const path = str(b.path, 200, "path", 1).replace(/\\/g, "/").replace(/^\/+/, "");
      if (path.split("/").some((s) => s === ".." || s === "")) fail(400, "Bad path");
      const content = code(b.content, 500_000, "content");
      const fid = id();
      run("INSERT INTO room_files (id, room_id, path, content, version, updated_by, updated) VALUES (?,?,?,?,1,?,?)", fid, x[1], path, content, u.id, now());
      return ok(one("SELECT * FROM room_files WHERE id = ?", fid));
    }
    return ok(all("SELECT f.id, f.path, f.version, f.updated, u.handle AS updated_by, (SELECT COUNT(*) FROM proposals p WHERE p.file_id = f.id AND p.status = 'open') open FROM room_files f JOIN users u ON u.id = f.updated_by WHERE f.room_id = ? ORDER BY f.path", x[1]));
  }
  if ((x = p.match(/^\/rooms\/([\w-]{36})\/files\/([\w-]{36})$/)) && m === "GET") {
    codeRoom(x[1], u);
    const f = one<Record<string, unknown>>("SELECT * FROM room_files WHERE id = ? AND room_id = ?", x[2], x[1]) ?? fail(404, "File not found");
    const props = all("SELECT p.*, u.handle, u.name FROM proposals p JOIN users u ON u.id = p.author WHERE p.file_id = ? ORDER BY p.created DESC", x[2]);
    return ok({ ...f, proposals: props });
  }
  if ((x = p.match(/^\/rooms\/([\w-]{36})\/files\/([\w-]{36})\/propose$/)) && m === "POST") {
    const r = codeRoom(x[1], u);
    const f = one<{ version: number; path: string }>("SELECT version, path FROM room_files WHERE id = ? AND room_id = ?", x[2], x[1]) ?? fail(404, "File not found");
    const pid = id();
    run("INSERT INTO proposals (id, file_id, author, content, note, base_version, created) VALUES (?,?,?,?,?,?,?)", pid, x[2], u.id, code(b.content, 500_000, "content"), str(b.note, 1000, "note"), f!.version, now());
    if (r.owner !== u.id) notify(String(r.owner), "proposal", `${u.name} proposed a change to ${f!.path}`, `#/room/${x[1]}`);
    return ok(one("SELECT * FROM proposals WHERE id = ?", pid));
  }
  if ((x = p.match(/^\/rooms\/([\w-]{36})\/proposals\/([\w-]{36})(?:\/(review|merge|close))?$/))) {
    const r = codeRoom(x[1], u);
    const pr = one<Record<string, unknown>>("SELECT p.* FROM proposals p JOIN room_files f ON f.id = p.file_id WHERE p.id = ? AND f.room_id = ?", x[2], x[1]) ?? fail(404, "Proposal not found");
    if (!x[3] && m === "GET") {
      const file = one<Record<string, unknown>>("SELECT * FROM room_files WHERE id = ?", pr!.file_id);
      const reviews = all("SELECT v.*, u.handle, u.name FROM reviews v JOIN users u ON u.id = v.author WHERE v.proposal_id = ? ORDER BY v.created", x[2]);
      return ok({ ...pr, file, reviews });
    }
    if (x[3] === "review" && m === "POST") {
      run("INSERT INTO reviews (id, proposal_id, author, line, body, created) VALUES (?,?,?,?,?,?)", id(), x[2], u.id, b.line ? Number(b.line) : null, str(b.body, 4000, "review", 1), now());
      if (pr!.author !== u.id) notify(String(pr!.author), "review", `${u.name} reviewed your change`, `#/room/${x[1]}`);
      return ok({ ok: true });
    }
    if ((x[3] === "merge" || x[3] === "close") && m === "POST") {
      if (pr!.status !== "open") fail(400, "This proposal is already closed");
      if (x[3] === "merge") {
        if (r.owner !== u.id && pr!.author === u.id) fail(403, "Someone else must merge your change (the room's founder or another developer)");
        const f = one<{ version: number }>("SELECT version FROM room_files WHERE id = ?", pr!.file_id)!;
        if (f.version !== pr!.base_version && !b.force) fail(409, "The file changed since this proposal was made. Review the new version, then merge with force.");
        run("UPDATE room_files SET content = ?, version = version + 1, updated_by = ?, updated = ? WHERE id = ?", pr!.content, pr!.author, now(), pr!.file_id);
      } else if (pr!.author !== u.id && r.owner !== u.id) fail(403, "Only the author or the founder can close it");
      run("UPDATE proposals SET status = ? WHERE id = ?", x[3] === "merge" ? "merged" : "closed", x[2]);
      if (pr!.author !== u.id) notify(String(pr!.author), x[3], `${u.name} ${x[3] === "merge" ? "merged" : "closed"} your change`, `#/room/${x[1]}`);
      return ok({ status: x[3] === "merge" ? "merged" : "closed" });
    }
  }

  // ---------- calendar
  if (p === "/events" && m === "GET") {
    const from = Number(q.get("from") || now() - 31 * 864e5), to = Number(q.get("to") || now() + 62 * 864e5);
    const rows = all<Record<string, unknown>>(
      `SELECT DISTINCT e.*, u.handle, u.name AS owner_name, (SELECT rsvp FROM invites WHERE event_id = e.id AND user_id = ?) my_rsvp,
        (SELECT COUNT(*) FROM invites WHERE event_id = e.id AND rsvp = 'yes') going
       FROM events e JOIN users u ON u.id = e.owner
       LEFT JOIN invites i ON i.event_id = e.id AND i.user_id = ?
       LEFT JOIN room_members rm ON rm.room_id = e.room_id AND rm.user_id = ?
       WHERE e.start < ? AND e.end > ? AND (e.public = 1 OR e.owner = ? OR i.user_id IS NOT NULL OR rm.user_id IS NOT NULL) ORDER BY e.start`,
      u.id, u.id, u.id, to, from, u.id,
    );
    return ok(rows);
  }
  if (p === "/events" && m === "POST") {
    const start = Number(b.start), end = Number(b.end) || start + 3600_000;
    if (!Number.isFinite(start) || start <= 0 || end <= start || end - start > 14 * 864e5) fail(400, "Check the start and end time");
    const roomId = b.roomId ? String(b.roomId) : null;
    if (roomId) room(roomId, u);
    const eid = id();
    const kind = b.kind === "meeting" ? "meeting" : "event";
    run("INSERT INTO events (id, owner, title, description, start, end, kind, room_id, link, public, created) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      eid, u.id, str(b.title, 120, "title", 2), str(b.description, 3000, "description"), start, end, kind, roomId, url(b.link), b.public === false || kind === "meeting" || roomId ? 0 : 1, now());
    run("INSERT INTO invites (event_id, user_id, rsvp) VALUES (?,?, 'yes')", eid, u.id);
    for (const h of list(b.invite, 50, 30)) {
      const who = userByHandle(h);
      if (!who || who.id === u.id) continue;
      run("INSERT OR IGNORE INTO invites (event_id, user_id) VALUES (?,?)", eid, who.id);
      notify(String(who.id), "invite", `${u.name} invited you: ${String(b.title).slice(0, 80)}`, `#/calendar`);
    }
    return ok(one("SELECT * FROM events WHERE id = ?", eid));
  }
  if ((x = p.match(/^\/events\/([\w-]{36})\/rsvp$/)) && m === "POST") {
    const e = one<Record<string, unknown>>("SELECT * FROM events WHERE id = ?", x[1]) ?? fail(404, "Event not found");
    const invited = !!one("SELECT 1 FROM invites WHERE event_id = ? AND user_id = ?", x[1], u.id);
    if (!e!.public && !invited && !(e!.room_id && isMember(String(e!.room_id), u.id))) fail(403, "This meeting is private");
    const v = String(b.rsvp);
    if (!["yes", "no", "maybe"].includes(v)) fail(400, "rsvp: yes, no or maybe");
    run("INSERT INTO invites (event_id, user_id, rsvp) VALUES (?,?,?) ON CONFLICT(event_id, user_id) DO UPDATE SET rsvp = excluded.rsvp", x[1], u.id, v);
    return ok({ rsvp: v });
  }
  if ((x = p.match(/^\/events\/([\w-]{36})$/)) && m === "DELETE") {
    const e = one<{ owner: string }>("SELECT owner FROM events WHERE id = ?", x[1]) ?? fail(404, "Event not found");
    if (e!.owner !== u.id) fail(403, "Only the organiser can cancel it");
    run("DELETE FROM events WHERE id = ?", x[1]);
    return ok({ deleted: true });
  }

  // ---------- pitch decks
  if (p === "/decks" && m === "GET") {
    if (u.role === "investor") {
      return ok(all(
        `SELECT d.id, d.title, d.summary, d.ask, d.mime, d.size, d.created, d.audience, u.handle, u.name AS founder, s.name AS startup, s.stage, s.industry,
          EXISTS(SELECT 1 FROM deck_views v WHERE v.deck_id = d.id AND v.user_id = ?) seen
         FROM decks d JOIN users u ON u.id = d.owner LEFT JOIN startups s ON s.id = d.startup_id
         WHERE d.audience = 'all' OR EXISTS(SELECT 1 FROM deck_shares x WHERE x.deck_id = d.id AND x.investor = ?) ORDER BY d.created DESC`,
        u.id, u.id,
      ));
    }
    if (u.role !== "founder") fail(403, "Pitch decks are for founders and investors");
    return ok(all(
      `SELECT d.id, d.title, d.summary, d.ask, d.mime, d.size, d.created, d.audience, s.name AS startup,
        (SELECT COUNT(DISTINCT user_id) FROM deck_views v WHERE v.deck_id = d.id) viewers
       FROM decks d LEFT JOIN startups s ON s.id = d.startup_id WHERE d.owner = ? ORDER BY d.created DESC`,
      u.id,
    ));
  }
  if (p === "/decks" && m === "POST") {
    if (u.role !== "founder") fail(403, "Only founders share pitch decks");
    const mime = str(b.mime, 40, "file type");
    if (!DECK_TYPES.includes(mime)) fail(400, "A deck must be a PDF, PNG or JPEG");
    const data = typeof b.data === "string" && /^[A-Za-z0-9+/=]+$/.test(b.data) ? Buffer.from(b.data, "base64") : fail(400, "file is required");
    if (data!.length > MAX_DECK || data!.length < 10) fail(400, "The deck must be under 15 MB");
    if (mime === "application/pdf" && data!.subarray(0, 5).toString() !== "%PDF-") fail(400, "That file is not a PDF");
    const startup = b.startupId ? String((one<{ id: string }>("SELECT id FROM startups WHERE id = ? AND owner = ?", String(b.startupId), u.id) ?? fail(403, "Not your startup"))!.id) : null;
    const investors = b.audience === "selected" ? list(b.investors, 50, 30).map((h) => userByHandle(h)).filter((x) => x?.role === "investor") : [];
    if (b.audience === "selected" && !investors.length) fail(400, "Pick at least one investor");
    const did = id();
    run("INSERT INTO decks (id, owner, startup_id, title, summary, ask, file, mime, size, audience, created) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      did, u.id, startup, str(b.title, 120, "title", 2), str(b.summary, 2000, "summary"), str(b.ask, 120, "ask"), data, mime, data!.length, b.audience === "selected" ? "selected" : "all", now());
    for (const inv of investors) {
      run("INSERT OR IGNORE INTO deck_shares (deck_id, investor) VALUES (?,?)", did, inv!.id);
      notify(String(inv!.id), "deck", `${u.name} shared a pitch deck with you: ${String(b.title).slice(0, 80)}`, "#/decks");
    }
    return ok({ id: did });
  }
  if ((x = p.match(/^\/decks\/([\w-]{36})\/file$/)) && m === "GET") {
    const d = one<Record<string, unknown>>("SELECT * FROM decks WHERE id = ?", x[1]) ?? fail(404, "Deck not found");
    const shared = d!.audience === "all" || !!one("SELECT 1 FROM deck_shares WHERE deck_id = ? AND investor = ?", x[1], u.id);
    if (d!.owner !== u.id && !(u.role === "investor" && shared)) fail(403, "This deck is not shared with you");
    if (d!.owner !== u.id) run("INSERT INTO deck_views (deck_id, user_id, ts) VALUES (?,?,?)", x[1], u.id, now());
    return { body: null, raw: Buffer.from(d!.file as Uint8Array), type: String(d!.mime) };
  }
  if ((x = p.match(/^\/decks\/([\w-]{36})\/interest$/)) && m === "POST") {
    if (u.role !== "investor") fail(403, "Only investors can mark interest");
    const d = one<Record<string, unknown>>("SELECT * FROM decks WHERE id = ?", x[1]) ?? fail(404, "Deck not found");
    const shared = d!.audience === "all" || !!one("SELECT 1 FROM deck_shares WHERE deck_id = ? AND investor = ?", x[1], u.id);
    if (!shared) fail(403, "This deck is not shared with you");
    const note = str(b.note, 600, "note");
    dm(u, userById(String(d!.owner))!, `I'm interested in "${d!.title}".${note ? ` ${note}` : " Let's talk."}`, "interest");
    return ok({ sent: true });
  }
  if ((x = p.match(/^\/decks\/([\w-]{36})$/)) && m === "DELETE") {
    const d = one<{ owner: string }>("SELECT owner FROM decks WHERE id = ?", x[1]) ?? fail(404, "Deck not found");
    if (d!.owner !== u.id) fail(403, "Not your deck");
    run("DELETE FROM decks WHERE id = ?", x[1]);
    return ok({ deleted: true });
  }

  // ---------- notifications and search
  if (p === "/notifications" && m === "GET") return ok(all("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50", u.id));
  if (p === "/notifications/seen" && m === "POST") {
    run("UPDATE notifications SET seen = 1 WHERE user_id = ?", u.id);
    return ok({ ok: true });
  }
  if (p === "/search" && m === "GET") {
    const t = `%${str(q.get("q"), 100, "search", 1)}%`;
    return ok({
      people: all<Record<string, unknown>>("SELECT u.*, EXISTS(SELECT 1 FROM follows f WHERE f.follower = ? AND f.followee = u.id) AS followed FROM users u WHERE u.name LIKE ? OR u.handle LIKE ? OR u.headline LIKE ? LIMIT 8", u.id, t, t, t).map(pub),
      startups: all<Record<string, unknown>>("SELECT * FROM startups WHERE name LIKE ? OR tagline LIKE ? LIMIT 8", t, t).map(pubSt),
      posts: feed(u, { q: t }).slice(0, 10),
    });
  }
  fail(404, "Not found");
  return ok(null);
}

function feed(u: SocialUser, f: { space?: string; sort?: string; following?: boolean; author?: string; id?: string; q?: string; kind?: string; startup?: string }) {
  const where: string[] = [];
  const args: unknown[] = [u.id];
  if (f.id) (where.push("p.id = ?"), args.push(f.id));
  if (f.space) (where.push("p.space = ?"), args.push(f.space));
  if (f.kind) (where.push("p.kind = ?"), args.push(f.kind));
  if (f.author) (where.push("p.author = ?"), args.push(f.author));
  if (f.startup) (where.push("p.startup_id = ?"), args.push(f.startup));
  if (f.q) (where.push("(p.title LIKE ? OR p.body LIKE ?)"), args.push(f.q, f.q));
  if (f.following) (where.push("(p.author = ? OR p.author IN (SELECT followee FROM follows WHERE follower = ?))"), args.push(u.id, u.id));
  const order = f.sort === "top" ? "score DESC, p.created DESC" : f.sort === "hot" ? "(score + 1.0) / ((? - p.created) / 3600000.0 + 2) DESC" : "p.created DESC";
  if (f.sort === "hot") args.push(now());
  return all<Record<string, unknown>>(
    `SELECT p.*, u.handle, u.name, u.role, u.dev_type, u.color, u.headline, u.avatar != '' AS has_avatar,
       COALESCE((SELECT SUM(value) FROM votes WHERE post_id = p.id), 0) score,
       COALESCE((SELECT value FROM votes WHERE post_id = p.id AND user_id = ?), 0) my_vote,
       (SELECT COUNT(*) FROM comments WHERE post_id = p.id) replies,
       s.name AS startup_name, s.tagline AS startup_tagline, s.stage AS startup_stage
     FROM posts p JOIN users u ON u.id = p.author LEFT JOIN startups s ON s.id = p.startup_id
     ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY ${order} LIMIT 100`,
    ...args,
  );
}

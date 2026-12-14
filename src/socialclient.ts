// Connects this Reins to Reins Socials: the hub on this computer (the default, data in ~/.reins/social.db)
// or a team hub started with `reins hub`. The hub token stays here, on the server side; the browser
// only talks to /api/social/* with its 2FA session.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HOME } from "./db.js";
import { getProfile, type Profile } from "./profile.js";
import { handleSocial, reissueLocal, signup, userForToken, type Reply } from "./social.js";

interface Conn { hub: string; token: string; handle: string }
const FILE = () => join(HOME, "social.json");

function load(): Conn | null {
  try {
    if (!existsSync(FILE())) return null;
    const c = JSON.parse(readFileSync(FILE(), "utf8")) as Conn;
    return c.token ? c : null;
  } catch {
    return null;
  }
}
const save = (c: Conn | null) => writeFileSync(FILE(), JSON.stringify(c ?? {}, null, 2), { encoding: "utf8", mode: 0o600 });

/** A hub address must use https, or plain http only on this computer or a private network. */
export function checkHub(raw: string): string {
  const s = raw.trim().replace(/\/+$/, "");
  if (!s) return "";
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new Error("The hub address must look like https://hub.example.com");
  }
  const h = u.hostname;
  const privateHost = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[::1\]|[\w-]+\.local)$/i.test(h);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && privateHost)) throw new Error("Use https:// for a hub on the internet (plain http only works on your own network)");
  if (u.username || u.password) throw new Error("Put no password in the hub address");
  return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, "")}`;
}

export function socialStatus() {
  const c = load();
  return { connected: !!c, hub: c?.hub ?? "", local: !!c && !c.hub, handle: c?.handle ?? "" };
}

const profileFields = (p: Profile) => ({
  name: p.name, handle: p.handle, role: p.role, devType: p.devType, headline: p.headline, bio: p.bio, location: p.location,
  links: p.links, skills: p.skills, color: p.color, avatar: p.avatar,
});

async function remote(hub: string, method: string, path: string, query: string, body: unknown, token = ""): Promise<Reply> {
  const r = await fetch(`${hub}/v1${path}${query}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
    redirect: "error",
  }).catch((e: Error) => {
    throw new Error(`Cannot reach the hub at ${hub} (${e.name === "TimeoutError" ? "timed out" : e.message})`);
  });
  const type = r.headers.get("content-type") ?? "";
  if (type.startsWith("application/json")) return { status: r.status, body: await r.json() };
  return { status: r.status, body: null, raw: Buffer.from(await r.arrayBuffer()), type: type || "application/octet-stream" };
}

/** Joins Reins Socials with the profile from this computer. hub "" means the hub on this computer. */
export async function socialConnect(input: { hub?: string; code?: string }): Promise<ReturnType<typeof socialStatus>> {
  const p = getProfile();
  if (!p.name || !p.handle || !p.role) throw new Error("Add your name, handle and role in your profile first");
  if (p.role === "developer" && !p.devType) throw new Error("Pick your developer type in your profile first");
  const hub = checkHub(input.hub ?? "");
  let token = "";
  if (!hub) {
    // Your own computer: if you joined before, get a fresh key for the same account.
    token = reissueLocal(p.handle) ?? signup(profileFields(p)).token;
  } else {
    const r = await remote(hub, "POST", "/signup", "", { ...profileFields(p), code: String(input.code ?? "").trim() });
    if (r.status !== 200) throw new Error((r.body as { error?: string })?.error ?? `The hub answered ${r.status}`);
    token = (r.body as { token: string }).token;
  }
  save({ hub, token, handle: p.handle });
  return socialStatus();
}

export function socialLeave() {
  save(null);
  return socialStatus();
}

/** One call to Reins Socials as the person signed in to this Reins. */
export async function socialCall(method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | undefined): Promise<Reply> {
  const c = load();
  if (!c) return { status: 409, body: { error: "Join Reins Socials first", join: true } };
  if (!c.hub) {
    const me = userForToken(c.token);
    if (!me) return { status: 409, body: { error: "Your Socials key is no longer valid. Join again.", join: true } };
    return handleSocial(method, path, body ?? {}, query, me);
  }
  const qs = query.toString();
  const r = await remote(c.hub, method, path, qs ? `?${qs}` : "", method === "GET" || method === "DELETE" ? undefined : body ?? {}, c.token);
  if (r.status === 401) return { status: 409, body: { error: "The hub no longer knows this account. Join again.", join: true } };
  return r;
}

/** Keeps the Socials profile in step with the profile on this computer (best effort). */
export async function syncProfile(): Promise<void> {
  if (!load()) return;
  const { handle: _h, role, devType, ...rest } = profileFields(getProfile());
  await socialCall("POST", "/me", new URLSearchParams(), { ...rest, ...(role ? { role, devType } : {}) }).catch(() => undefined);
}

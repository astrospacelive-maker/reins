// The user's professional profile, kept on this computer (~/.reins/profile.json, owner-only).
// Reins Socials uses the same profile when you join it.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HOME } from "./db.js";

export const ROLES = ["founder", "developer", "marketer", "investor"] as const;
export const DEV_TYPES = ["frontend", "backend", "full-stack", "mobile", "ai-ml", "devops", "data", "game", "security", "embedded"] as const;

export interface Profile {
  name: string;
  handle: string;
  role: (typeof ROLES)[number] | "";
  devType: string;
  headline: string;
  company: string;
  location: string;
  timezone: string;
  bio: string;
  skills: string[];
  links: string[];
  avatar: string; // data URL (png, jpeg or webp, at most ~300 KB) or ""
  color: string;
  onboarded: boolean;
  updated: number;
}

const FILE = () => join(HOME, "profile.json");
const EMPTY: Profile = { name: "", handle: "", role: "", devType: "", headline: "", company: "", location: "", timezone: "", bio: "", skills: [], links: [], avatar: "", color: "#7c83f2", onboarded: false, updated: 0 };

export function getProfile(): Profile {
  try {
    if (existsSync(FILE())) return { ...EMPTY, ...(JSON.parse(readFileSync(FILE(), "utf8")) as Partial<Profile>) };
  } catch {
    /* a broken file starts over */
  }
  return { ...EMPTY };
}

const text = (v: unknown, max: number, name: string) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length > max) throw new Error(`${name} is too long (max ${max} characters)`);
  return s;
};
const items = (v: unknown, max: number, each: number) =>
  (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []).map((x) => String(x).trim()).filter(Boolean).slice(0, max).map((x) => x.slice(0, each));

/** Validates and saves the fields given; the others stay as they are. */
export function saveProfile(input: Record<string, unknown>): Profile {
  const p = getProfile();
  const has = (k: string) => Object.prototype.hasOwnProperty.call(input, k);
  if (has("name")) p.name = text(input.name, 60, "Name");
  if (has("handle")) {
    const hd = text(input.handle, 24, "Handle").replace(/^@/, "").toLowerCase();
    if (hd && !/^[a-z0-9_]{3,24}$/.test(hd)) throw new Error("Handle: 3-24 letters, digits or _");
    p.handle = hd;
  }
  if (has("role")) {
    const r = text(input.role, 20, "Role");
    if (r && !ROLES.includes(r as never)) throw new Error("Role must be founder, developer, marketer or investor");
    p.role = r as Profile["role"];
  }
  if (has("devType")) {
    const d = text(input.devType, 20, "Developer type");
    if (d && !DEV_TYPES.includes(d as never)) throw new Error("Unknown developer type");
    p.devType = d;
  }
  if (p.role !== "developer") p.devType = "";
  for (const [k, max] of [["headline", 120], ["company", 80], ["location", 80], ["timezone", 60], ["bio", 2000]] as const) if (has(k)) p[k] = text(input[k], max, k);
  if (has("skills")) p.skills = items(input.skills, 20, 30);
  if (has("links")) {
    p.links = items(input.links, 5, 300);
    for (const l of p.links) if (!/^https:\/\/[^\s<>"']+$/i.test(l)) throw new Error(`Links must start with https:// (${l.slice(0, 40)})`);
  }
  if (has("avatar")) {
    const a = text(input.avatar, 420_000, "Photo");
    if (a && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a)) throw new Error("The photo must be a PNG, JPEG or WebP image");
    p.avatar = a;
  }
  if (has("color")) {
    const c = text(input.color, 9, "Colour");
    if (c && !/^#[0-9a-f]{6}$/i.test(c)) throw new Error("Colour must look like #7c83f2");
    if (c) p.color = c;
  }
  if (has("onboarded")) p.onboarded = input.onboarded === true;
  p.updated = Date.now();
  writeFileSync(FILE(), JSON.stringify(p, null, 2), { encoding: "utf8", mode: 0o600 });
  return p;
}

/** Founders and developers get the coding studio; marketers and investors start in Socials. */
export const codes = (p: Profile) => !p.role || p.role === "founder" || p.role === "developer";

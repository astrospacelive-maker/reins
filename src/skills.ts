import { readdirSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HOME } from "./db.js";
import { scanText, type Finding } from "./scanner.js";

/** Built-in skills ship in <package>/skills; user skills live in ~/.reins/skills. */
export const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BUILTIN_DIR = join(PKG_ROOT, "skills");
export const USER_SKILLS_DIR = join(HOME, "skills");
mkdirSync(USER_SKILLS_DIR, { recursive: true });

export interface Skill {
  id: string;
  title: string;
  summary: string;
  triggers: string[];
  body: string;
  source: "builtin" | "user";
  /** User skills are scanned when loaded; a blocked one is never given to an AI. */
  risk?: { verdict: "ok" | "warn" | "block"; findings: Finding[] };
}

function parse(file: string, source: Skill["source"]): Skill | null {
  const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return null;
  const meta: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  if (!meta.id) return null;
  return {
    id: meta.id,
    title: meta.title ?? meta.id,
    summary: meta.summary ?? "",
    triggers: (meta.triggers ?? "")
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
    body: m[2].trim(),
    source,
  };
}

function loadDir(dir: string, source: Skill["source"]): Skill[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => {
      const s = parse(join(dir, f), source);
      if (s && source === "user") {
        const findings = scanText(readFileSync(join(dir, f), "utf8"), f);
        s.risk = { verdict: findings.some((x) => x.severity === "high") ? "block" : findings.some((x) => x.severity === "medium") ? "warn" : "ok", findings };
      }
      return s;
    })
    .filter((s): s is Skill => s !== null);
}

/** User skills override built-in ones with the same id. */
export function allSkills(): Skill[] {
  const map = new Map<string, Skill>();
  for (const s of loadDir(BUILTIN_DIR, "builtin")) map.set(s.id, s);
  for (const s of loadDir(USER_SKILLS_DIR, "user")) map.set(s.id, s);
  return [...map.values()].sort((a, b) => (a.id === "core" ? -1 : b.id === "core" ? 1 : a.id.localeCompare(b.id)));
}

export function getSkill(id: string): Skill | undefined {
  return allSkills().find((s) => s.id === id.toLowerCase());
}

/** Skill ids whose trigger words appear in the text, best match first (max 3). */
export function detectDomains(text: string): string[] {
  const t = text.toLowerCase();
  // Match triggers at the start of a word, so "ui" matches "UI" but not "build",
  // while Uzbek suffixes still match ("xavfsiz" in "xavfsizligini").
  const atWordStart = (tr: string) =>
    new RegExp(`(^|[^\\p{L}\\p{N}])${tr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u").test(t);
  const scored = allSkills()
    .filter((s) => s.id !== "core")
    .map((s) => ({ id: s.id, hits: s.triggers.filter(atWordStart).length }))
    .filter((s) => s.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  return scored.slice(0, 3).map((s) => s.id);
}

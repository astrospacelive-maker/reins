// One shared memory per project for every AI (Claude, Codex, Gemini, ...), so when one stops
// (a usage limit, a closed terminal) the next one continues instead of re-reading the project.
//
// It lives in <project>/.reins/HANDOFF.md: plain Markdown any AI can read, with or without MCP.
// The folder ignores itself in Git, and anything that looks like a key is masked before writing.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildCodeMap } from "./codemap.js";
import { listTasks } from "./supervisor.js";
import { countTokens } from "./tokens.js";

export interface WorkLog { agent: string; updated: number; requests: string[]; edited: string[]; read: string[]; commands: string[]; lastAnswer: string }
interface Note { agent: string; ts: number; text: string }

const dir = (root: string) => join(root, ".reins");
const SECRET = /\b(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|sk-(ant-|proj-)?[A-Za-z0-9_-]{24,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35})\b|-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g;
export const redact = (s: string) => s.replace(SECRET, "[key removed]");

export const HANDOFF_PROMPT = "Continue the work in this project. Read .reins/HANDOFF.md first: it says what was already learned and done, so do not re-read the whole project.";

function ensureDir(root: string) {
  mkdirSync(dir(root), { recursive: true });
  const ig = join(dir(root), ".gitignore");
  if (!existsSync(ig)) writeFileSync(ig, "# Reins working files, not part of the project\n*\n");
}
function readJson<T>(file: string, fallback: T): T {
  try {
    return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : fallback;
  } catch {
    return fallback;
  }
}

type Item = { t: string; text?: string; ev?: unknown };
/** What a chat did, read from its history: requests, files changed and read, commands, the last answer. */
export function workFromChat(agent: string, log: Item[]): WorkLog {
  const w: WorkLog = { agent, updated: Date.now(), requests: [], edited: [], read: [], commands: [], lastAnswer: "" };
  const add = (list: string[], v: unknown, max: number) => {
    const s = String(v ?? "").trim();
    if (!s) return;
    const i = list.indexOf(s);
    if (i >= 0) list.splice(i, 1);
    list.push(s);
    if (list.length > max) list.shift();
  };
  for (const it of log) {
    if (it.t === "user" && it.text) add(w.requests, it.text.replace(/\s+/g, " ").slice(0, 300), 6);
    if (it.t !== "ev") continue;
    const ev = it.ev as { type?: string; message?: { content?: { type: string; text?: string; name?: string; input?: Record<string, unknown> }[] } };
    if (ev?.type !== "assistant") continue;
    for (const c of ev.message?.content ?? []) {
      if (c.type === "text" && c.text) w.lastAnswer = c.text;
      if (c.type !== "tool_use") continue;
      const f = c.input?.file_path ?? c.input?.notebook_path;
      if (["Edit", "Write", "MultiEdit", "NotebookEdit"].includes(String(c.name))) add(w.edited, f, 30);
      else if (c.name === "Read") add(w.read, f, 30);
      else if (c.name === "Bash") add(w.commands, String(c.input?.command ?? "").split("\n")[0].slice(0, 200), 10);
    }
  }
  return w;
}

/** Saves what one AI did, then rewrites HANDOFF.md. */
export function recordWork(root: string, work: WorkLog): string {
  ensureDir(root);
  writeFileSync(join(dir(root), "work.json"), redact(JSON.stringify(work)));
  return writeHandoff(root);
}

/** A note an AI leaves for the next one (save_handoff). Newest 12 are kept. */
export function addNote(root: string, agent: string, text: string): string {
  ensureDir(root);
  const file = join(dir(root), "notes.json");
  const notes = readJson<Note[]>(file, []);
  notes.push({ agent: agent.slice(0, 40), ts: Date.now(), text: redact(text.slice(0, 4000)) });
  writeFileSync(file, JSON.stringify(notes.slice(-12)));
  return writeHandoff(root);
}

const rel = (root: string, p: string) => {
  const r = p.replace(/\\/g, "/");
  const base = root.replace(/\\/g, "/").replace(/\/$/, "") + "/";
  return r.toLowerCase().startsWith(base.toLowerCase()) ? r.slice(base.length) : r;
};
const when = (ms: number) => new Date(ms).toISOString().replace("T", " ").slice(0, 16) + " UTC";

let mapCache: { root: string; at: number; text: string; tokensAll: number } | null = null;
function projectMap(root: string) {
  if (!mapCache || mapCache.root !== root || Date.now() - mapCache.at > 60_000) {
    const m = buildCodeMap(root);
    mapCache = { root, at: Date.now(), text: m.text, tokensAll: m.tokensAll };
  }
  return mapCache;
}

/** Builds the handoff text from the saved work, the notes, the active task and the project map. */
export function buildHandoff(root: string): { text: string; tokens: number; tokensProject: number } {
  const work = readJson<WorkLog | null>(join(dir(root), "work.json"), null);
  const notes = readJson<Note[]>(join(dir(root), "notes.json"), []);
  const task = listTasks(50).find((t) => t.status !== "done");
  const map = projectMap(root);
  const out: string[] = [
    "# Project handoff",
    "",
    "Written by Reins for every AI working here (Claude, Codex, Gemini, ...). Read this first instead of re-reading the whole project; open only the files you need.",
  ];
  if (task) {
    out.push("", "## Current goal", `- Goal: ${task.goal}`);
    if (task.scope.length) out.push(`- May change: ${task.scope.join(", ")}`);
    if (task.forbidden.length) out.push(`- Must never: ${task.forbidden.join(", ")}`);
    out.push(`- Status: ${task.status}${task.status === "locked" ? ` (${task.lock_reason ?? ""})` : ""}`);
  }
  if (work) {
    out.push("", `## Last work (${work.agent}, ${when(work.updated)})`);
    if (work.requests.length) out.push("What the user asked, oldest first:", ...work.requests.map((r) => `- ${r}`));
    if (work.edited.length) out.push(`Files changed: ${work.edited.map((f) => `\`${rel(root, f)}\``).join(", ")}`);
    if (work.read.length) out.push(`Files already read: ${work.read.map((f) => `\`${rel(root, f)}\``).join(", ")}`);
    if (work.commands.length) out.push("Commands run:", ...work.commands.map((c) => `- \`${c}\``));
    if (work.lastAnswer) out.push("", `Last answer from ${work.agent}:`, "", ...work.lastAnswer.slice(0, 2500).split("\n").map((l) => `> ${l}`));
  }
  if (notes.length) {
    out.push("", "## Notes left by the AIs (newest first)");
    for (const n of [...notes].reverse().slice(0, 8)) out.push(`- **${n.agent}**, ${when(n.ts)}: ${n.text.replace(/\n+/g, " ")}`);
  }
  const mapText = map.text.length > 8000 ? `${map.text.slice(0, 8000)}\n… (more: call code_map or list the folders)` : map.text;
  out.push("", "## Project map", "Files with their functions and classes and line numbers:", "", "```", mapText, "```", "");
  const text = redact(out.join("\n"));
  return { text, tokens: countTokens(text), tokensProject: map.tokensAll };
}

export function writeHandoff(root: string): string {
  ensureDir(root);
  const h = buildHandoff(root);
  writeFileSync(join(dir(root), "HANDOFF.md"), h.text);
  return h.text;
}

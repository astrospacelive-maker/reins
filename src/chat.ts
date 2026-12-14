// Chat mode: runs Claude Code headless (stream-json in and out) and streams its events
// to the studio, which draws them as a conversation instead of a terminal.
// Every tool call goes through Reins first (supervisor rules), then through the user
// (Allow / Deny in the chat) unless it is read-only or the user chose automatic edits.
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { WebSocket } from "ws";
import { HOME, logEvent } from "./db.js";
import { preToolVerdict } from "./hooks.js";
import { apiToken } from "./security.js";
import { askCheap, autoFallback, nextProvider, setAutoFallback } from "./router.js";
import { scanFiles } from "./scanner.js";
import { recordWork, workFromChat } from "./handoff.js";

export type ChatMode = "ask" | "auto" | "plan";
type Decision = { behavior: "allow"; updatedInput: Record<string, unknown> } | { behavior: "deny"; message: string };

interface Chat {
  id: string;
  ws: WebSocket;
  cwd: string;
  mode: ChatMode;
  model: string;
  effort: string;
  busy: boolean;
  restartAfterTurn: boolean;
  child: ChildProcess | null;
  sessionId: string | null;
  allowAlways: Set<string>;
  pending: Map<string, (d: "allow" | "deny" | "always") => void>;
  mcpConfig: string;
  log: HistoryItem[];
  title: string;
  created: number;
  saveTimer: NodeJS.Timeout | null;
  /** Claude's usage limit was reached and the user let a free model answer meanwhile. */
  fallback: boolean;
  limitUntil: number; // 0 = unknown
  lastPrompt: string | null;
}

// ---------------------------------------------------------------- history
// Each conversation is kept in ~/.reins/chats/<session id>.json (private to this user), so it can be
// read again and continued with --resume. Long tool output is shortened before it is stored.
type HistoryItem = { t: "user"; text: string; images: number; ts: number } | { t: "ev"; ev: unknown } | { t: "supervisor"; tool: string; reason: string };
export interface ChatRecord { id: string; title: string; cwd: string; created: number; updated: number; model: string; items: HistoryItem[] }
const CHATS_DIR = () => join(HOME, "chats");
const okId = (id: string) => /^[\w-]{8,64}$/.test(id);
const shorten = (v: unknown): unknown => {
  if (typeof v === "string") return v.length > 4000 ? `${v.slice(0, 4000)}\n… (${v.length - 4000} more characters)` : v;
  if (Array.isArray(v)) return v.map(shorten);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (o.type === "image") return { type: "image", omitted: true };
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, shorten(x)]));
  }
  return v;
};
export function listChats(cwd?: string): Omit<ChatRecord, "items">[] {
  if (!existsSync(CHATS_DIR())) return [];
  const out: Omit<ChatRecord, "items">[] = [];
  for (const f of readdirSync(CHATS_DIR())) {
    if (!f.endsWith(".json")) continue;
    try {
      const r = JSON.parse(readFileSync(join(CHATS_DIR(), f), "utf8")) as ChatRecord;
      if (!cwd || r.cwd === cwd) out.push({ id: r.id, title: r.title, cwd: r.cwd, created: r.created, updated: r.updated, model: r.model });
    } catch {
      /* a damaged file is skipped */
    }
  }
  return out.sort((a, b) => b.updated - a.updated);
}
export function readChat(id: string): ChatRecord | null {
  if (!okId(id)) return null;
  try {
    return JSON.parse(readFileSync(join(CHATS_DIR(), `${id}.json`), "utf8")) as ChatRecord;
  } catch {
    return null;
  }
}
/** Deletes every saved chat; returns how many. */
export function clearChats(): number {
  if (!existsSync(CHATS_DIR())) return 0;
  let n = 0;
  for (const f of readdirSync(CHATS_DIR())) if (/^[\w-]{8,64}\.json$/.test(f)) (rmSync(join(CHATS_DIR(), f), { force: true }), n++);
  return n;
}
export function deleteChat(id: string): boolean {
  if (!okId(id) || !existsSync(join(CHATS_DIR(), `${id}.json`))) return false;
  rmSync(join(CHATS_DIR(), `${id}.json`));
  return true;
}
function record(chat: Chat, item: HistoryItem) {
  chat.log.push(item);
  if (chat.log.length > 3000) chat.log.splice(0, chat.log.length - 3000);
  if (chat.saveTimer) clearTimeout(chat.saveTimer);
  chat.saveTimer = setTimeout(() => saveChat(chat), 800);
}
function saveChat(chat: Chat) {
  chat.saveTimer = null;
  if (!chat.sessionId || !okId(chat.sessionId) || !chat.log.some((x) => x.t === "user")) return;
  mkdirSync(CHATS_DIR(), { recursive: true });
  const rec: ChatRecord = { id: chat.sessionId, title: chat.title, cwd: chat.cwd, created: chat.created, updated: Date.now(), model: chat.model, items: chat.log };
  writeFileSync(join(CHATS_DIR(), `${chat.sessionId}.json`), JSON.stringify(rec), { mode: 0o600 });
}
const chats = new Map<string, Chat>();

// ---------------------------------------------------------------- usage limit -> free model
/**
 * Recognises Claude's "usage limit reached" answers and when the limit resets.
 * Seen forms: "Claude AI usage limit reached|1734567890", "5-hour limit reached ∙ resets 3pm",
 * "You've hit your limit · resets 3am (Europe/Paris)", "Rate limit exceeded", "credit balance is too low".
 */
export function limitInfo(text: string, now = Date.now()): { until: number } | null {
  if (!/usage limit|limit reached|hit your (usage |session |weekly )?limit|out of (extra )?usage|rate.?limit(ed)?\b|quota exceeded|credit balance is too low/i.test(text)) return null;
  const epoch = text.match(/\|(\d{10})\b/);
  if (epoch) return { until: Number(epoch[1]) * 1000 };
  const at = text.match(/resets?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (at) {
    let hr = Number(at[1]) % 12;
    if (!at[3] && Number(at[1]) >= 12) hr = Number(at[1]);
    if (at[3]?.toLowerCase() === "pm") hr += 12;
    const d = new Date(now);
    d.setHours(hr, Number(at[2] ?? 0), 0, 0);
    if (d.getTime() <= now) d.setDate(d.getDate() + 1);
    return { until: d.getTime() };
  }
  return { until: 0 };
}

const FREE_SYSTEM =
  "You are standing in for Claude Code in Reins Studio because the user's Claude usage limit was reached. " +
  "You cannot read, edit or create files and cannot run commands: answer from the conversation. When a change is needed, " +
  "give the exact code and the file it belongs in, so the user (or Claude later) can apply it. Be concise and accurate, " +
  "say so when you are not sure, and reply in the user's language.";

/** The conversation so far as plain user/assistant turns (text only), newest last, about 40k characters at most. */
function plainHistory(log: HistoryItem[]): { role: "user" | "assistant"; content: string }[] {
  const out: { role: "user" | "assistant"; content: string }[] = [];
  const push = (role: "user" | "assistant", text: string) => {
    if (!text.trim()) return;
    const last = out[out.length - 1];
    if (last?.role === role) last.content += `\n\n${text}`;
    else out.push({ role, content: text });
  };
  for (const it of log) {
    if (it.t === "user") push("user", it.text + (it.images ? `\n[${it.images} image(s) attached]` : ""));
    else if (it.t === "ev") {
      const ev = it.ev as { type?: string; message?: { content?: { type: string; text?: string }[] } };
      if (ev.type === "assistant") for (const c of ev.message?.content ?? []) if (c.type === "text" && c.text) push("assistant", c.text);
    }
  }
  let size = 0;
  let i = out.length;
  while (i > 0 && size + out[i - 1].content.length < 40_000 && out.length - i < 16) size += out[--i].content.length;
  const kept = out.slice(i);
  while (kept[0]?.role === "assistant") kept.shift();
  return kept;
}

/** Updates the project's shared handoff (.reins/HANDOFF.md) so another AI can continue from here. */
function saveHandoff(chat: Chat, agent = "Claude Code") {
  try {
    if (chat.log.some((x) => x.t === "user")) recordWork(chat.cwd, workFromChat(agent, chat.log as never));
  } catch {
    /* the handoff is a help, never a reason for the chat to fail */
  }
}

/** Claude said its limit is reached: ask the user, or switch at once if they chose "always". */
function onLimit(chat: Chat, until: number) {
  chat.busy = false;
  saveHandoff(chat);
  chat.limitUntil = until;
  const p = nextProvider();
  if (!p) return send(chat, { t: "limit", until, provider: null });
  if (autoFallback()) {
    chat.fallback = true;
    send(chat, { t: "fallback", on: true, provider: p, until, auto: true });
    if (chat.lastPrompt) void answerFree(chat, chat.lastPrompt);
  } else send(chat, { t: "limit", until, provider: p });
}

async function answerFree(chat: Chat, text: string) {
  chat.busy = true;
  send(chat, { t: "working" });
  const t0 = Date.now();
  const history = plainHistory(chat.log);
  if (history[history.length - 1]?.role === "user") history.pop(); // the message being answered
  const fail = (msg: string) => {
    const ev = { type: "result", subtype: "error", is_error: true, result: msg, reins_fallback: true };
    send(chat, { t: "ev", ev });
    record(chat, { t: "ev", ev });
  };
  try {
    if (scanFiles([{ path: "message.txt", text }]).findings.some((f) => f.rule === "leaked-secret")) return fail("Not sent to the free model: the message contains what looks like a secret key. Remove it and send again.");
    const a = await askCheap(text, { system: FREE_SYSTEM, history, maxTokens: 2048 });
    const via = { provider: a.provider, model: a.model };
    const ev1 = { type: "assistant", message: { role: "assistant", content: [{ type: "text", text: a.text }] }, reins_fallback: via };
    const ev2 = { type: "result", subtype: "success", is_error: false, result: a.text, total_cost_usd: 0, duration_ms: Date.now() - t0, usage: { input_tokens: a.tokensIn, output_tokens: a.tokensOut }, reins_fallback: via };
    for (const ev of [ev1, ev2]) (send(chat, { t: "ev", ev }), record(chat, { t: "ev", ev }));
    saveHandoff(chat, `free model ${a.model}`);
    logEvent({ kind: "cheap-model", source: "chat-fallback", tokensBefore: a.tokensIn + a.tokensOut, tokensAfter: 0, tokensSaved: a.tokensIn + a.tokensOut, detail: via });
  } catch (e) {
    fail(`Free model: ${(e as Error).message}`);
  } finally {
    chat.busy = false;
    if (chat.saveTimer) (clearTimeout(chat.saveTimer), saveChat(chat));
  }
}

const READ_ONLY = new Set(["Read", "Glob", "Grep", "LS", "TodoWrite", "WebSearch", "NotebookRead", "BashOutput", "ExitPlanMode"]);
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const okModel = (m: unknown): m is string => typeof m === "string" && /^[a-z][a-z0-9.\-[\]]{1,60}$/i.test(m);
const EDITS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);

/** Called by the chat's own MCP "approve" tool (Claude Code's --permission-prompt-tool). */
export async function requestApproval(chatId: string, tool: string, input: Record<string, unknown>): Promise<Decision> {
  const chat = chats.get(chatId);
  if (!chat) return { behavior: "deny", message: "The Reins chat that started this session is closed." };
  const reason = preToolVerdict(tool, input, chat.cwd);
  if (reason) {
    send(chat, { t: "supervisor", tool, input, reason });
    record(chat, { t: "supervisor", tool, reason });
    return { behavior: "deny", message: reason };
  }
  const allow: Decision = { behavior: "allow", updatedInput: input };
  if (READ_ONLY.has(tool) || tool.startsWith("mcp__reins")) return allow;
  if (chat.allowAlways.has(tool)) return allow;
  if (chat.mode === "auto" && EDITS.has(tool)) return allow;
  const id = randomUUID();
  send(chat, { t: "approve", id, tool, input });
  const d = await new Promise<"allow" | "deny" | "always">((res) => {
    chat.pending.set(id, res);
    setTimeout(() => chat.pending.has(id) && (chat.pending.delete(id), res("deny")), 10 * 60_000);
  });
  if (d === "always") chat.allowAlways.add(tool);
  return d === "deny" ? { behavior: "deny", message: "The user declined this action. Ask what they want instead." } : allow;
}

function send(chat: Chat, msg: unknown) {
  if (chat.ws.readyState === chat.ws.OPEN) chat.ws.send(JSON.stringify(msg));
}

/** The executable and fixed arguments; the user's words only ever go through stdin. */
function claudeCommand(chat: Chat): { file: string; args: string[]; shell: boolean } {
  const q = (s: string) => (process.platform === "win32" ? `"${s}"` : s);
  const args = [
    "-p",
    "--input-format", "stream-json",
    "--output-format", "stream-json",
    "--verbose",
    "--permission-mode", chat.mode === "plan" ? "plan" : "default",
    "--mcp-config", q(chat.mcpConfig),
    "--permission-prompt-tool", "mcp__reins_chat__approve",
  ];
  if (chat.model !== "default") args.push("--model", chat.model);
  if (EFFORTS.includes(chat.effort)) args.push("--effort", chat.effort);
  if (chat.sessionId && /^[\w-]{8,64}$/.test(chat.sessionId)) args.push("--resume", chat.sessionId);
  const stub = process.env.REINS_CLAUDE_BIN; // tests: a script that speaks the same protocol
  if (stub) return { file: process.execPath, args: [stub, ...args.map((a) => a.replace(/^"|"$/g, ""))], shell: false };
  // npm installs claude.cmd on Windows, which needs a shell; arguments above are fixed and quoted.
  // On Windows it is one command line (every part above is fixed or quoted), so Node has nothing to concatenate.
  if (process.platform === "win32") return { file: ["claude", ...args].join(" "), args: [], shell: true };
  return { file: "claude", args, shell: false };
}

/** Model, effort and plan mode are start-up flags: the next message starts Claude again and resumes the same conversation. */
function restartIdle(chat: Chat) {
  chat.restartAfterTurn = false;
  const old = chat.child;
  chat.child = null;
  old?.stdin?.end();
  setTimeout(() => old?.kill(), 5000);
}
function requestRestart(chat: Chat) {
  if (!chat.child) return;
  if (chat.busy) chat.restartAfterTurn = true;
  else restartIdle(chat);
}

function start(chat: Chat) {
  const cmd = claudeCommand(chat);
  const child = spawn(cmd.file, cmd.args, { cwd: chat.cwd, shell: cmd.shell, windowsHide: true, stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, TERM_PROGRAM: "reins" } });
  chat.child = child;
  let buf = "";
  let errTail = "";
  child.stdout?.on("data", (d: Buffer) => {
    buf += d.toString("utf8");
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let ev: Record<string, unknown>;
      try {
        ev = JSON.parse(line);
      } catch {
        continue;
      }
      if (ev.type === "system" && ev.subtype === "init" && typeof ev.session_id === "string") chat.sessionId = ev.session_id;
      if (ev.type === "result") {
        chat.busy = false;
        if (chat.restartAfterTurn) restartIdle(chat);
        logEvent({ kind: "ai-usage", source: "chat", detail: { cost: ev.total_cost_usd, turns: ev.num_turns, ms: ev.duration_ms } });
        if (ev.is_error && /log ?in|authenticat|api key|credential/i.test(String(ev.result ?? ""))) send(chat, { t: "auth" });
        const lim = ev.is_error ? limitInfo(String(ev.result ?? "")) : null;
        if (lim) {
          onLimit(chat, lim.until);
          continue; // shown as the limit question, not as an error
        }
        if (!ev.is_error) setTimeout(() => saveHandoff(chat), 0);
      }
      if (["system", "assistant", "user", "result"].includes(String(ev.type))) {
        send(chat, { t: "ev", ev });
        if (ev.type !== "system") record(chat, { t: "ev", ev: shorten(ev) });
        if (ev.type === "result" && chat.saveTimer) (clearTimeout(chat.saveTimer), saveChat(chat));
      }
    }
  });
  child.stderr?.on("data", (d: Buffer) => (errTail = (errTail + d.toString("utf8")).slice(-2000)));
  child.on("error", (e) => send(chat, { t: "exit", code: -1, err: (e as NodeJS.ErrnoException).code === "ENOENT" ? "notfound" : e.message }));
  child.on("exit", (code) => {
    if (chat.child !== child) return;
    chat.child = null;
    const notFound = /not recognized|not found|ENOENT/i.test(errTail);
    if (/log ?in|authenticat|api key/i.test(errTail)) send(chat, { t: "auth" });
    const lim = limitInfo(errTail);
    if (lim && code) return onLimit(chat, lim.until);
    send(chat, { t: "exit", code, err: notFound ? "notfound" : errTail.trim().slice(-600) });
  });
}

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
/** At most 5 images of up to 5 MB each; anything else is dropped. */
function chatImages(v: unknown) {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, 5)
    .filter((x) => x && IMAGE_TYPES.includes(x.media) && typeof x.data === "string" && x.data.length < 7_000_000 && /^[A-Za-z0-9+/=]+$/.test(x.data))
    .map((x) => ({ type: "image", source: { type: "base64", media_type: x.media as string, data: x.data as string } }));
}

/** One browser WebSocket = one chat. Messages: send, approval, interrupt, mode. */
export function attachChat(ws: WebSocket, cwd: string, opts: { mode?: string; resume?: string; model?: string; effort?: string; port: number }): void {
  const id = randomUUID();
  const dir = join(HOME, "chat");
  mkdirSync(dir, { recursive: true });
  const mcpConfig = join(dir, `${id}.json`);
  // The chat's own Reins MCP endpoint carries the API token; the file is private and removed on close.
  writeFileSync(
    mcpConfig,
    JSON.stringify({ mcpServers: { reins_chat: { type: "http", url: `http://127.0.0.1:${opts.port}/mcp?chat=${id}`, headers: { Authorization: `Bearer ${apiToken()}` } } } }),
    { mode: 0o600 },
  );
  const chat: Chat = {
    id,
    ws,
    cwd,
    mode: (["ask", "auto", "plan"] as const).find((m) => m === opts.mode) ?? "ask",
    model: okModel(opts.model) ? opts.model : "default",
    effort: EFFORTS.includes(opts.effort ?? "") ? opts.effort! : "",
    busy: false,
    restartAfterTurn: false,
    child: null,
    sessionId: opts.resume && /^[\w-]{8,64}$/.test(opts.resume) ? opts.resume : null,
    allowAlways: new Set(),
    pending: new Map(),
    mcpConfig,
    log: [],
    title: "New chat",
    created: Date.now(),
    saveTimer: null,
    fallback: false,
    limitUntil: 0,
    lastPrompt: null,
  };
  // Continuing a saved conversation: keep its history and title.
  const prev = chat.sessionId ? readChat(chat.sessionId) : null;
  if (prev) Object.assign(chat, { log: prev.items, title: prev.title, created: prev.created });
  chats.set(id, chat);
  send(chat, { t: "ready", mode: chat.mode, model: chat.model, effort: chat.effort });

  ws.on("message", (raw) => {
    let m: { t?: string; text?: unknown; images?: unknown; id?: unknown; decision?: unknown; mode?: unknown; model?: unknown; effort?: unknown };
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    const images = chatImages(m.images);
    if (m.t === "send" && typeof m.text === "string" && (m.text.trim() || images.length) && m.text.length < 200_000) {
      if (chat.fallback && chat.limitUntil && Date.now() >= chat.limitUntil) {
        chat.fallback = false;
        send(chat, { t: "fallback", on: false, reason: "reset" });
      }
      if (chat.fallback) {
        if (chat.title === "New chat") chat.title = m.text.trim().replace(/\s+/g, " ").slice(0, 80) || "Chat";
        record(chat, { t: "user", text: m.text.slice(0, 20000), images: images.length, ts: Date.now() });
        void answerFree(chat, m.text + (images.length ? "\n\n(The user attached images; you cannot see them. Say so if they matter.)" : ""));
        return;
      }
      chat.lastPrompt = m.text;
      if (!chat.child) start(chat);
      chat.busy = true;
      // Screenshots go to Claude as image blocks next to the text, exactly as the API expects them.
      if (chat.title === "New chat") chat.title = (m.text.trim() || "Screenshot").replace(/\s+/g, " ").slice(0, 80);
      record(chat, { t: "user", text: m.text.slice(0, 20000), images: images.length, ts: Date.now() });
      const content = images.length ? [...images, ...(m.text.trim() ? [{ type: "text", text: m.text }] : [])] : m.text;
      chat.child?.stdin?.write(JSON.stringify({ type: "user", message: { role: "user", content } }) + "\n");
    } else if (m.t === "approval" && typeof m.id === "string") {
      const r = chat.pending.get(m.id);
      if (r) (chat.pending.delete(m.id), r(m.decision === "allow" || m.decision === "always" ? m.decision : "deny"));
    } else if (m.t === "fallback" && typeof m.decision === "string") {
      if (m.decision === "once" || m.decision === "always") {
        const p = nextProvider();
        if (!p) return send(chat, { t: "limit", until: chat.limitUntil, provider: null });
        if (m.decision === "always") setAutoFallback(true);
        chat.fallback = true;
        send(chat, { t: "fallback", on: true, provider: p, until: chat.limitUntil, auto: m.decision === "always" });
        if (chat.lastPrompt) void answerFree(chat, chat.lastPrompt);
      } else if (m.decision === "off") {
        chat.fallback = false;
        send(chat, { t: "fallback", on: false, reason: "user" });
      }
    } else if (m.t === "interrupt") {
      for (const r of chat.pending.values()) r("deny");
      chat.pending.clear();
      chat.busy = false;
      chat.child?.kill();
    } else if (m.t === "mode" && typeof m.mode === "string" && ["ask", "auto", "plan"].includes(m.mode)) {
      const restart = m.mode === "plan" || chat.mode === "plan"; // plan mode is a start-up flag
      chat.mode = m.mode as ChatMode;
      if (restart) requestRestart(chat);
      send(chat, { t: "mode", mode: chat.mode });
    } else if (m.t === "settings") {
      if (okModel(m.model)) chat.model = m.model;
      if (typeof m.effort === "string" && (m.effort === "" || EFFORTS.includes(m.effort))) chat.effort = m.effort;
      requestRestart(chat);
      send(chat, { t: "settings", model: chat.model, effort: chat.effort });
    }
  });
  ws.on("close", () => {
    if (chat.saveTimer) (clearTimeout(chat.saveTimer), saveChat(chat));
    for (const r of chat.pending.values()) r("deny");
    chat.child?.kill();
    chats.delete(id);
    rmSync(mcpConfig, { force: true });
  });
}

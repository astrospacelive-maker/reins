// Chat mode: runs Claude Code headless (stream-json in and out) and streams its events
// to the studio, which draws them as a conversation instead of a terminal.
// Every tool call goes through Reins first (supervisor rules), then through the user
// (Allow / Deny in the chat) unless it is read-only or the user chose automatic edits.
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { WebSocket } from "ws";
import { HOME, logEvent } from "./db.js";
import { preToolVerdict } from "./hooks.js";
import { apiToken } from "./security.js";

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
}
const chats = new Map<string, Chat>();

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
      }
      if (["system", "assistant", "user", "result"].includes(String(ev.type))) send(chat, { t: "ev", ev });
    }
  });
  child.stderr?.on("data", (d: Buffer) => (errTail = (errTail + d.toString("utf8")).slice(-2000)));
  child.on("error", (e) => send(chat, { t: "exit", code: -1, err: (e as NodeJS.ErrnoException).code === "ENOENT" ? "notfound" : e.message }));
  child.on("exit", (code) => {
    if (chat.child !== child) return;
    chat.child = null;
    const notFound = /not recognized|not found|ENOENT/i.test(errTail);
    if (/log ?in|authenticat|api key/i.test(errTail)) send(chat, { t: "auth" });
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
  };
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
      if (!chat.child) start(chat);
      chat.busy = true;
      // Screenshots go to Claude as image blocks next to the text, exactly as the API expects them.
      const content = images.length ? [...images, ...(m.text.trim() ? [{ type: "text", text: m.text }] : [])] : m.text;
      chat.child?.stdin?.write(JSON.stringify({ type: "user", message: { role: "user", content } }) + "\n");
    } else if (m.t === "approval" && typeof m.id === "string") {
      const r = chat.pending.get(m.id);
      if (r) (chat.pending.delete(m.id), r(m.decision === "allow" || m.decision === "always" ? m.decision : "deny"));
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
    for (const r of chat.pending.values()) r("deny");
    chat.child?.kill();
    chats.delete(id);
    rmSync(mcpConfig, { force: true });
  });
}

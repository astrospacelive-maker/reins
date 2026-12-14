import { refine } from "./refine.js";
import { logEvent, getDb } from "./db.js";
import { activeLock, checkpoint, type Task } from "./supervisor.js";

/**
 * Claude Code hook handlers. They read the hook payload on stdin and print a
 * JSON decision on stdout. They never block on errors: a broken hook must not
 * stop the user's work, so any failure exits 0 with no output.
 */

async function stdinJson(): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(c as Buffer);
  const t = Buffer.concat(chunks).toString("utf8");
  return t ? JSON.parse(t) : {};
}

/** UserPromptSubmit: attach a structured brief of the user's prompt. */
export async function hookPrompt(): Promise<void> {
  const input = await stdinJson();
  const prompt = String(input.prompt ?? "");
  // Skip slash commands and short messages: a brief would only add tokens.
  if (!prompt || prompt.startsWith("/") || prompt.split(/\s+/).length < 12) return;
  const r = refine(prompt);
  logEvent({
    kind: "refine",
    source: "hook",
    tokensBefore: r.tokensBefore,
    tokensAfter: r.tokensAfter,
    tokensSaved: 0, // the brief is added, not substituted: no compression claimed
    detail: { lang: r.lang, domains: r.domains, clarity: r.clarity },
  });
  const ctx = `Reins brief of the user's message (structured; follow it, do not repeat it back):\n${r.brief}`;
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: ctx } }));
}

function latestActiveTask(): Task | undefined {
  const r = getDb()
    .prepare(`SELECT id FROM tasks WHERE status = 'active' AND updated > ? ORDER BY updated DESC LIMIT 1`)
    .get(Date.now() - 6 * 60 * 60_000) as { id: string } | undefined;
  return r ? ({ id: r.id } as Task) : undefined;
}

function deny(reason: string): void {
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } }),
  );
}

/** Supervisor verdict for one tool call: a reason to deny, or null to let it through. */
export function preToolVerdict(tool: string, ti: Record<string, unknown>, cwd: string): string | null {
  if (tool.startsWith("mcp__reins")) return null; // the agent must be able to acknowledge
  const lock = activeLock();
  if (lock) return `Reins: task ${lock.id} is locked (${lock.lock_reason}). Call the reins acknowledge_correction tool with the user's goal restated and a corrected plan.`;
  const task = latestActiveTask();
  if (!task) return null;
  const file = String(ti.file_path ?? ti.notebook_path ?? "");
  const relFile = file && cwd && file.startsWith(cwd) ? file.slice(cwd.length).replace(/^[\\/]+/, "") : file;
  const action = tool === "Bash" ? `Bash: ${String(ti.command ?? "").slice(0, 400)}` : `${tool} ${relFile}`;
  const v = checkpoint(task.id, action, relFile ? [relFile] : [], "hook");
  if (v.verdict === "strike" || v.verdict === "locked" || v.verdict === "redirect") return `Reins ${v.verdict}: ${v.reason} ${v.instruction}`;
  return null;
}

/** PreToolUse: refuse tools while a task is locked; check edits and commands against the active task. */
export async function hookPreTool(): Promise<void> {
  const input = await stdinJson();
  const reason = preToolVerdict(String(input.tool_name ?? ""), (input.tool_input ?? {}) as Record<string, unknown>, String(input.cwd ?? ""));
  if (reason) deny(reason);
}

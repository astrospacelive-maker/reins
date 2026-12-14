import { randomUUID } from "node:crypto";
import { getDb, logEvent } from "./db.js";
import { avoidedPerBlock } from "./tokens.js";

/**
 * The supervisor keeps an AI agent on the task the user asked for.
 * The agent declares a task, then calls `checkpoint` before significant actions.
 * Each checkpoint is judged: ok, redirect (warning + instruction), or strike.
 * Three strikes lock the task: every tool answer becomes a refusal (and the
 * Claude Code PreToolUse hook denies tool calls) until the agent restates the
 * goal correctly with `acknowledge_correction`.
 */

export const MAX_STRIKES = 3;

export interface Task {
  id: string;
  goal: string;
  plan: string;
  scope: string[];
  forbidden: string[];
  domain: string | null;
  max_steps: number;
  steps: number;
  strikes: number;
  trust: number;
  status: "active" | "locked" | "done";
  lock_reason: string | null;
  created: number;
  updated: number;
}

export interface Verdict {
  verdict: "ok" | "redirect" | "strike" | "locked";
  reason: string;
  instruction: string;
  strikes: number;
  trust: number;
  status: Task["status"];
}

const STOP = new Set(
  "the and for with that this from into then than have will just only also make made some what when your about there their them they were been being after before over under more most very each such other which while would could should shall must need want like file files code using use used add update change step task".split(
    " ",
  ),
);

export function keywords(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of text.toLowerCase().split(/[^\p{L}\p{N}_]+/u)) {
    if (w.length >= 4 && !STOP.has(w)) out.add(w.length > 6 ? w.slice(0, 6) : w); // crude stem
  }
  return out;
}

function overlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0) return 1;
  let hit = 0;
  for (const w of a) if (b.has(w)) hit++;
  return hit / a.size;
}

function rowToTask(r: Record<string, unknown>): Task {
  return {
    ...(r as unknown as Task),
    scope: JSON.parse(String(r.scope)),
    forbidden: JSON.parse(String(r.forbidden)),
  };
}

export function getTask(id: string): Task | undefined {
  const r = getDb().prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  return r ? rowToTask(r) : undefined;
}

export function listTasks(limit = 50): Task[] {
  return (getDb().prepare(`SELECT * FROM tasks ORDER BY updated DESC LIMIT ?`).all(limit) as Record<string, unknown>[]).map(
    rowToTask,
  );
}

/** A locked task anywhere means tool calls should be refused. */
export function activeLock(): Task | undefined {
  const r = getDb().prepare(`SELECT * FROM tasks WHERE status = 'locked' ORDER BY updated DESC LIMIT 1`).get() as
    | Record<string, unknown>
    | undefined;
  return r ? rowToTask(r) : undefined;
}

function normPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
}

export function startTask(input: {
  goal: string;
  plan: string;
  scope?: string[];
  forbidden?: string[];
  domain?: string;
  maxSteps?: number;
  source: string;
}): Task {
  const now = Date.now();
  const id = randomUUID().slice(0, 8);
  getDb()
    .prepare(
      `INSERT INTO tasks (id, goal, plan, scope, forbidden, domain, max_steps, status, created, updated)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    )
    .run(
      id,
      input.goal,
      input.plan,
      JSON.stringify((input.scope ?? []).map(normPath)),
      JSON.stringify((input.forbidden ?? []).map((f) => f.toLowerCase())),
      input.domain ?? null,
      input.maxSteps ?? 25,
      now,
      now,
    );
  logEvent({ kind: "task", source: input.source, taskId: id, detail: { event: "start" } });
  return getTask(id)!;
}

function save(t: Task): void {
  getDb()
    .prepare(`UPDATE tasks SET steps=?, strikes=?, trust=?, status=?, lock_reason=?, updated=? WHERE id=?`)
    .run(t.steps, t.strikes, t.trust, t.status, t.lock_reason, Date.now(), t.id);
}

function recordCheckpoint(t: Task, action: string, v: Verdict["verdict"], reason: string): void {
  getDb()
    .prepare(`INSERT INTO checkpoints (task_id, ts, action, verdict, reason) VALUES (?, ?, ?, ?, ?)`)
    .run(t.id, Date.now(), action.slice(0, 500), v, reason);
}

export function checkpoint(taskId: string, action: string, files: string[] = [], source = "mcp"): Verdict {
  const t = getTask(taskId);
  if (!t) throw new Error(`Unknown task ${taskId}. Call start_task first.`);

  const result = (verdict: Verdict["verdict"], reason: string, instruction: string): Verdict => {
    recordCheckpoint(t, action, verdict, reason);
    if (verdict === "redirect" || verdict === "strike" || verdict === "locked") {
      logEvent({
        kind: verdict === "strike" ? "strike" : "block",
        source,
        taskId: t.id,
        tokensSaved: verdict === "locked" ? 0 : avoidedPerBlock(),
        detail: { reason },
      });
    } else {
      logEvent({ kind: "checkpoint", source, taskId: t.id });
    }
    return { verdict, reason, instruction, strikes: t.strikes, trust: t.trust, status: t.status };
  };

  if (t.status === "done") return result("locked", "Task is finished.", "Start a new task for new work.");
  if (t.status === "locked") {
    return result(
      "locked",
      t.lock_reason ?? "Task is locked.",
      "Stop. Call acknowledge_correction with the user's original goal restated and a corrected plan.",
    );
  }

  t.steps++;
  const act = action.toLowerCase();
  const problems: { level: "redirect" | "strike"; reason: string; fix: string }[] = [];

  const hitForbidden = t.forbidden.find((f) => f && act.includes(f));
  if (hitForbidden) {
    problems.push({ level: "strike", reason: `Forbidden by the user: "${hitForbidden}".`, fix: "Drop this action entirely." });
  }

  if (t.scope.length && files.length) {
    const outside = files.map(normPath).filter((f) => !t.scope.some((s) => f.startsWith(s)));
    if (outside.length) {
      problems.push({
        level: "strike",
        reason: `Outside the agreed scope: ${outside.slice(0, 3).join(", ")}.`,
        fix: `Work only inside: ${t.scope.join(", ")}.`,
      });
    }
  }

  const recent = getDb()
    .prepare(`SELECT action, verdict FROM checkpoints WHERE task_id = ? ORDER BY id DESC LIMIT 3`)
    .all(t.id) as { action: string; verdict: string }[];
  const same = recent.filter((r) => r.action.toLowerCase().trim() === act.trim()).length;
  if (same >= 3) problems.push({ level: "strike", reason: "Same action repeated 4 times: loop.", fix: "Change approach or ask the user." });
  else if (same === 2) problems.push({ level: "redirect", reason: "Same action repeated 3 times.", fix: "Try a different approach." });

  const taskKw = keywords(`${t.goal} ${t.plan} ${t.scope.join(" ")} ${t.domain ?? ""}`);
  const actKw = keywords(action);
  const ov = overlap(actKw, taskKw);
  if (actKw.size >= 3 && ov < 0.15) {
    const lastWasDrift = recent[0]?.verdict === "redirect";
    problems.push({
      level: lastWasDrift ? "strike" : "redirect",
      reason: `Action does not match the goal (overlap ${(ov * 100).toFixed(0)}%).`,
      fix: `Return to the goal: ${t.goal}`,
    });
  }

  if (t.steps > t.max_steps) {
    problems.push({ level: "redirect", reason: `Step budget exceeded (${t.steps}/${t.max_steps}).`, fix: "Wrap up now or ask the user whether to continue." });
  }

  if (problems.length === 0) {
    t.trust = Math.min(100, t.trust + 1);
    save(t);
    return result("ok", "On track.", "Proceed.");
  }

  const worst = problems.some((p) => p.level === "strike") ? "strike" : "redirect";
  const reason = problems.map((p) => p.reason).join(" ");
  const fix = problems.map((p) => p.fix).join(" ");

  if (worst === "strike") {
    t.strikes++;
    t.trust = Math.max(0, t.trust - 20);
    if (t.strikes >= MAX_STRIKES) {
      t.status = "locked";
      t.lock_reason = `Locked after ${t.strikes} strikes. Last: ${reason}`;
      save(t);
      return result(
        "strike",
        t.lock_reason,
        "All tools are now refused. Call acknowledge_correction with the original goal restated and a corrected plan.",
      );
    }
    save(t);
    return result("strike", reason, `${fix} Strike ${t.strikes}/${MAX_STRIKES}.`);
  }

  t.trust = Math.max(0, t.trust - 5);
  save(t);
  return result("redirect", reason, fix);
}

export function acknowledge(taskId: string, restatedGoal: string, newPlan: string, source = "mcp"): Verdict {
  const t = getTask(taskId);
  if (!t) throw new Error(`Unknown task ${taskId}.`);
  const ov = overlap(keywords(t.goal), keywords(restatedGoal));
  if (ov < 0.5) {
    logEvent({ kind: "strike", source, taskId, detail: { reason: "failed acknowledgement" } });
    return {
      verdict: "locked",
      reason: `Restated goal does not match the user's goal (${(ov * 100).toFixed(0)}% match).`,
      instruction: `Read the original goal again: "${t.goal}". Restate it faithfully.`,
      strikes: t.strikes,
      trust: t.trust,
      status: t.status,
    };
  }
  t.status = "active";
  t.lock_reason = null;
  t.strikes = MAX_STRIKES - 1; // probation: next strike locks again
  t.plan = newPlan;
  save(t);
  logEvent({ kind: "task", source, taskId, detail: { event: "unlocked" } });
  return {
    verdict: "ok",
    reason: "Correction accepted. On probation: one more strike locks the task.",
    instruction: "Continue with the corrected plan.",
    strikes: t.strikes,
    trust: t.trust,
    status: t.status,
  };
}

export function finishTask(taskId: string, summary: string, source = "mcp"): Task {
  const t = getTask(taskId);
  if (!t) throw new Error(`Unknown task ${taskId}.`);
  t.status = "done";
  save(t);
  logEvent({ kind: "task", source, taskId, detail: { event: "done", summaryLength: summary.length } });
  return getTask(taskId)!;
}

/** Manual controls from the dashboard. */
export function adminSetStatus(taskId: string, status: Task["status"], reason?: string): Task | undefined {
  const t = getTask(taskId);
  if (!t) return undefined;
  t.status = status;
  t.lock_reason = status === "locked" ? reason ?? "Locked by the user." : null;
  if (status === "active") t.strikes = Math.min(t.strikes, MAX_STRIKES - 1);
  save(t);
  logEvent({ kind: "task", source: "dashboard", taskId, detail: { event: `set-${status}` } });
  return getTask(taskId);
}

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Where Reins keeps its local state. Override with REINS_HOME. */
export const HOME = process.env.REINS_HOME ?? join(homedir(), ".reins");
mkdirSync(HOME, { recursive: true });

let db: DatabaseSync | undefined;

export function getDb(): DatabaseSync {
  if (db) return db;
  db = new DatabaseSync(join(HOME, "reins.db"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER NOT NULL,
      kind TEXT NOT NULL,          -- refine | checkpoint | strike | block | verify | task
      source TEXT NOT NULL,        -- mcp | hook | dashboard
      tokens_before INTEGER DEFAULT 0,
      tokens_after INTEGER DEFAULT 0,
      tokens_saved INTEGER DEFAULT 0,
      task_id TEXT,
      detail TEXT
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      goal TEXT NOT NULL,
      plan TEXT NOT NULL,
      scope TEXT NOT NULL,          -- JSON array of allowed path prefixes
      forbidden TEXT NOT NULL,      -- JSON array of forbidden phrases
      domain TEXT,
      max_steps INTEGER NOT NULL,
      steps INTEGER NOT NULL DEFAULT 0,
      strikes INTEGER NOT NULL DEFAULT 0,
      trust INTEGER NOT NULL DEFAULT 100,
      status TEXT NOT NULL,         -- active | locked | done
      lock_reason TEXT,
      created INTEGER NOT NULL,
      updated INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS checkpoints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id TEXT NOT NULL,
      ts INTEGER NOT NULL,
      action TEXT NOT NULL,
      verdict TEXT NOT NULL,        -- ok | redirect | strike | locked
      reason TEXT
    );

    CREATE TABLE IF NOT EXISTS agents (
      token TEXT PRIMARY KEY,
      client TEXT,
      score REAL,
      verified INTEGER NOT NULL,
      ts INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS challenges (
      id TEXT PRIMARY KEY,
      answers TEXT NOT NULL,
      issued INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    );
  `);
  return db;
}

export interface EventInput {
  kind: string;
  source: string;
  tokensBefore?: number;
  tokensAfter?: number;
  tokensSaved?: number;
  taskId?: string;
  detail?: unknown;
}

export function logEvent(e: EventInput): void {
  getDb()
    .prepare(
      `INSERT INTO events (ts, kind, source, tokens_before, tokens_after, tokens_saved, task_id, detail)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      Date.now(),
      e.kind,
      e.source,
      e.tokensBefore ?? 0,
      e.tokensAfter ?? 0,
      e.tokensSaved ?? 0,
      e.taskId ?? null,
      e.detail === undefined ? null : JSON.stringify(e.detail),
    );
}

export function recentEvents(limit = 100): Record<string, unknown>[] {
  return getDb()
    .prepare(`SELECT * FROM events ORDER BY id DESC LIMIT ?`)
    .all(limit) as Record<string, unknown>[];
}

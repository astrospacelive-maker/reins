import { getDb } from "./db.js";
import { pricePerMillion } from "./tokens.js";

export interface Savings {
  refines: number;
  promptTokensBefore: number;
  promptTokensAfter: number;
  compressionSaved: number;
  blockedActions: number;
  strikes: number;
  avoidedTokens: number;
  totalSaved: number;
  usdSaved: number;
  pricePerMillion: number;
  tasks: { active: number; locked: number; done: number };
  agentsVerified: number;
}

/**
 * Two kinds of saving, reported separately so nothing is overstated:
 *  - compressionSaved: measured. Tokens removed from prompts by refine_prompt.
 *  - avoidedTokens: estimated. Off-track actions that were stopped, times
 *    REINS_AVOIDED_PER_BLOCK (default 1500), plus lean reading: a code map
 *    (capped at 4000 per call) and the unread part of files read by line range.
 */
export function savings(): Savings {
  const db = getDb();
  const r = db
    .prepare(
      `SELECT
        SUM(kind='refine') AS refines,
        COALESCE(SUM(CASE WHEN kind='refine' THEN tokens_before END),0) AS tb,
        COALESCE(SUM(CASE WHEN kind='refine' THEN tokens_after END),0) AS ta,
        COALESCE(SUM(CASE WHEN kind='refine' THEN tokens_saved END),0) AS cs,
        SUM(kind IN ('block','strike')) AS blocked,
        COALESCE(SUM(CASE WHEN kind IN ('codemap','partial-read','cheap-model','handoff') THEN tokens_saved END),0) AS lean,
        SUM(kind='strike') AS strikes,
        COALESCE(SUM(CASE WHEN kind IN ('block','strike') THEN tokens_saved END),0) AS avoided
       FROM events`,
    )
    .get() as Record<string, number | null>;
  const t = db
    .prepare(`SELECT SUM(status='active') a, SUM(status='locked') l, SUM(status='done') d FROM tasks`)
    .get() as Record<string, number | null>;
  const v = db.prepare(`SELECT COUNT(*) n FROM agents WHERE verified = 1`).get() as { n: number };
  const compressionSaved = Number(r.cs ?? 0);
  // Lean reading (code_map, read_lines) and jobs sent to free models count as estimated, next to stopped actions.
  const avoided = Number(r.avoided ?? 0) + Number(r.lean ?? 0);
  const total = compressionSaved + avoided;
  const price = pricePerMillion();
  return {
    refines: Number(r.refines ?? 0),
    promptTokensBefore: Number(r.tb ?? 0),
    promptTokensAfter: Number(r.ta ?? 0),
    compressionSaved,
    blockedActions: Number(r.blocked ?? 0),
    strikes: Number(r.strikes ?? 0),
    avoidedTokens: avoided,
    totalSaved: total,
    usdSaved: Math.round((total / 1_000_000) * price * 10000) / 10000,
    pricePerMillion: price,
    tasks: { active: Number(t.a ?? 0), locked: Number(t.l ?? 0), done: Number(t.d ?? 0) },
    agentsVerified: v.n,
  };
}

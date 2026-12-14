import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { getDb, logEvent } from "./db.js";

/**
 * Proof-of-agent: a reverse CAPTCHA. Humans prove they are human; here a
 * connecting client proves it is an automated AI agent. The challenge is a
 * batch of small text tasks that must all be answered, in a strict JSON array,
 * within a short time window. Trivial for a model, impractical by hand.
 *
 * This is a speed-and-format filter, not cryptographic proof: a script written
 * for this exact challenge could pass. It stops casual manual use of agent-only
 * tools and records which clients verified.
 */

export const CHALLENGE_ITEMS = 20;
export const TIME_LIMIT_MS = 90_000;
export const PASS_RATIO = 0.9;

const WORDS = [
  "river", "planet", "garden", "silver", "rocket", "window", "orange", "candle", "bridge", "forest",
  "marble", "pencil", "summer", "violet", "anchor", "harbor", "copper", "lemon", "falcon", "meadow",
];

function pick<T>(a: T[]): T {
  return a[randomInt(a.length)];
}

function makeItem(): { q: string; a: string } {
  switch (randomInt(6)) {
    case 0: {
      const w = pick(WORDS);
      return { q: `Reverse the letters of "${w}".`, a: [...w].reverse().join("") };
    }
    case 1: {
      const w = pick(WORDS);
      return { q: `Write "${w}" in uppercase.`, a: w.toUpperCase() };
    }
    case 2: {
      const x = randomInt(10, 999), y = randomInt(10, 999);
      return { q: `What is ${x} + ${y}?`, a: String(x + y) };
    }
    case 3: {
      const c = String.fromCharCode(97 + randomInt(25));
      return { q: `Which letter comes right after "${c}" in the English alphabet?`, a: String.fromCharCode(c.charCodeAt(0) + 1) };
    }
    case 4: {
      const w = pick(WORDS);
      return { q: `How many letters are in "${w}"?`, a: String(w.length) };
    }
    default: {
      const w = pick(WORDS);
      return { q: `What is the last letter of "${w}"?`, a: w[w.length - 1] };
    }
  }
}

export function issueChallenge(): { challenge_id: string; instructions: string; items: string[]; expires_in_seconds: number } {
  const items = Array.from({ length: CHALLENGE_ITEMS }, makeItem);
  const id = randomUUID();
  getDb()
    .prepare(`INSERT INTO challenges (id, answers, issued) VALUES (?, ?, ?)`)
    .run(id, JSON.stringify(items.map((i) => i.a)), Date.now());
  return {
    challenge_id: id,
    instructions: `Answer all ${CHALLENGE_ITEMS} items in order. Submit with verify_agent_submit as an array of ${CHALLENGE_ITEMS} short strings. One attempt; it expires in ${TIME_LIMIT_MS / 1000} seconds.`,
    items: items.map((i, n) => `${n + 1}. ${i.q}`),
    expires_in_seconds: TIME_LIMIT_MS / 1000,
  };
}

function norm(s: string): string {
  return String(s).trim().replace(/^["'`]|["'`.]$/g, "").toLowerCase();
}

export function submitChallenge(
  id: string,
  answers: string[],
  client = "unknown",
): { verified: boolean; score: number; reason: string; agent_token?: string } {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM challenges WHERE id = ?`).get(id) as
    | { answers: string; issued: number; used: number }
    | undefined;
  if (!row) return { verified: false, score: 0, reason: "Unknown challenge." };
  if (row.used) return { verified: false, score: 0, reason: "Challenge already used. Request a new one." };
  db.prepare(`UPDATE challenges SET used = 1 WHERE id = ?`).run(id);

  const elapsed = Date.now() - row.issued;
  if (elapsed > TIME_LIMIT_MS) return { verified: false, score: 0, reason: `Too slow (${Math.round(elapsed / 1000)}s).` };

  const expected = JSON.parse(row.answers) as string[];
  let correct = 0;
  expected.forEach((e, i) => {
    if (answers[i] !== undefined && norm(answers[i]) === norm(e)) correct++;
  });
  const score = correct / expected.length;
  const verified = score >= PASS_RATIO;
  const token = verified ? randomBytes(24).toString("hex") : undefined;
  db.prepare(`INSERT INTO agents (token, client, score, verified, ts) VALUES (?, ?, ?, ?, ?)`).run(
    token ?? `failed-${id}`,
    client.slice(0, 80),
    score,
    verified ? 1 : 0,
    Date.now(),
  );
  logEvent({ kind: "verify", source: "mcp", detail: { verified, score, client: client.slice(0, 80) } });
  return {
    verified,
    score,
    reason: verified ? `Verified as an AI agent (${correct}/${expected.length} in ${Math.round(elapsed / 1000)}s).` : `Only ${correct}/${expected.length} correct.`,
    agent_token: token,
  };
}

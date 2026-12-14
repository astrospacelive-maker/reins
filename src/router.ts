// Free and cheap model router. The idea follows FreeLLMAPI: keep several OpenAI-compatible providers
// (most have a free tier), try them in order, and move on when one is rate limited or down.
// Simple jobs (summaries, short rewrites, classification) go here instead of the main paid model.
//
// Safety: keys live only in ~/.reins/providers.json (mode 0600) and are never sent back to the
// browser; a provider address must be https, or http on this computer only (Ollama, LM Studio).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HOME } from "./db.js";
import { countTokens } from "./tokens.js";

export interface Provider { id: string; name: string; baseUrl: string; model: string; apiKey?: string; enabled: boolean }
interface Store { providers: Provider[]; searchKey?: string; autoFallback?: boolean }

/**
 * Known providers with a free tier, strongest first. `strength` keeps the fallback order "strongest
 * first" when providers are added; free plans and model names change often, so the settings page
 * can ask each provider for its current model list.
 */
export const PRESETS: (Omit<Provider, "apiKey" | "enabled"> & { strength: number })[] = [
  { id: "gemini", name: "Google Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-flash-latest", strength: 100 },
  { id: "groq", name: "Groq", baseUrl: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b", strength: 80 },
  { id: "cerebras", name: "Cerebras", baseUrl: "https://api.cerebras.ai/v1", model: "gpt-oss-120b", strength: 78 },
  { id: "openrouter", name: "OpenRouter (free models)", baseUrl: "https://openrouter.ai/api/v1", model: "openai/gpt-oss-120b:free", strength: 70 },
  { id: "ollama", name: "Ollama (this computer)", baseUrl: "http://127.0.0.1:11434/v1", model: "llama3.2", strength: 20 },
];
/** Unknown (custom) providers sit between the cloud ones and a local model. */
const strengthOf = (id: string) => PRESETS.find((p) => p.id === id)?.strength ?? 50;

const file = () => join(HOME, "providers.json");

function load(): Store {
  try {
    if (existsSync(file())) {
      const s = JSON.parse(readFileSync(file(), "utf8")) as Store;
      return { providers: Array.isArray(s.providers) ? s.providers : [], searchKey: s.searchKey, autoFallback: s.autoFallback === true };
    }
  } catch {
    /* a broken file is treated as empty */
  }
  return { providers: [] };
}

function save(s: Store) {
  writeFileSync(file(), JSON.stringify(s, null, 2), { encoding: "utf8", mode: 0o600 });
}

/** https anywhere, plain http only to this computer. */
export function checkBaseUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("The provider address is not a valid URL");
  }
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) throw new Error("Provider addresses must use https (plain http only for this computer)");
  if (u.username || u.password) throw new Error("Put the key in the key field, not in the address");
  return u.href.replace(/\/+$/, "");
}

const mask = (k?: string) => (k ? `${k.slice(0, 3)}…${k.slice(-4)}` : "");

/** For the settings page: keys are masked. */
export function listProviders() {
  const s = load();
  return {
    providers: s.providers.map((p) => ({ ...p, apiKey: undefined, hasKey: !!p.apiKey, keyHint: mask(p.apiKey), cooldownUntil: cooldown.get(p.id) ?? 0 })),
    presets: PRESETS,
    hasSearchKey: !!(s.searchKey || process.env.REINS_BRAVE_KEY),
    autoFallback: s.autoFallback === true,
  };
}

/** Adds or updates one provider. An empty apiKey keeps the saved one. */
export function saveProvider(input: Partial<Provider>): void {
  const id = String(input.id ?? "").trim();
  if (!/^[a-z0-9-]{2,30}$/.test(id)) throw new Error("id: 2-30 chars, a-z 0-9 -");
  const s = load();
  const old = s.providers.find((p) => p.id === id);
  const preset = PRESETS.find((p) => p.id === id);
  const next: Provider = {
    id,
    name: String(input.name ?? old?.name ?? preset?.name ?? id).slice(0, 60),
    baseUrl: checkBaseUrl(String(input.baseUrl ?? old?.baseUrl ?? preset?.baseUrl ?? "")),
    model: String(input.model ?? old?.model ?? preset?.model ?? "").slice(0, 120),
    apiKey: input.apiKey ? String(input.apiKey).trim().slice(0, 400) : old?.apiKey,
    enabled: input.enabled ?? old?.enabled ?? true,
  };
  if (!next.model) throw new Error("model is required");
  if (old) s.providers = s.providers.map((p) => (p.id === id ? next : p));
  else {
    // a new provider goes where its strength puts it: the strongest is tried first
    const at = s.providers.findIndex((p) => strengthOf(p.id) < strengthOf(id));
    s.providers.splice(at < 0 ? s.providers.length : at, 0, next);
  }
  save(s);
}

export function removeProvider(id: string): void {
  const s = load();
  s.providers = s.providers.filter((p) => p.id !== id);
  save(s);
}

/** Moves a provider up or down in the fallback order. */
export function moveProvider(id: string, dir: -1 | 1): void {
  const s = load();
  const i = s.providers.findIndex((p) => p.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= s.providers.length) return;
  [s.providers[i], s.providers[j]] = [s.providers[j], s.providers[i]];
  save(s);
}

/** Puts the list back in "strongest first" order. */
export function sortByStrength(): void {
  const s = load();
  s.providers = s.providers.map((p, i) => ({ p, i })).sort((a, b) => strengthOf(b.p.id) - strengthOf(a.p.id) || a.i - b.i).map((x) => x.p);
  save(s);
}

/** Asks a provider which models it serves now (OpenAI-compatible GET /models). */
export async function listModels(input: { id?: string; baseUrl?: string; apiKey?: string }): Promise<string[]> {
  const saved = input.id ? load().providers.find((p) => p.id === input.id) : undefined;
  const preset = PRESETS.find((p) => p.id === input.id);
  const base = checkBaseUrl(String(input.baseUrl || saved?.baseUrl || preset?.baseUrl || ""));
  const key = input.apiKey || saved?.apiKey;
  const res = await fetch(`${base}/models`, { headers: key ? { Authorization: `Bearer ${key}` } : {}, redirect: "error", signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`The provider answered ${res.status}${res.status === 401 || res.status === 403 ? " (check the key)" : ""}`);
  const j = (await res.json()) as { data?: { id?: unknown }[]; models?: { name?: unknown; id?: unknown }[] };
  const ids = (j.data ?? j.models ?? []).map((m) => String((m as { id?: unknown }).id ?? (m as { name?: unknown }).name ?? "").replace(/^models\//, "")).filter((x) => x && x.length < 120);
  return [...new Set(ids)].sort().slice(0, 500);
}

export function setSearchKey(key: string): void {
  const s = load();
  s.searchKey = key.trim().slice(0, 200) || undefined;
  save(s);
}

/** "Always allow": when Claude's limit is reached, chats switch to a free model without asking. */
export function setAutoFallback(on: boolean): void {
  const s = load();
  s.autoFallback = on;
  save(s);
}
export const autoFallback = (): boolean => load().autoFallback === true;

/** The provider a fallback would use first: the first one switched on and not resting. */
export function nextProvider(): { id: string; name: string; model: string } | null {
  const now = Date.now();
  const p = load().providers.find((x) => x.enabled && (cooldown.get(x.id) ?? 0) <= now);
  return p ? { id: p.id, name: p.name, model: p.model } : null;
}

export const searchKey = (): string | undefined => process.env.REINS_BRAVE_KEY || load().searchKey;

// provider id -> time until which it is skipped (rate limited or failing)
const cooldown = new Map<string, number>();

export interface CheapAnswer { text: string; provider: string; model: string; tokensIn: number; tokensOut: number; tried: string[] }

async function callOne(p: Provider, messages: { role: string; content: string }[], maxTokens: number): Promise<{ text: string; usage?: { prompt_tokens?: number; completion_tokens?: number } }> {
  const res = await fetch(`${checkBaseUrl(p.baseUrl)}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(p.apiKey ? { Authorization: `Bearer ${p.apiKey}` } : {}) },
    body: JSON.stringify({ model: p.model, messages, max_tokens: maxTokens, temperature: 0.2 }),
    redirect: "error",
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    const err = new Error(`${p.name} answered ${res.status}`) as Error & { status: number; retryAfter: number };
    err.status = res.status;
    err.retryAfter = Number(res.headers.get("retry-after")) || 0;
    throw err;
  }
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const text = j.choices?.[0]?.message?.content;
  if (typeof text !== "string") throw new Error(`${p.name} sent an answer without text`);
  return { text, usage: j.usage };
}

/** Tries each enabled provider in order. Rate limits and outages put a provider aside for a while. */
export async function askCheap(prompt: string, opts: { system?: string; maxTokens?: number; history?: { role: "user" | "assistant"; content: string }[] } = {}): Promise<CheapAnswer> {
  const list = load().providers.filter((p) => p.enabled);
  if (!list.length) throw new Error("No free model is set up. Add a provider key in Reins: Settings > Free models.");
  const messages = [...(opts.system ? [{ role: "system", content: opts.system }] : []), ...(opts.history ?? []), { role: "user", content: prompt }];
  const tried: string[] = [];
  const now = Date.now();
  for (const p of list) {
    if ((cooldown.get(p.id) ?? 0) > now) continue;
    tried.push(p.id);
    try {
      const r = await callOne(p, messages, Math.min(opts.maxTokens ?? 1024, 4096));
      cooldown.delete(p.id);
      return {
        text: r.text,
        provider: p.id,
        model: p.model,
        tokensIn: r.usage?.prompt_tokens ?? countTokens(messages.map((m) => m.content).join("\n")),
        tokensOut: r.usage?.completion_tokens ?? countTokens(r.text),
        tried,
      };
    } catch (e) {
      const x = e as { status?: number; retryAfter?: number };
      // 429: wait as long as asked (at least a minute); 401/403: a bad key, skip for an hour; else 2 minutes
      const wait = x.status === 429 ? Math.max(60, Math.min(x.retryAfter ?? 0, 3600)) : x.status === 401 || x.status === 403 ? 3600 : 120;
      cooldown.set(p.id, Date.now() + wait * 1000);
    }
  }
  throw new Error(tried.length ? `Every free model failed or is rate limited right now (tried ${tried.join(", ")}). Try again in a minute.` : "Every free model is resting after a rate limit. Try again in a minute.");
}

/** Clears rate-limit pauses (settings page "Try again" button, tests). */
export const resetCooldowns = () => cooldown.clear();

/** Sends a tiny prompt to one provider, ignoring the order and pauses. */
export async function testProvider(id: string): Promise<{ ok: boolean; ms: number; error?: string; sample?: string }> {
  const p = load().providers.find((x) => x.id === id);
  if (!p) return { ok: false, ms: 0, error: "Not found" };
  const t = Date.now();
  try {
    const r = await callOne(p, [{ role: "user", content: "Reply with the single word: ready" }], 8);
    cooldown.delete(p.id);
    return { ok: true, ms: Date.now() - t, sample: r.text.slice(0, 40) };
  } catch (e) {
    return { ok: false, ms: Date.now() - t, error: (e as Error).message };
  }
}

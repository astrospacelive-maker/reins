import { countTokens } from "./tokens.js";
import { detectDomains } from "./skills.js";

/**
 * Turns a raw, conversational request into a compact, structured brief that an
 * AI model can follow without guessing. Runs fully offline and deterministically:
 * no model is called, so refining never costs tokens itself.
 */

export type Lang = "uz" | "ru" | "en";

export interface RefineResult {
  lang: Lang;
  brief: string;
  goal: string;
  context: string[];
  must: string[];
  mustNot: string[];
  output: string[];
  questions: string[];
  open: string[];
  domains: string[];
  clarity: number;
  tips: string[];
  tokensBefore: number;
  tokensAfter: number;
}

const FILLERS: Record<Lang, string[]> = {
  en: [
    "please", "kindly", "basically", "actually", "literally", "just", "really", "very",
    "okay", "ok", "thanks", "thank you", "hi", "hello", "hey", "i think", "i guess",
    "i want you to", "can you", "could you", "would you", "i would like you to",
    "you know", "sort of", "kind of", "so yeah", "right?",
  ],
  uz: [
    "iltimos", "xullas", "okey", "ok", "judayam", "juda", "hozir", "hozirda", "shunaqa",
    "ya'ni", "rahmat", "salom", "bemalol", "endi", "mana", "aslida", "umuman", "bir narsa",
    "shu darajada", "misol uchun", "masalan", "asosiysi",
  ],
  ru: [
    "пожалуйста", "короче", "типа", "вообще", "просто", "очень", "привет", "спасибо",
    "ну", "как бы", "в общем", "слушай",
  ],
};

const NEG: Record<Lang, RegExp> = {
  en: /\b(don't|do not|never|avoid|without|no more|stop|shouldn't|should not|must not|mustn't|can't|cannot|not allowed)\b/i,
  uz: /(\bemas\b|kerakmas|kerak emas|bo'lmasin|qilmasin|qilma\b|ishlatma|tegma|yozma\b|o'chirma|\byo'q\b|sarflama|mumkin emas)/i,
  ru: /(\bне\b|нельзя|\bбез\b|никогда|избегай)/i,
};

const MUST: Record<Lang, RegExp> = {
  en: /\b(must|should|need(s)? to|has to|have to|make sure|required|ensure|always)\b/i,
  uz: /(kerak\b|shart\b|bo'lsin|bo'lishi kerak|majburiy|albatta|\w+sin\b)/i,
  ru: /(нужно|надо|должен|должна|должно|должны|обязательно|чтобы)/i,
};

const OUTPUT: Record<Lang, RegExp> = {
  en: /\b(output|deliver|return|give me|save (it )?(to|as)|export|publish|push|upload|as an? (pdf|json|csv|file|video|image|repo))\b/i,
  uz: /(natija|tayyorla|chiqar|saqla|qo'y|yukla|yubor|githubga|eksport|fayl qilib)/i,
  ru: /(результат|сохрани|выдай|выгрузи|опубликуй|загрузи|экспорт)/i,
};

const QUESTION_START: Record<Lang, RegExp> = {
  en: /^(what|how|why|which|when|where|who|is|are|can|does|do)\b/i,
  uz: /^(nima|qanday|nega|qaysi|qachon|qayerda|kim|qancha)\b/i,
  ru: /^(что|как|почему|какой|какая|когда|где|кто|сколько)\b/i,
};

export function detectLang(text: string): Lang {
  const cyr = (text.match(/[а-яё]/gi) ?? []).length;
  const lat = (text.match(/[a-z]/gi) ?? []).length;
  if (cyr > lat) return "ru";
  const uzHints = text.match(/(o'|g'|o‘|g‘|\bva\b|\buchun\b|\bkerak\b|\bbo'l|\bqil|\bham\b|\bbilan\b|lar\b|ni\b|ning\b)/gi) ?? [];
  const words = text.split(/\s+/).length || 1;
  return uzHints.length / words > 0.08 ? "uz" : "en";
}

function stripFillers(clause: string, lang: Lang): string {
  let out = ` ${clause} `;
  const list = [...FILLERS[lang], ...(lang === "en" ? [] : FILLERS.en)].sort((a, b) => b.length - a.length);
  for (const f of list) {
    const esc = f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`(^|[\\s,;:])${esc}(?=[\\s,;:.!?]|$)`, "gi"), "$1");
  }
  return out
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?;:])/g, "$1")
    .replace(/^[\s,;:.-]+|[\s,;:-]+$/g, "")
    .trim();
}

function splitClauses(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .split(/(?<=[.!?])\s+|\n+|;|,\s*|\s+(?=(?:lekin|ammo|but|however|но|однако)\s)/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

function normKey(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function dedupe(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const it of items) {
    const k = normKey(it);
    if (!k || seen.has(k)) continue;
    // drop items fully contained in an earlier, longer one
    if ([...seen].some((s) => s.length > k.length && s.includes(k))) continue;
    seen.add(k);
    out.push(it);
  }
  return out;
}

function cap(s: string): string {
  // Capitalize only plain lowercase starts; keep words like "iOS" or "npm" intact.
  return s && /^[a-z\u0430-\u044f][a-z\u0430-\u044f'\u2018\s]/.test(s) ? s[0].toUpperCase() + s.slice(1) : s;
}

export function refine(raw: string): RefineResult {
  const text = raw.trim();
  const lang = detectLang(text);
  const clauses = splitClauses(text)
    .map((c) => ({ raw: c, clean: stripFillers(c, lang) }))
    .filter((c) => c.clean.length > 2);

  const must: string[] = [];
  const mustNot: string[] = [];
  const output: string[] = [];
  const questions: string[] = [];
  const rest: string[] = [];
  let goal = "";

  clauses.forEach(({ raw: r, clean }, i) => {
    const isNeg = NEG[lang].test(clean) || NEG.en.test(clean);
    // People state their intent first: the first non-negative clause is the goal.
    if (!goal && !isNeg) {
      goal = clean.replace(/\?+$/, "");
      return;
    }
    const isQ = /\?\s*$/.test(r) || QUESTION_START[lang].test(clean);
    if (isNeg) mustNot.push(clean);
    else if (OUTPUT[lang].test(clean) || OUTPUT.en.test(clean)) output.push(clean);
    else if (MUST[lang].test(clean) || MUST.en.test(clean)) must.push(clean);
    else if (isQ && i > 0) questions.push(clean.replace(/\?+$/, "") + "?");
    else rest.push(clean);
  });

  if (!goal) goal = stripFillers(text, lang);
  // The goal often already names the deliverable ("... and push it to GitHub").
  const goalHasOutput = OUTPUT[lang].test(goal) || OUTPUT.en.test(goal);
  goal = cap(goal);
  const context = dedupe(rest).map(cap);
  const mustD = dedupe(must).map(cap);
  const mustNotD = dedupe(mustNot).map(cap);
  const outputD = dedupe(output).map(cap);
  const questionsD = dedupe(questions).map(cap);
  const domains = detectDomains(text);

  const open: string[] = [];
  if (outputD.length === 0 && !goalHasOutput) open.push("Deliverable unclear: confirm before big work.");
  if (text.split(/\s+/).length < 6) open.push("Very short: ask one question if intent is unclear.");

  const tips: string[] = [];
  if (outputD.length === 0 && !goalHasOutput) tips.push("Say what you want back (a file, a repo, a list, a video) and where.");
  if (mustD.length === 0) tips.push("Add at least one requirement (quality bar, format, length, tech).");
  if (mustNotD.length === 0) tips.push("State what the AI must not do; it prevents expensive detours.");
  if (text.length > 1200) tips.push("Very long message: split it into one goal per message.");

  let clarity = 30;
  if (goal) clarity += 20;
  if (mustD.length) clarity += 15;
  if (mustNotD.length) clarity += 10;
  if (outputD.length || goalHasOutput) clarity += 20;
  if (domains.length) clarity += 5;
  clarity = Math.min(100, clarity - (questionsD.length > 3 ? 10 : 0));

  const lines: string[] = [`GOAL: ${goal}`];
  if (context.length) lines.push(`CONTEXT: ${context.join("; ")}`);
  if (mustD.length) lines.push("MUST:", ...mustD.map((m) => `- ${m}`));
  if (mustNotD.length) lines.push("MUST NOT:", ...mustNotD.map((m) => `- ${m}`));
  if (outputD.length) lines.push(`OUTPUT: ${outputD.join("; ")}`);
  if (questionsD.length) lines.push("ANSWER:", ...questionsD.map((q) => `- ${q}`));
  if (open.length) lines.push("OPEN:", ...open.map((o) => `- ${o}`));
  if (domains.length) lines.push(`SKILLS: ${domains.join(", ")}`);
  lines.push(`LANG: ${lang}`);
  lines.push("RULES: only what is asked; no extras; ask once if blocked; brief report.");
  const brief = lines.join("\n");

  return {
    lang,
    brief,
    goal,
    context,
    must: mustD,
    mustNot: mustNotD,
    output: outputD,
    questions: questionsD,
    open,
    domains,
    clarity,
    tips,
    tokensBefore: countTokens(raw),
    tokensAfter: countTokens(brief),
  };
}

import { countTokens as count } from "gpt-tokenizer";

/**
 * Approximate token count (o200k_base). Claude, Gemini and others use different
 * tokenizers, so treat every number as an estimate that is consistent between
 * "before" and "after", not an exact bill.
 */
export function countTokens(text: string): number {
  if (!text) return 0;
  return count(text);
}

/** USD per one million input tokens used for "money saved" estimates. */
export function pricePerMillion(): number {
  const v = Number(process.env.REINS_PRICE_PER_MTOK ?? "3");
  return Number.isFinite(v) && v > 0 ? v : 3;
}

/**
 * Tokens we estimate are avoided each time Reins stops an off-track action
 * (one wasted tool call plus the model reading its result and undoing it).
 */
export function avoidedPerBlock(): number {
  const v = Number(process.env.REINS_AVOIDED_PER_BLOCK ?? "1500");
  return Number.isFinite(v) && v >= 0 ? v : 1500;
}

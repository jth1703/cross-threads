import { askJSON, ClaudeError, Anthropic } from "../lib/claude.js";
import { extractPrompt } from "../lib/prompts.js";
import { guard, fail, ok, bodyOf } from "../lib/guard.js";
import { apiError } from "../lib/errors.js";

export default async function handler(req, res) {
  const g = guard(req, 1);
  if (g) return fail(res, g === "rate_limited" ? 429 : 403, g, "Not allowed");
  let b;
  try {
    b = await bodyOf(req);
  } catch {
    return fail(res, 400, "bad_request", "Bad request");
  }
  const text = typeof b.text === "string" ? b.text.slice(0, 24000) : "";
  const hint = typeof b.hint === "string" ? b.hint.slice(0, 400) : "";
  if (!text.trim()) return fail(res, 400, "empty", "Nothing to read");
  try {
    return ok(res, await askJSON(extractPrompt(text, hint), { effort: "low", maxTokens: 12000 }));
  } catch (e) {
    return apiError(res, e, ClaudeError, Anthropic);
  }
}

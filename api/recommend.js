import { askJSON, ClaudeError, Anthropic } from "../lib/claude.js";
import { cleanRecInput, recPrompt } from "../lib/prompts.js";
import { guard, fail, ok, bodyOf } from "../lib/guard.js";
import { apiError } from "../lib/errors.js";

export default async function handler(req, res) {
  const g = guard(req, 1);
  if (g) return fail(res, g === "rate_limited" ? 429 : 403, g, "Not allowed");
  let input;
  try {
    input = cleanRecInput(await bodyOf(req));
  } catch {
    return fail(res, 400, "bad_request", "Bad request");
  }
  if (!input.taste) return fail(res, 400, "no_taste", "Add a source first");
  try {
    const out = await askJSON(recPrompt(input), {
      web: input.web,
      city: input.city,
      effort: input.replaces ? "low" : "medium",
      maxSearches: input.replaces ? 3 : Math.min(15, input.n + 3),
    });
    return ok(res, out);
  } catch (e) {
    return apiError(res, e, ClaudeError, Anthropic);
  }
}

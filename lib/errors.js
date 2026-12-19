import { fail } from "./guard.js";

export function apiError(res, e, ClaudeError, Anthropic) {
  if (e instanceof ClaudeError) return fail(res, 502, e.code, e.message);
  if (e instanceof SyntaxError) return fail(res, 502, "bad_output", "Could not read Claude's answer");
  if (e instanceof Anthropic.RateLimitError) return fail(res, 429, "rate_limited", "Claude is busy");
  if (e instanceof Anthropic.AuthenticationError) return fail(res, 500, "server_key", "The site's API key is missing or wrong");
  if (e instanceof Anthropic.PermissionDeniedError) return fail(res, 500, "server_key", "The site's API key can't use this model");
  if (e instanceof Anthropic.APIError) {
    console.error("Claude API error", e.status, e.message);
    if (/credit balance/i.test(e.message || "")) return fail(res, 503, "no_credit", "The site's Claude credit has run out");
    return fail(res, 502, "upstream", "Claude had a problem");
  }
  console.error(e);
  return fail(res, 500, "server", "Something went wrong");
}

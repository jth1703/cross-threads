import Anthropic from "@anthropic-ai/sdk";

// Reads the key from ANTHROPIC_API_KEY, or from a variable named Claude / CLAUDE_API_KEY (set in Vercel's project settings).
export const apiKey = () => process.env.ANTHROPIC_API_KEY || process.env.Claude || process.env.CLAUDE || process.env.CLAUDE_API_KEY || "";
const client = new Anthropic({ apiKey: apiKey() || undefined });
const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

export class ClaudeError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function textOf(content) {
  return content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
}

function parseJSON(text) {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a < 0 || b <= a) throw new ClaudeError("bad_output", "No JSON in reply");
  return JSON.parse(text.slice(a, b + 1));
}

/**
 * Ask Claude for a JSON answer. With web=true, Claude may search the web
 * (results tuned to Australia). Handles pause_turn resumes and refusals.
 */
export async function askJSON(prompt, { web = false, city = "", effort = "medium", maxTokens = 16000, maxSearches = 10 } = {}) {
  const tools = web
    ? [{
        type: "web_search_20260318",
        name: "web_search",
        max_uses: maxSearches,
        user_location: { type: "approximate", country: "AU", timezone: "Australia/Sydney", ...(city ? { city } : {}) },
      }]
    : undefined;

  const messages = [{ role: "user", content: prompt }];
  const base = {
    model: MODEL,
    max_tokens: maxTokens,
    output_config: { effort },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    ...(tools ? { tools } : {}),
  };

  let response;
  let container;
  for (let i = 0; i < 6; i++) {
    response = await client.beta.messages
      .stream({ ...base, ...(container ? { container } : {}), messages })
      .finalMessage();
    if (response.container?.id) container = response.container.id;
    if (response.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: response.content });
  }

  if (response.stop_reason === "refusal") {
    throw new ClaudeError("refusal", "Claude declined this request");
  }
  if (response.stop_reason === "pause_turn") {
    throw new ClaudeError("timeout", "Took too long searching");
  }
  return parseJSON(textOf(response.content));
}

export { Anthropic };

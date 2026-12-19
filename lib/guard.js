// Light protection for the paid endpoints. The real safety net is the monthly
// spend limit you set in the Anthropic Console.

const hits = new Map(); // ip -> [timestamps] (per server instance)
const PER_HOUR = Number(process.env.RATE_LIMIT_PER_HOUR || 30);

function ipOf(req) {
  const f = req.headers["x-forwarded-for"];
  return (Array.isArray(f) ? f[0] : f || "").split(",")[0].trim() || req.socket?.remoteAddress || "?";
}

/** Returns an error string, or null if the request may go ahead. */
export function guard(req, cost = 1) {
  if (req.method !== "POST") return "method";

  // Only accept calls from this site's own pages.
  const origin = req.headers.origin;
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (origin && host && new URL(origin).host !== host) return "origin";

  // Optional shared code, so only people you give it to can use your credit.
  const code = process.env.ACCESS_CODE;
  if (cost > 0 && code && req.headers["x-access-code"] !== code) return "access_code"; // free endpoints (imports) skip it

  const ip = ipOf(req);
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (list.length + cost > PER_HOUR) return "rate_limited";
  for (let i = 0; i < cost; i++) list.push(now);
  hits.set(ip, list);
  return null;
}

export function fail(res, status, code, message) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ error: code, message }));
}

export function ok(res, body, headers = {}) {
  res.statusCode = 200;
  res.setHeader("content-type", "application/json");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

export async function bodyOf(req) {
  if (req.body && typeof req.body === "object") return req.body;
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 200_000) throw new Error("too_large");
  }
  return raw ? JSON.parse(raw) : {};
}

// "Sign in through Steam" (Steam OpenID 2.0). Steam confirms who the visitor is,
// then we send them back to the page with their SteamID so it can import their games.
const OP = "https://steamcommunity.com/openid/login";

export default async function handler(req, res) {
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const proto = req.headers["x-forwarded-proto"] || (host?.startsWith("127.0.0.1") || host?.startsWith("localhost") ? "http" : "https");
  const base = `${proto}://${host}`;
  const url = new URL(req.url, base);
  const p = url.searchParams;
  const back = (q) => { res.statusCode = 302; res.setHeader("location", `${base}/?${q}`); res.end(); };

  if (p.get("openid.mode") !== "id_res") {
    if (p.get("openid.mode") === "cancel") return back("steam_error=cancel");
    const q = new URLSearchParams({
      "openid.ns": "http://specs.openid.net/auth/2.0",
      "openid.mode": "checkid_setup",
      "openid.return_to": `${base}/api/steam-login`,
      "openid.realm": `${base}/`,
      "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
      "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
    });
    res.statusCode = 302;
    res.setHeader("location", `${OP}?${q}`);
    return res.end();
  }

  try {
    if (!String(p.get("openid.return_to") || "").startsWith(`${base}/api/steam-login`)) throw new Error("return_to");
    const check = new URLSearchParams(p);
    check.set("openid.mode", "check_authentication");
    const r = await fetch(OP, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: check.toString(),
      signal: AbortSignal.timeout(10000),
    });
    const text = await r.text();
    if (!/is_valid\s*:\s*true/.test(text)) throw new Error("invalid");
    const m = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/.exec(p.get("openid.claimed_id") || "");
    if (!m) throw new Error("claimed_id");
    return back(`steam=${m[1]}`);
  } catch (e) {
    console.error(`steam-login failed: ${e.message}`);
    return back("steam_error=1");
  }
}

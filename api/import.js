// "Type your username" imports for services with public data.
// POST {service, user}. Returns {items:[{t,k,by,w,r}], artists?:[names]}.
import { guard, fail, ok, bodyOf } from "../lib/guard.js";

const UA = { "user-agent": "CrossThreads/1.0 (taste import)" };
const T = 12000;

async function get(url, as = "json") {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(T) });
  if (r.status === 404) throw Object.assign(new Error("not_found"), { code: "not_found" });
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error("private"), { code: "private" });
  if (!r.ok) {
    const host = new URL(url).host;
    console.error(`import upstream ${host} status ${r.status}: ${(await r.text().catch(() => "")).slice(0, 200)}`);
    throw Object.assign(new Error(String(r.status)), { code: "upstream" });
  }
  return as === "json" ? r.json() : r.text();
}

const decode = (s) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
const tag = (xml, name) => {
  const m = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? decode(m[1]) : "";
};
const itemsOf = (xml) => xml.match(/<item>[\s\S]*?<\/item>/g) || [];

/** Pulls a username or id out of whatever the person pasted (a link or a name). */
function handle(input, re) {
  const s = String(input || "").trim();
  const m = re && re.exec(s);
  return (m ? m[1] : s).replace(/^@/, "").replace(/\/+$/, "").slice(0, 100);
}

const services = {
  async steam(input) {
    const key = process.env.STEAM_API_KEY;
    if (!key) throw Object.assign(new Error("off"), { code: "not_enabled" });
    let id = handle(input, /steamcommunity\.com\/(?:id|profiles)\/([^/?#]+)/i);
    if (!/^\d{17}$/.test(id)) {
      const v = await get(`https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1/?key=${key}&vanityurl=${encodeURIComponent(id)}`);
      id = v.response?.steamid;
      if (!id) throw Object.assign(new Error("nf"), { code: "not_found" });
    }
    const d = await get(`https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${key}&steamid=${id}&include_appinfo=1&include_played_free_games=1`);
    const games = d.response?.games;
    if (!games) throw Object.assign(new Error("private"), { code: "private" });
    return {
      items: games
        .filter((g) => g.name)
        .sort((a, b) => (b.playtime_forever || 0) - (a.playtime_forever || 0))
        .slice(0, 400)
        .map((g) => ({ t: g.name, k: "game", w: Math.max(1, Math.round((g.playtime_forever || 0) / 60)) })),
    };
  },

  async _anilist(input) {
    const user = handle(input, /anilist\.co\/user\/([^/?#]+)/i);
    const query = `query($u:String,$t:MediaType){MediaListCollection(userName:$u,type:$t){lists{entries{status score(format:POINT_10) progress media{title{english romaji}}}}}}`;
    const out = [];
    for (const type of ["ANIME", "MANGA"]) {
      const r = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { ...UA, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ query, variables: { u: user, t: type } }),
        signal: AbortSignal.timeout(T),
      });
      const j = await r.json();
      if (j.errors?.length) {
        if (out.length) break;
        throw Object.assign(new Error("nf"), { code: /private/i.test(j.errors[0].message) ? "private" : "not_found" });
      }
      for (const l of j.data?.MediaListCollection?.lists || [])
        for (const e of l.entries || []) {
          if (e.status === "PLANNING" && !e.score) continue;
          const t = e.media?.title?.english || e.media?.title?.romaji;
          if (t) out.push({ t, k: type === "ANIME" ? "anime" : "manga", r: e.score || undefined, w: Math.max(1, e.progress || 1) });
        }
    }
    return { items: out };
  },

  // AniList by default; MyAnimeList for MAL links, or when AniList has no such user.
  async anilist(input) {
    if (/myanimelist\.net/i.test(input)) return services.mal(input);
    try {
      return await services._anilist(input);
    } catch (e) {
      if (e.code === "not_found" && process.env.MAL_CLIENT_ID) return services.mal(input);
      throw e;
    }
  },

  async mal(input) {
    const key = process.env.MAL_CLIENT_ID;
    if (!key) throw Object.assign(new Error("off"), { code: "not_enabled" });
    const user = handle(input, /myanimelist\.net\/(?:profile|animelist|mangalist)\/([^/?#]+)/i);
    const out = [];
    for (const type of ["anime", "manga"]) {
      let url = `https://api.myanimelist.net/v2/users/${encodeURIComponent(user)}/${type}list?fields=list_status&limit=1000&nsfw=true`;
      for (let page = 0; url && page < 3; page++) {
        const r = await fetch(url, { headers: { ...UA, "X-MAL-CLIENT-ID": key }, signal: AbortSignal.timeout(T) });
        if (r.status === 404) throw Object.assign(new Error("nf"), { code: "not_found" });
        if (r.status === 403) throw Object.assign(new Error("private"), { code: "private" });
        if (!r.ok) throw Object.assign(new Error(String(r.status)), { code: "upstream" });
        const j = await r.json();
        for (const e of j.data || []) {
          const st = e.list_status || {};
          if (st.status === "plan_to_watch" || st.status === "plan_to_read") continue;
          if (e.node?.title) out.push({ t: e.node.title, k: type, r: st.score || undefined, w: Math.max(1, st.num_episodes_watched || st.num_chapters_read || 1) });
        }
        url = j.paging?.next || "";
      }
    }
    return { items: out };
  },

  async trakt(input) {
    const key = process.env.TRAKT_CLIENT_ID;
    if (!key) throw Object.assign(new Error("off"), { code: "not_enabled" });
    const user = handle(input, /trakt\.tv\/users\/([^/?#]+)/i);
    const h = { ...UA, "content-type": "application/json", "trakt-api-version": "2", "trakt-api-key": key };
    const grab = async (path) => {
      const r = await fetch(`https://api.trakt.tv/users/${encodeURIComponent(user)}/${path}`, { headers: h, signal: AbortSignal.timeout(T) });
      if (r.status === 404) throw Object.assign(new Error("nf"), { code: "not_found" });
      if (r.status === 401 || r.status === 403) throw Object.assign(new Error("private"), { code: "private" });
      if (!r.ok) throw Object.assign(new Error(String(r.status)), { code: "upstream" });
      return r.json();
    };
    const [movies, shows, ratings] = await Promise.all([grab("watched/movies"), grab("watched/shows"), grab("ratings").catch(() => [])]);
    const rated = new Map();
    for (const x of ratings || []) {
      const m = x.movie || x.show;
      if (m?.title && (x.type === "movie" || x.type === "show")) rated.set(`${x.type}:${m.title}`, x.rating);
    }
    const items = [];
    for (const x of movies || []) if (x.movie?.title) items.push({ t: x.movie.title, by: x.movie.year ? String(x.movie.year) : undefined, k: "film", w: x.plays || 1, r: rated.get(`movie:${x.movie.title}`) });
    for (const x of shows || []) if (x.show?.title) items.push({ t: x.show.title, by: x.show.year ? String(x.show.year) : undefined, k: "tv", w: x.plays || 1, r: rated.get(`show:${x.show.title}`) });
    return { items: items.sort((a, b) => b.w - a.w).slice(0, 600) };
  },

  async letterboxd(input) {
    const user = handle(input, /letterboxd\.com\/([^/?#]+)/i);
    const xml = await get(`https://letterboxd.com/${encodeURIComponent(user)}/rss/`, "text");
    return {
      items: itemsOf(xml)
        .map((it) => {
          const t = tag(it, "letterboxd:filmTitle");
          const r = parseFloat(tag(it, "letterboxd:memberRating"));
          return t ? { t, by: tag(it, "letterboxd:filmYear") || undefined, k: "film", r: r ? Math.round(r * 2) : undefined } : null;
        })
        .filter(Boolean),
      note: "Letterboxd only shares your 50 most recent diary entries this way. Upload your export for your full history.",
    };
  },

  async lastfm(input) {
    const key = process.env.LASTFM_API_KEY;
    if (!key) throw Object.assign(new Error("off"), { code: "not_enabled" });
    const user = handle(input, /last\.fm\/user\/([^/?#]+)/i);
    const d = await get(`https://ws.audioscrobbler.com/2.0/?method=user.gettopartists&user=${encodeURIComponent(user)}&period=overall&limit=1000&api_key=${key}&format=json`);
    if (d.error) throw Object.assign(new Error("nf"), { code: "not_found" });
    const list = d.topartists?.artist || [];
    return {
      items: list.slice(0, 80).map((a) => ({ t: a.name, by: "artist", k: "music", w: Number(a.playcount) + 100 })),
      artists: list.map((a) => a.name),
    };
  },

  async goodreads(input) {
    const id = handle(input, /goodreads\.com\/(?:user\/show|review\/list)\/(\d+)/i).replace(/\D.*$/, "");
    if (!/^\d+$/.test(id)) throw Object.assign(new Error("id"), { code: "need_link" });
    const out = [];
    for (let page = 1; page <= 3; page++) {
      const xml = await get(`https://www.goodreads.com/review/list_rss/${id}?shelf=read&page=${page}`, "text");
      const items = itemsOf(xml);
      for (const it of items) {
        const t = tag(it, "title");
        const r = parseInt(tag(it, "user_rating"), 10);
        if (t) out.push({ t, by: tag(it, "author_name") || undefined, k: "book", r: r ? r * 2 : undefined });
      }
      if (items.length < 100) break;
    }
    return { items: out };
  },
};

export default async function handler(req, res) {
  const g = guard(req, 0);
  if (g) return fail(res, 403, g, "Not allowed");
  let b;
  try {
    b = await bodyOf(req);
  } catch {
    return fail(res, 400, "bad_request", "Bad request");
  }
  const fn = !String(b.service).startsWith("_") && services[b.service];
  if (!fn || !b.user) return fail(res, 400, "bad_request", "Bad request");
  try {
    const out = await fn(String(b.user));
    if (!out.items?.length) return fail(res, 404, "empty", "Nothing found");
    return ok(res, out);
  } catch (e) {
    const code = e.code || "upstream";
    console.error(`import ${b.service} failed: ${code} ${e.name}: ${String(e.message).replace(/key=[^&]+/g, "key=***").slice(0, 200)}`);
    return fail(res, code === "not_found" || code === "need_link" ? 404 : code === "private" ? 403 : 502, code, e.message);
  }
}

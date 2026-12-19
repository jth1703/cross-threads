// Finds a cover image for a recommendation from free, keyless sources:
// Jikan (MyAnimeList) for anime and manga, Steam for games, TVmaze for TV,
// iTunes for films, music, podcasts and audiobooks, Open Library for books.
// Returns {url} or {url:null}. Results are cached at Vercel's edge for a week.

const UA = { "user-agent": "CrossThreads/1.0 (cover art lookup)" };

async function getJSON(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

const big = (u) => (typeof u === "string" ? u.replace(/\/\d+x\d+bb\./, "/600x600bb.") : null);

async function itunes(term, media, entity) {
  const q = new URLSearchParams({ term, media, country: "AU", limit: "1", ...(entity ? { entity } : {}) });
  const d = await getJSON(`https://itunes.apple.com/search?${q}`);
  const x = d.results?.[0];
  return x ? big(x.artworkUrl600 || x.artworkUrl100) : null;
}

const finders = {
  async anime(t) {
    const d = await getJSON(`https://api.jikan.moe/v4/anime?limit=1&q=${encodeURIComponent(t)}`);
    return d.data?.[0]?.images?.webp?.large_image_url || d.data?.[0]?.images?.jpg?.large_image_url || null;
  },
  async manga(t) {
    const d = await getJSON(`https://api.jikan.moe/v4/manga?limit=1&q=${encodeURIComponent(t)}`);
    return d.data?.[0]?.images?.webp?.large_image_url || d.data?.[0]?.images?.jpg?.large_image_url || null;
  },
  async game(t) {
    const d = await getJSON(`https://store.steampowered.com/api/storesearch/?cc=AU&l=english&term=${encodeURIComponent(t)}`);
    const id = d.items?.[0]?.id;
    return id ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/header.jpg` : null;
  },
  async tv(t) {
    try {
      const d = await getJSON(`https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(t)}`);
      if (d.image?.original) return d.image.original;
    } catch {}
    return itunes(t, "tvShow");
  },
  film: (t) => itunes(t, "movie"),
  music: (t, c) => itunes(c && c !== t ? `${c} ${t}` : t, "music", "album"),
  gig: (t) => itunes(t, "music", "album"),
  podcast: (t) => itunes(t, "podcast"),
  audiobook: (t, c) => itunes(c ? `${t} ${c}` : t, "audiobook"),
  async book(t, c) {
    const q = new URLSearchParams({ title: t, limit: "1", fields: "cover_i" });
    if (c) q.set("author", c);
    const d = await getJSON(`https://openlibrary.org/search.json?${q}`);
    const id = d.docs?.[0]?.cover_i;
    return id ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : null;
  },
};

export default async function handler(req, res) {
  const u = new URL(req.url, "http://x");
  const kind = u.searchParams.get("kind") || "";
  const title = (u.searchParams.get("title") || "").slice(0, 140);
  const creator = (u.searchParams.get("creator") || "").slice(0, 100);
  let url = null;
  if (title && finders[kind]) {
    try {
      url = await finders[kind](title, creator);
    } catch {
      url = null;
    }
  }
  if (url && !url.startsWith("https://")) url = null;
  res.setHeader("content-type", "application/json");
  res.setHeader("cache-control", url ? "public, s-maxage=604800, max-age=86400" : "public, s-maxage=3600");
  res.end(JSON.stringify({ url }));
}

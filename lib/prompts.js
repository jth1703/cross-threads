// Prompt builders. The browser sends the person's data; the server decides
// what Claude is asked, so the API key can only be used for recommendations.

export const KL = {
  anime: "Anime", tv: "TV show", film: "Film", game: "Game", music: "Music", book: "Book",
  podcast: "Podcast", audiobook: "Audiobook", manga: "Manga", youtube: "YouTube channel",
  gig: "Gig", boardgame: "Board game",
};

const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

export function cleanRecInput(b) {
  const kinds = Array.isArray(b.kinds) ? b.kinds.filter((k) => KL[k]).slice(0, 12) : [];
  return {
    n: Math.max(1, Math.min(24, Number(b.n) || 12)),
    kinds: kinds.length ? kinds : ["film"],
    note: str(b.note, 300),
    city: str(b.city, 60),
    web: !!b.web,
    taste: str(b.taste, 40000),
    feedback: str(b.feedback, 8000),
    already: str(b.already, 4000),
    artists: str(b.artists, 12000),
    replaces: str(b.replaces, 140),
    today: str(b.today, 40),
  };
}

export function recPrompt(i) {
  const { n, kinds, note, city, web } = i;
  const gig = kinds.includes("gig")
    ? `For gigs: recommend real upcoming concerts, tours or festivals in Australia${city ? ` near ${city}` : ""} by artists they listen to or would love; put the act in title, the venue and city in creator, the date in year, and where to buy tickets (Ticketek, Ticketmaster, Moshtix, Oztix or the venue) in where. ${
        web
          ? `Only include gigs you confirmed on the web are still upcoming after today, ${i.today || "today"}.`
          : 'You cannot check dates today, so say "check dates" in where.'
      } `
    : "";
  const where = web
    ? "Search the web to check where each film, show or anime can be streamed in Australia right now, and find the direct page URL for it on each service (e.g. Netflix, Stan, Binge, Disney+, Prime Video, Crunchyroll, ABC iview, SBS On Demand, Paramount+, Apple TV+), and where games can be bought or played (Steam, Game Pass, PlayStation, Switch), with the AUD price if easy to find. For books and manga, mention Kindle, Audible or Australian booksellers (e.g. Booktopia, Dymocks, Kinokuniya); for board games, Australian shops (e.g. Gameology, Advent Games, Mr Toys); podcasts and audiobooks on Spotify or Audible. Keep searching efficient: group titles into shared searches where you can."
    : 'Say where it is typically available to stream, buy or play in Australia, and mark that as "likely" since you did not check today.';
  const artists =
    (kinds.includes("music") || kinds.includes("gig")) && i.artists
      ? `Artists they ALREADY listen to (for music, never recommend these artists or any of their albums; find new artists instead): ${i.artists}\n`
      : "";
  const replace = i.replaces
    ? `\nThese picks replace "${i.replaces.replace(/"/g, "")}", which they have already seen or did not want, so it must NOT appear. Give ${n} different candidates, best first, none of them already listed anywhere above.`
    : "";

  return `You are a sharp, well-read recommendations editor. Below is everything one person has watched, played, read and listened to, from several services, plus how they reacted to earlier suggestions. Find the threads that run across services (themes, tone, pacing, aesthetics, creators, genres) and recommend ${n} ${n === 1 ? "thing" : "things"} they have NOT already consumed.

Only recommend these kinds: ${kinds.map((k) => KL[k]).join(", ")}.${n > 1 ? " Spread the picks across those kinds roughly evenly," : ""} leaning towards what they engage with most. Mix safe bets with a few braver picks, and use cross-service links (e.g. a game for someone who loves a certain anime) where they genuinely fit.
${note ? `They asked for: "${note}"\n` : ""}
The person lives in Australia${city ? ` (${city})` : ""}. ${gig}For podcasts set creator to the host or network; for YouTube channels put the channel name in title; for manga say if it is manga, manhwa or a light novel in vibe. ${where}
${artists}Never suggest anything listed below, anything already suggested (${i.already || "none"}), or anything marked seen or not for me.

${i.feedback}

# What they have consumed
${i.taste}

Return JSON only, no commentary:
{"summary":"One or two sentences describing their taste across services, addressed to them as 'you'.","recs":[{"title":"","kind":"${kinds.join("|")}","creator":"artist, author, studio or developer","year":"","vibe":"3-6 word hook","why":"1-2 sentences on why it fits, naming specific things they liked","because":["up to 3 exact titles from their lists that this connects to"],"where":"short note on price or availability in Australia","handle":"YouTube channel @handle (youtube kind only, only if you are sure, else empty)","links":[{"service":"exact service or store name, e.g. Crunchyroll, Netflix, Prime Video, Stan, Binge, Disney+, Apple TV, ABC iview, SBS On Demand, Steam, PlayStation Store, Xbox, Nintendo eShop, Kindle, Audible, Booktopia, Spotify, Ticketek","url":"the direct https page for this title on that service if you found it, else empty"}]}]}
In "links" list only services where it is actually available in Australia (up to 4, best first).
For music, set title to an album (or the artist's name if recommending an artist) and creator to the artist. Titles must be the plain official title as listed on MyAnimeList, Steam, Goodreads or Spotify, with no edition, format or volume notes in brackets (put those in "where").${replace}`;
}

export function extractPrompt(text, hint) {
  return `Extract the distinct media titles from the pasted text below. ${hint}
Ignore website navigation, buttons, ads, dates, episode titles and anything that is not a title the person watched, played, read or listened to. Merge duplicates (one entry per series or game). If hours played or episode counts are visible, put a rough engagement number in "w" (hours for games, episodes for shows), otherwise 1.
Return JSON only: {"items":[{"t":"Title","k":"anime|tv|film|game|music|book|manga|podcast|youtube","by":"artist, author or studio if obvious, else omit","w":1,"r":"score out of 10 if shown, else omit"}]}
---
${text}`;
}

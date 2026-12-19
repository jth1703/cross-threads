// Public settings the page needs at start-up. Nothing secret here.
export default function handler(req, res) {
  res.setHeader("content-type", "application/json");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify({
    spotifyClientId: process.env.SPOTIFY_CLIENT_ID || "",
    googleClientId: process.env.GOOGLE_CLIENT_ID || "",
    accessCode: !!process.env.ACCESS_CODE,
    claude: !!(process.env.ANTHROPIC_API_KEY || process.env.Claude || process.env.CLAUDE || process.env.CLAUDE_API_KEY),
    steam: !!process.env.STEAM_API_KEY,
    lastfm: !!process.env.LASTFM_API_KEY,
    mal: !!process.env.MAL_CLIENT_ID,
    trakt: !!process.env.TRAKT_CLIENT_ID,
  }));
}

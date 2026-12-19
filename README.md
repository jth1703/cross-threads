# Cross Threads

Recommendations for anime, TV, films, games, music, books, podcasts, gigs and more, based on what you already like across Spotify, Netflix, Crunchyroll, Steam, Letterboxd, Goodreads and others. Anyone can use it without an account. Each visitor's data stays in their own browser.

## What you need

- An Anthropic API key (this pays for the recommendations)
- A free Vercel account to host the site
- Optional: a Spotify developer app, a Steam Web API key, a Last.fm API key

## Deploy

1. **Anthropic key.** At https://console.anthropic.com create an API key. Under Billing, set a monthly spend limit so a busy month can't surprise you.
2. **Vercel.** At https://vercel.com, choose Add New, Project, and import `jth1703/cross-threads` from GitHub. Leave the build settings as they are.
3. **Environment variables.** In the Vercel project, open Settings, Environment Variables, and add:

   | Name | Needed? | What it does |
   |---|---|---|
   | `ANTHROPIC_API_KEY` | Yes | Lets the site ask Claude for picks |
   | `ACCESS_CODE` | Recommended | Visitors type this code once before the site will use your credit |
   | `RATE_LIMIT_PER_HOUR` | Optional | Claude requests each visitor may make per hour (default 30) |
   | `SPOTIFY_CLIENT_ID` | Optional | Turns on "Log in with Spotify" |
   | `STEAM_API_KEY` | Optional | Import a Steam library by profile name. Free at https://steamcommunity.com/dev/apikey |
   | `LASTFM_API_KEY` | Optional | Import Last.fm listening by username. Free at https://www.last.fm/api/account/create |
   | `MAL_CLIENT_ID` | Optional | Import MyAnimeList by username. Free at https://myanimelist.net/apiconfig |
| `TRAKT_CLIENT_ID` | Optional | Import Trakt by username. Free at https://trakt.tv/oauth/applications/new |
| `CLAUDE_MODEL` | Optional | Defaults to `claude-opus-5-5` |

4. Redeploy after adding variables (Deployments, the latest one, Redeploy).

## Spotify login (optional)

1. At https://developer.spotify.com/dashboard create an app and tick Web API.
2. Add the redirect URIs `https://<your-site>.vercel.app/` and `http://127.0.0.1:3000/`.
3. Copy the Client ID into `SPOTIFY_CLIENT_ID`. No secret is needed.
4. Spotify limits new apps to 5 users, and the app owner needs Premium. Add each person under User Management. Everyone else can upload their Spotify data download instead (Spotify, Account, Privacy, Download your data).

## Run it on your computer

```
npm install
cp .env.example .env   # then fill in ANTHROPIC_API_KEY
npm run dev            # http://127.0.0.1:3000
```

## How services connect

- **Live login:** Spotify.
- **Username import:** Steam, AniList, MyAnimeList, Letterboxd, Goodreads, Last.fm, Trakt.
- **Drop a file:** drag any export (Netflix, Letterboxd, Goodreads, MyAnimeList, Spotify data, YouTube Takeout, Last.fm, Trakt) onto the drop box and the site works out what it is.
- **Paste anything:** copy a list from any app or web page (Crunchyroll history, PlayStation, Xbox, Switch) and Claude pulls out the titles.

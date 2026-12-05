# Michis

A mobile-first PWA logic game: place exactly one cat in every row, column and colored region,
with no two cats touching (diagonals included). Every level has a single solution. Includes a
daily puzzle and friend groups with an asynchronous leaderboard.

## Run

```sh
npm start            # http://localhost:3000, no dependencies (Node 22+)
```

Environment: `PORT` (default 3000), `DATA_DIR` (default `./data`, holds `db.json`),
`PUBLIC_DIR` (default `./public`).

## Test

```sh
npm test             # node --test (server API + level tools)
```

## Regenerate levels

```sh
node tools/gen-levels.mjs
```

Writes `public/levels/campaign.json` and `public/levels/daily.json`.

## Caching and builds

At startup the server hashes every file under `public/` into a `BUILD` id. `index.html` and `sw.js`
are served with `%BUILD%` replaced and `no-cache`; the app loads everything else from
`/v/<BUILD>/...` (immutable, cached for a year), so every deploy gets fresh URLs and a CDN such as
Cloudflare cannot serve stale scripts or styles. The service worker cache name also derives from
`BUILD`: there is nothing to bump by hand. New files only need adding to the precache list in
`public/sw.js` if they should work offline from the first visit.

## Deploy

Docker image based on `node:22-alpine`, listens on port 3000, health check at `/health`.
Mount a persistent volume at `/data`: it stores all players, groups and daily results.

```sh
docker build -t michis .
docker run -p 3000:3000 -v michis-data:/data michis
```

## Credits

Sound effects are CC0 recordings by Kenney, IgnasD, AntumDeluge and Kerzoven; see `public/sounds/CREDITS.md`.

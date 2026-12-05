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

## Deploy

Docker image based on `node:22-alpine`, listens on port 3000, health check at `/health`.
Mount a persistent volume at `/data`: it stores all players, groups and daily results.

```sh
docker build -t michis .
docker run -p 3000:3000 -v michis-data:/data michis
```

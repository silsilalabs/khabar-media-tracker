# Khabar

Khabar is the portal for people who use the Ghar Jellyfin media server: one place to see whether services are up, follow media requests, find what's new, and get recommendations. It is part of the Ghar homelab family, published by Silsila Labs.

Sign-in with Jellyfin works; live status and dashboard data are next. Features land in the order of the roadmap below.

## How it fits together

- **Web app** (`src/`): React, TypeScript and Vite, built on the shared [Silsila Labs UI](https://github.com/silsilalabs/ui) library (`@silsilalabs/ui`, pinned to an exact version) with its Khabar brand theme. Khabar's own CSS in `src/styles.css` only sets page widths and keeps the brand icon light in dark themes.
- **Server** (`server/`): a small [Hono](https://hono.dev) app on Node. It serves the built web app and Khabar's `/api`, and is the only part that talks to Jellyfin, Jellyseerr and Uptime Kuma, so API keys and internal addresses never reach the browser. Node runs the TypeScript directly; there is no server build step.
- **Hosting**: the web app is on Vercel at khabar.silsilalabs.com. The server runs in Docker on the homelab and is published through Cloudflare Tunnel at `khabar-api.silsilalabs.com`. `vercel.json` forwards `/api/*` from the site to it, so the browser only ever talks to khabar.silsilalabs.com and session cookies stay on that domain.
- **Sign-in**: people use their Jellyfin username and password, which the server checks with Jellyfin and never stores. The browser gets a random session cookie that lasts 30 days; SQLite keeps only a hash of it and the user's Jellyfin token, encrypted with a key made from `SESSION_SECRET`. Khabar asks Jellyfin again every 15 minutes, so removed users and changed admin rights carry over. Five wrong passwords pause that username for 15 minutes.
- **Data**: SQLite through Node's built-in `node:sqlite`, in `DATA_DIR/khabar.sqlite`. Only Khabar's own data lives here (sessions, announcements, settings). Migrations are in `server/db.ts`.

## Develop

Install Node 24 (see `.nvmrc`), then:

```sh
npm ci
cp .env.example .env        # optional; everything can stay empty in development
npm run dev:server          # API on http://localhost:3000
npm run dev                 # web app on http://localhost:5173, forwards /api
```

Run `npm run check` before pushing. CI runs the same formatting check, tests, typecheck and build, and also builds the Docker image and checks that it answers `/api/health`.

To run your local changes in Docker, build the image from the checkout instead of pulling it: `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`.

Branches use `feat/`, `fix/`, `chore/`, `docs/`, `refactor/` or `test/`.

## Deploy

Khabar has two parts. Set up the homelab server first, then the Vercel site.

### Server on the homelab

Khabar's image is published to GitHub Container Registry as `ghcr.io/silsilalabs/khabar-media-tracker` on every push to `main`, for amd64 and arm64. The homelab pulls it, so you don't need to clone or build anything.

1. On the homelab machine, make a folder and download the compose file and the example config:

   ```sh
   mkdir -p ~/khabar && cd ~/khabar
   curl -fsSLO https://raw.githubusercontent.com/silsilalabs/khabar-media-tracker/main/docker-compose.yml
   curl -fsSL -o .env https://raw.githubusercontent.com/silsilalabs/khabar-media-tracker/main/.env.example
   openssl rand -hex 32        # paste into SESSION_SECRET in .env
   ```

   Fill in the Jellyfin, Jellyseerr and Uptime Kuma settings in `.env` with the addresses Khabar can reach on your Docker network (for example `http://jellyfin:8096`).

2. In `docker-compose.yml`, set the `media` network name to the network your Jellyfin, Jellyseerr, Uptime Kuma and `cloudflared` containers share.

3. Pull the image and start it:

   ```sh
   docker compose pull
   docker compose up -d
   curl http://127.0.0.1:3000/api/health   # {"ok":true}
   ```

   If the package on GHCR is private, `docker compose pull` fails with "denied" until you sign in once with a GitHub personal access token (classic) that has the `read:packages` scope: `docker login ghcr.io -u <your GitHub username>`.

4. In Cloudflare Zero Trust, open your tunnel and add a public hostname: `khabar-api.silsilalabs.com` pointing to `http://khabar:3000`. Cloudflare creates the DNS record for you. Check it with `curl https://khabar-api.silsilalabs.com/api/health`.

To update the server: `docker compose pull && docker compose up -d`. Each push to `main` publishes a new `:latest`, and a tool such as Watchtower can do this for you if you'd rather not run it by hand. To hold a version, change `:latest` in `docker-compose.yml` to a `:sha-<commit>` tag from the package page. The database lives in the `khabar-data` Docker volume and survives updates. To back it up:

```sh
docker compose exec khabar node -e "new (require('node:sqlite').DatabaseSync)('/data/khabar.sqlite').exec(\"VACUUM INTO '/data/backup.sqlite'\")"
docker compose cp khabar:/data/backup.sqlite ./khabar-backup.sqlite
```

### Site on Vercel

The Vercel project `khabar` builds every push to `main` (`vercel.json` sets the build and the `/api` forward). It serves khabar.silsilalabs.com, which needs one Cloudflare DNS record: CNAME `khabar` to `cname.vercel-dns.com`, proxy off.

If you change the API hostname, update the `destination` in `vercel.json` to match.

## Configuration

All settings are in `.env` (see `.env.example`). Changing `SESSION_SECRET` signs everyone out. Khabar refuses to start in production with a missing or short `SESSION_SECRET`, a malformed URL, or half of a paired setting (Jellyseerr URL without its key, Uptime Kuma URL without its status page).

## Roadmap

**Phase 1 (MVP)**

1. Public status page from Uptime Kuma.
2. Sign in with Jellyfin (`AuthenticateByName`), with a Khabar session cookie. Jellyfin admins are Khabar admins.
3. Personal dashboard: my requests, recently added, continue watching.

**Phase 2**: recommendations from watch history, admin notice board, notifications when a request is available, "report a problem" on an item.

**Phase 3**: admin view (now playing, transcodes, storage), invite flow with a getting-started guide, "leaving soon" list.

The MVP is done when it runs at khabar.silsilalabs.com with Jellyfin sign-in, live status and dashboard data, `.env` config, and this deploy guide.

## Design system

Khabar uses `@silsilalabs/ui` with the `khabar` (Cinema Claret) brand via `<ThemeProvider brand="khabar">`. Shared tokens and components are updated through normal npm releases tracked by `.github/dependabot.yml`.

## License

GPL-3.0. See [LICENSE](LICENSE).

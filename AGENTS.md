# Khabar guidance

- Khabar is a portal for users of the Ghar Jellyfin server. Read `README.md` for the architecture and roadmap.
- The web app is hosted on Vercel; the server runs on the homelab at khabar-api.silsilalabs.com, and `vercel.json` forwards `/api/*` there. Don't add Vercel functions or move server code to Vercel.
- The browser only calls Khabar's own `/api`. All calls to Jellyfin, Jellyseerr and Uptime Kuma go through `server/`. Never put a service URL, API key, or Jellyfin token in client code, a `VITE_` variable, or an API response.
- Read Uptime Kuma's status page or API; don't rebuild monitoring. Keep media, users and requests in Jellyfin/Jellyseerr; SQLite is only for Khabar's own data.
- Add settings to `server/config.ts`, validate them there, and document them in `.env.example` and the README.
- Add database changes as a new entry at the end of `migrations` in `server/db.ts`. Never edit a shipped migration.
- Server code runs as TypeScript directly in Node: use only erasable syntax (no enums, namespaces, or parameter properties) and include the `.ts` extension in relative server imports.
- Use `@silsilalabs/ui` from [silsilalabs/ui](https://github.com/silsilalabs/ui) (`brand="khabar"`) for shared tokens, typography, colors, spacing, accessibility, and React components. Import `@silsilalabs/ui/styles.css` ahead of `src/styles.css`, prefer semantic `--sl-*` variables, and extend library components by wrapping or using slots rather than copying library source.
- Use synthetic data in tests, never real users, watch history, or keys.
- Branches: `feat/`, `fix/`, `chore/`, `docs/`, `refactor/`, `test/`.
- Run `npm ci` then `npm run check` before opening a PR. If you touch the server or Dockerfile, also run `docker build .`. Smoke-test UI changes at phone and desktop widths, in both themes, with the keyboard.
- The homelab pulls the image that `.github/workflows/publish.yml` publishes to GHCR for amd64 and arm64. Keep the Dockerfile building on both, and keep `docker-compose.yml` pull-only; local builds go through `docker-compose.build.yml`.

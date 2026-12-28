import type { DatabaseSync } from "node:sqlite";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { publicConfigFrom } from "./config.ts";
import type { Config } from "./config.ts";
import { sessionRoutes } from "./session-routes.ts";

// All calls to Jellyfin, Jellyseerr and Uptime Kuma happen on this server, so
// API keys and service addresses never reach the browser.
export function createApp(
  config: Config,
  db: DatabaseSync,
  { now = Date.now }: { now?: () => number } = {},
) {
  const app = new Hono();
  app.use("*", secureHeaders());

  app.get("/api/health", (c) => {
    try {
      db.prepare("SELECT 1").get();
      return c.json({ ok: true });
    } catch {
      return c.json({ ok: false }, 503);
    }
  });

  app.get("/api/config", (c) => c.json(publicConfigFrom(config)));

  app.route("/api/session", sessionRoutes(config, db, now));

  app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

  return app;
}

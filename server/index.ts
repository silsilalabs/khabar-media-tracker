import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app.ts";
import { ConfigError, configFrom } from "./config.ts";
import { openDatabase } from "./db.ts";

let config;
try {
  config = configFrom(process.env);
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(`Khabar config error: ${error.message}`);
    process.exit(1);
  }
  throw error;
}

const db = openDatabase(config.dataDir);
const app = createApp(config, db);

// In production the same server hands out the built web app from dist/.
app.use("/*", serveStatic({ root: "./dist" }));

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`Khabar listening on http://localhost:${info.port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

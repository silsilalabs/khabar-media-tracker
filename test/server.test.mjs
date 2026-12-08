import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/app.ts";
import { configFrom } from "../server/config.ts";
import { migrate, openDatabase } from "../server/db.ts";

test("migrations create Khabar's tables and are safe to re-run", () => {
  const db = openDatabase(":memory:");
  const tables = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    )
    .all()
    .map((row) => row.name)
    .filter((name) => !name.startsWith("sqlite_"));
  assert.deepEqual(tables, ["announcements", "sessions", "settings"]);
  assert.equal(migrate(db), 1);
  db.close();
});

test("health and public config answer; unknown API paths are 404", async () => {
  const db = openDatabase(":memory:");
  const app = createApp(configFrom({}), db);

  const health = await app.request("/api/health");
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true });

  const config = await app.request("/api/config");
  assert.equal(config.status, 200);
  assert.equal((await config.json()).integrations.jellyfin, false);

  const missing = await app.request("/api/nope");
  assert.equal(missing.status, 404);
  db.close();
});

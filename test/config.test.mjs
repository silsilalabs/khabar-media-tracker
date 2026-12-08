import test from "node:test";
import assert from "node:assert/strict";
import { ConfigError, configFrom, publicConfigFrom } from "../server/config.ts";

test("an empty environment runs in development with no integrations", () => {
  const config = configFrom({});
  assert.equal(config.port, 3000);
  assert.equal(config.jellyfin, null);
  assert.equal(config.jellyseerr, null);
  assert.equal(config.uptimeKuma, null);
});

test("production refuses a missing or short session secret", () => {
  assert.throws(() => configFrom({ NODE_ENV: "production" }), ConfigError);
  assert.throws(
    () => configFrom({ NODE_ENV: "production", SESSION_SECRET: "short" }),
    ConfigError,
  );
  const config = configFrom({
    NODE_ENV: "production",
    SESSION_SECRET: "x".repeat(32),
  });
  assert.equal(config.sessionSecret.length, 32);
});

test("service URLs must be http(s) and lose trailing slashes", () => {
  const config = configFrom({ JELLYFIN_URL: "http://jellyfin:8096/" });
  assert.deepEqual(config.jellyfin, { url: "http://jellyfin:8096" });
  assert.throws(() => configFrom({ JELLYFIN_URL: "jellyfin" }), ConfigError);
  assert.throws(
    () => configFrom({ JELLYFIN_URL: "ftp://jellyfin" }),
    ConfigError,
  );
});

test("paired settings must be set together", () => {
  assert.throws(
    () => configFrom({ JELLYSEERR_URL: "http://jellyseerr:5055" }),
    ConfigError,
  );
  assert.throws(
    () => configFrom({ UPTIME_KUMA_STATUS_PAGE: "ghar" }),
    ConfigError,
  );
});

test("the browser sees which services are connected, never keys or addresses", () => {
  const config = configFrom({
    JELLYSEERR_URL: "http://jellyseerr:5055",
    JELLYSEERR_API_KEY: "synthetic-test-key",
    UPTIME_KUMA_URL: "http://uptime-kuma:3001",
    UPTIME_KUMA_STATUS_PAGE: "ghar",
  });
  const publicConfig = publicConfigFrom(config);
  assert.deepEqual(publicConfig, {
    integrations: { jellyfin: false, jellyseerr: true, uptimeKuma: true },
  });
  const text = JSON.stringify(publicConfig);
  assert.ok(!text.includes("synthetic-test-key"));
  assert.ok(!text.includes("jellyseerr:5055"));
});

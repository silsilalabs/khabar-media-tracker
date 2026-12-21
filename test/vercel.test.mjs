import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const config = JSON.parse(
  await readFile(new URL("../vercel.json", import.meta.url), "utf8"),
);

test("Vercel forwards only /api, over HTTPS, to the homelab server", () => {
  assert.equal(config.rewrites.length, 1);
  const [rewrite] = config.rewrites;
  assert.equal(rewrite.source, "/api/:path*");
  const destination = new URL(rewrite.destination.replace(":path*", "x"));
  assert.equal(destination.protocol, "https:");
  assert.equal(destination.pathname, "/api/x");
});

test("Vercel sends the same security headers the server used to", () => {
  // The homelab server adds these with Hono's secureHeaders(); the site's own
  // pages now come from Vercel, so vercel.json has to set them instead.
  const [rule] = config.headers;
  const sent = new Map(rule.headers.map(({ key, value }) => [key, value]));
  assert.equal(sent.get("X-Content-Type-Options"), "nosniff");
  assert.equal(sent.get("X-Frame-Options"), "SAMEORIGIN");
  assert.equal(sent.get("Referrer-Policy"), "no-referrer");
  assert.equal(sent.get("Cross-Origin-Opener-Policy"), "same-origin");
  assert.ok(new RegExp(`^${rule.source}$`).test("/"));
  assert.ok(!new RegExp(`^${rule.source}$`).test("/api/health"));
});

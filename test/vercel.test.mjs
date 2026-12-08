import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Vercel forwards only /api, over HTTPS, to the homelab server", async () => {
  const config = JSON.parse(
    await readFile(new URL("../vercel.json", import.meta.url), "utf8"),
  );
  assert.equal(config.rewrites.length, 1);
  const [rewrite] = config.rewrites;
  assert.equal(rewrite.source, "/api/:path*");
  const destination = new URL(rewrite.destination.replace(":path*", "x"));
  assert.equal(destination.protocol, "https:");
  assert.equal(destination.pathname, "/api/x");
});

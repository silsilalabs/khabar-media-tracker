import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/app.ts";
import { configFrom } from "../server/config.ts";
import { openDatabase } from "../server/db.ts";
import { startFakeJellyfin } from "./support/fake-jellyfin.mjs";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

async function setup(t, env = {}) {
  const jellyfin = await startFakeJellyfin();
  const db = openDatabase(":memory:");
  const clock = { now: Date.parse("2026-01-01T00:00:00Z") };
  const app = createApp(
    configFrom({ JELLYFIN_URL: jellyfin.url, ...env }),
    db,
    { now: () => clock.now },
  );
  t.after(async () => {
    await jellyfin.close();
    db.close();
  });

  const signIn = (username, password) =>
    app.request("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
  const cookieOf = (response) =>
    response.headers.get("set-cookie")?.split(";")[0];
  const session = async (cookie) => {
    const response = await app.request("/api/session", {
      headers: cookie ? { cookie } : {},
    });
    assert.equal(response.status, 200);
    return (await response.json()).user;
  };
  const signOut = (cookie) =>
    app.request("/api/session", { method: "DELETE", headers: { cookie } });
  return { jellyfin, db, clock, app, signIn, signOut, cookieOf, session };
}

test("a Jellyfin user signs in and stays signed in through the cookie", async (t) => {
  const { signIn, cookieOf, session } = await setup(t);
  const response = await signIn("amina", "pass-amina");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    user: { name: "Amina", isAdmin: false },
  });
  assert.deepEqual(await session(cookieOf(response)), {
    name: "Amina",
    isAdmin: false,
  });
});

test("a Jellyfin admin is a Khabar admin", async (t) => {
  const { signIn } = await setup(t);
  const response = await signIn("admin", "pass-admin");
  assert.equal((await response.json()).user.isAdmin, true);
});

test("no cookie, or a made-up one, means signed out", async (t) => {
  const { session } = await setup(t);
  assert.equal(await session(), null);
  assert.equal(await session("khabar_session=made-up"), null);
});

test("over HTTPS the cookie is host-only, Secure, HttpOnly and SameSite", async (t) => {
  const { signIn, cookieOf, session } = await setup(t, {
    PUBLIC_URL: "https://khabar.example",
  });
  const response = await signIn("amina", "pass-amina");
  const header = response.headers.get("set-cookie");
  assert.match(header, /^__Host-khabar_session=/);
  for (const part of ["Secure", "HttpOnly", "SameSite=Lax", "Path=/"]) {
    assert.ok(header.includes(part), `${part} is missing from ${header}`);
  }
  assert.ok(!/domain=/i.test(header));
  assert.equal((await session(cookieOf(response))).name, "Amina");
});

test("session answers are never cached", async (t) => {
  const { app, signIn } = await setup(t);
  const read = await app.request("/api/session");
  assert.equal(read.headers.get("cache-control"), "no-store");
  const write = await signIn("amina", "pass-amina");
  assert.equal(write.headers.get("cache-control"), "no-store");
});

test("a wrong password is refused without a cookie", async (t) => {
  const { signIn } = await setup(t);
  const response = await signIn("amina", "wrong");
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "wrong_credentials" });
  assert.equal(response.headers.get("set-cookie"), null);
});

test("an account Jellyfin won't let in is told so", async (t) => {
  const { jellyfin, signIn } = await setup(t);
  jellyfin.users.get("amina").disabled = true;
  const response = await signIn("amina", "pass-amina");
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "not_allowed" });
});

test("sign-in reports Jellyfin being down or broken as unavailable", async (t) => {
  const { jellyfin, signIn } = await setup(t);
  jellyfin.status = 500;
  const broken = await signIn("amina", "pass-amina");
  assert.equal(broken.status, 502);
  assert.deepEqual(await broken.json(), { error: "jellyfin_unavailable" });
  await jellyfin.close();
  assert.equal((await signIn("amina", "pass-amina")).status, 502);
});

test("sign-in without Jellyfin configured says so", async (t) => {
  const { signIn } = await setup(t, { JELLYFIN_URL: "" });
  const response = await signIn("amina", "pass-amina");
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "jellyfin_not_configured" });
});

test("sign-in only accepts JSON, so other sites can't post a form to it", async (t) => {
  const { app, jellyfin } = await setup(t);
  const response = await app.request("/api/session", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: JSON.stringify({ username: "amina", password: "pass-amina" }),
  });
  assert.equal(response.status, 415);
  assert.equal(jellyfin.attempts, 0);
});

test("malformed and oversized sign-in bodies never reach Jellyfin", async (t) => {
  const { app, jellyfin, signIn } = await setup(t);
  for (const body of ["{", "null", "[]", '{"username":"amina"}']) {
    const response = await app.request("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    assert.equal(response.status, 400, body);
  }
  assert.equal((await signIn("   ", "x")).status, 400);
  assert.equal((await signIn("amina", "x".repeat(20_000))).status, 413);
  assert.equal(jellyfin.attempts, 0);
});

test("five wrong passwords pause that username for 15 minutes", async (t) => {
  const { jellyfin, clock, signIn } = await setup(t);
  for (let i = 0; i < 5; i++) {
    assert.equal((await signIn("amina", "wrong")).status, 401);
  }
  const paused = await signIn(" AMINA ", "pass-amina");
  assert.equal(paused.status, 429);
  assert.deepEqual(await paused.json(), { error: "too_many_attempts" });
  assert.equal(paused.headers.get("retry-after"), "900");
  assert.equal(jellyfin.attempts, 5);
  assert.equal((await signIn("admin", "pass-admin")).status, 200);

  clock.now += 15 * MINUTE;
  assert.equal((await signIn("amina", "pass-amina")).status, 200);
});

test("guesses sent all at once are limited too", async (t) => {
  const { jellyfin, signIn } = await setup(t);
  await Promise.all(Array.from({ length: 20 }, () => signIn("amina", "wrong")));
  assert.equal(jellyfin.attempts, 5);
});

test("Jellyfin outages and successful sign-ins don't use up attempts", async (t) => {
  const { jellyfin, signIn } = await setup(t);
  jellyfin.status = 500;
  for (let i = 0; i < 6; i++) await signIn("amina", "pass-amina");
  jellyfin.status = null;
  for (let i = 0; i < 4; i++) await signIn("amina", "wrong");
  assert.equal((await signIn("amina", "pass-amina")).status, 200);
  for (let i = 0; i < 5; i++) {
    assert.equal((await signIn("amina", "wrong")).status, 401);
  }
});

test("signing out ends the Khabar session and the Jellyfin one", async (t) => {
  const { jellyfin, signIn, signOut, cookieOf, session } = await setup(t);
  const cookie = cookieOf(await signIn("amina", "pass-amina"));
  assert.equal(jellyfin.tokens.size, 1);

  const response = await signOut(cookie);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), /Max-Age=0/);
  assert.equal(await session(cookie), null);
  assert.equal(jellyfin.tokens.size, 0);
});

test("signing out works while Jellyfin is down", async (t) => {
  const { jellyfin, signIn, signOut, cookieOf, session } = await setup(t);
  const cookie = cookieOf(await signIn("amina", "pass-amina"));
  await jellyfin.close();
  assert.equal((await signOut(cookie)).status, 200);
  assert.equal(await session(cookie), null);
});

test("signing in on a second device keeps the first signed in", async (t) => {
  const { clock, signIn, cookieOf, session } = await setup(t);
  const phone = cookieOf(await signIn("amina", "pass-amina"));
  const laptop = cookieOf(await signIn("amina", "pass-amina"));
  assert.notEqual(phone, laptop);
  clock.now += 16 * MINUTE;
  assert.equal((await session(phone)).name, "Amina");
  assert.equal((await session(laptop)).name, "Amina");
});

test("sessions end after 30 days, and the next sign-in clears them out", async (t) => {
  const { jellyfin, db, clock, signIn, cookieOf, session } = await setup(t);
  const cookie = cookieOf(await signIn("amina", "pass-amina"));
  clock.now += 30 * DAY - MINUTE;
  assert.equal((await session(cookie)).name, "Amina");
  clock.now += MINUTE;
  assert.equal(await session(cookie), null);

  await signIn("admin", "pass-admin");
  const { count } = db.prepare("SELECT count(*) AS count FROM sessions").get();
  assert.equal(count, 1);
  assert.deepEqual(
    [...jellyfin.tokens.values()].map((held) => held.user.name),
    ["Admin"],
  );
});

test("changes in Jellyfin reach an open session within 15 minutes", async (t) => {
  const { jellyfin, clock, signIn, cookieOf, session } = await setup(t);
  const cookie = cookieOf(await signIn("admin", "pass-admin"));
  jellyfin.users.get("admin").admin = false;
  clock.now += 15 * MINUTE;
  assert.equal((await session(cookie)).isAdmin, false);

  jellyfin.tokens.clear();
  clock.now += 15 * MINUTE;
  assert.equal(await session(cookie), null);
});

test("a Jellyfin outage doesn't sign people out", async (t) => {
  const { jellyfin, clock, signIn, cookieOf, session } = await setup(t);
  const cookie = cookieOf(await signIn("amina", "pass-amina"));
  clock.now += 15 * MINUTE;
  jellyfin.status = 503;
  assert.equal((await session(cookie)).name, "Amina");
});

test("the database holds neither the cookie nor a readable Jellyfin token", async (t) => {
  const { jellyfin, db, signIn, cookieOf } = await setup(t);
  const cookie = cookieOf(await signIn("amina", "pass-amina"));
  const stored = JSON.stringify(db.prepare("SELECT * FROM sessions").all());
  const [token] = jellyfin.tokens.keys();
  assert.ok(!stored.includes(cookie.split("=")[1]));
  assert.ok(!stored.includes(token));
  assert.ok(!stored.includes("pass-amina"));
});

test("signing in again replaces that browser's old session", async (t) => {
  const { app, jellyfin, signIn, cookieOf, session } = await setup(t);
  const old = cookieOf(await signIn("amina", "pass-amina"));
  const response = await app.request("/api/session", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: old },
    body: JSON.stringify({ username: "admin", password: "pass-admin" }),
  });
  assert.equal((await session(cookieOf(response))).name, "Admin");
  assert.equal(await session(old), null);
  assert.equal(jellyfin.tokens.size, 1);
});

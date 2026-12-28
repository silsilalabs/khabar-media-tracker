import type { DatabaseSync } from "node:sqlite";
import { Hono } from "hono";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createAttemptLimiter } from "./attempts.ts";
import type { Config } from "./config.ts";
import { createJellyfin } from "./jellyfin.ts";
import { SESSION_SECONDS, createSessions } from "./sessions.ts";
import type { SessionUser } from "./sessions.ts";

const failures = {
  wrong_credentials: { error: "wrong_credentials", status: 401 },
  not_allowed: { error: "not_allowed", status: 403 },
  unavailable: { error: "jellyfin_unavailable", status: 502 },
} as const;

// GET /api/session says who is signed in, POST signs in, DELETE signs out.
export function sessionRoutes(
  config: Config,
  db: DatabaseSync,
  now: () => number,
) {
  const sessions = config.jellyfin
    ? createSessions(
        db,
        config.sessionSecret,
        createJellyfin(config.jellyfin.url),
        now,
      )
    : null;
  const attempts = createAttemptLimiter(now);

  // The __Host- prefix makes browsers insist on Secure and refuse the cookie
  // from any other subdomain. It needs HTTPS, so development goes without.
  const secure = config.publicUrl.startsWith("https:");
  const cookieName = secure ? "__Host-khabar_session" : "khabar_session";
  const cookieOptions = {
    path: "/",
    httpOnly: true,
    secure,
    sameSite: "Lax",
  } as const;

  async function endCurrent(c: Context) {
    const cookie = getCookie(c, cookieName);
    if (sessions && cookie) await sessions.signOut(cookie);
  }

  const routes = new Hono();
  routes.use("*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });

  routes.get("/", async (c) => {
    const cookie = getCookie(c, cookieName);
    if (!sessions || !cookie) return c.json({ user: null });
    const user = await sessions.userFor(cookie);
    if (!user) deleteCookie(c, cookieName, cookieOptions);
    return c.json({ user: user && publicUser(user) });
  });

  routes.post(
    "/",
    async (c, next) => {
      // Another site can only send JSON here after a CORS preflight, which
      // Khabar never approves.
      const type = c.req.header("content-type")?.split(";")[0].trim();
      if (type?.toLowerCase() !== "application/json") {
        return c.json({ error: "json_required" }, 415);
      }
      await next();
    },
    bodyLimit({
      maxSize: 10 * 1024,
      onError: (c) => c.json({ error: "too_large" }, 413),
    }),
    async (c) => {
      if (!sessions) return c.json({ error: "jellyfin_not_configured" }, 503);

      const credentials = credentialsFrom(await c.req.json().catch(() => null));
      if (!credentials) return c.json({ error: "invalid_request" }, 400);
      const { username, password } = credentials;

      const wait = attempts.take(username);
      if (wait > 0) {
        c.header("Retry-After", String(wait));
        return c.json({ error: "too_many_attempts" }, 429);
      }

      const result = await sessions.signIn(username, password);
      if (!result.ok) {
        if (result.reason === "unavailable") attempts.giveBack(username);
        const { error, status } = failures[result.reason];
        return c.json({ error }, status);
      }
      attempts.clear(username);
      await endCurrent(c);
      setCookie(c, cookieName, result.cookie, {
        ...cookieOptions,
        maxAge: SESSION_SECONDS,
      });
      return c.json({ user: publicUser(result.user) });
    },
  );

  routes.delete("/", async (c) => {
    await endCurrent(c);
    deleteCookie(c, cookieName, cookieOptions);
    return c.json({ user: null });
  });

  return routes;
}

function publicUser({ name, isAdmin }: SessionUser) {
  return { name, isAdmin };
}

// An empty password is passed on: Jellyfin allows accounts without one.
function credentialsFrom(body: unknown) {
  if (typeof body !== "object" || body === null) return null;
  const { username, password } = body as Record<string, unknown>;
  if (typeof username !== "string" || typeof password !== "string") return null;
  const name = username.trim();
  if (!name || name.length > 256) return null;
  return { username: name, password };
}

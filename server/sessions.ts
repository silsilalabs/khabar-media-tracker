import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  randomUUID,
} from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Jellyfin, JellyfinUser, SignInResult } from "./jellyfin.ts";

export const SESSION_SECONDS = 30 * 24 * 60 * 60;
const RECHECK_MS = 15 * 60_000;

export type SessionUser = JellyfinUser;

type Row = {
  id: string;
  jellyfin_user_id: string;
  jellyfin_device_id: string;
  jellyfin_token: string;
  user_name: string;
  is_admin: number;
  checked_at: number;
};

// The browser holds a random value. The database holds only a keyed hash of it,
// plus the Jellyfin token encrypted, so a copied database signs nobody in.
export function createSessions(
  db: DatabaseSync,
  secret: string,
  jellyfin: Jellyfin,
  now: () => number,
) {
  const key = (purpose: string) =>
    Buffer.from(hkdfSync("sha256", secret, "", `khabar ${purpose}`, 32));
  const idKey = key("session id");
  const tokenKey = key("jellyfin token");
  const idFor = (cookie: string) =>
    createHmac("sha256", idKey).update(cookie).digest("hex");

  function rowFor(cookie: string): Row | undefined {
    return db
      .prepare("SELECT * FROM sessions WHERE id = ? AND expires_at > ?")
      .get(idFor(cookie), now()) as Row | undefined;
  }

  async function end(row: Row) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(row.id);
    const token = decrypt(tokenKey, row.id, row.jellyfin_token);
    if (token) await jellyfin.signOut(row.jellyfin_device_id, token);
  }

  return {
    async signIn(
      username: string,
      password: string,
    ): Promise<
      | { ok: true; user: SessionUser; cookie: string }
      | Extract<SignInResult, { ok: false }>
    > {
      const deviceId = randomUUID();
      const result = await jellyfin.signIn(username, password, deviceId);
      if (!result.ok) return result;

      const cookie = randomBytes(32).toString("base64url");
      const id = idFor(cookie);
      db.prepare(
        `INSERT INTO sessions (id, jellyfin_user_id, jellyfin_device_id,
           jellyfin_token, user_name, is_admin, created_at, checked_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        result.user.id,
        deviceId,
        encrypt(tokenKey, id, result.token),
        result.user.name,
        result.user.isAdmin ? 1 : 0,
        now(),
        now(),
        now() + SESSION_SECONDS * 1000,
      );

      const expired = db
        .prepare("SELECT * FROM sessions WHERE expires_at <= ?")
        .all(now()) as Row[];
      await Promise.all(expired.map(end));
      return { ok: true, user: result.user, cookie };
    },

    // Asks Jellyfin again every 15 minutes, so removed users and changed admin
    // rights reach Khabar. If Jellyfin is down, the session carries on.
    async userFor(cookie: string): Promise<SessionUser | null> {
      const row = rowFor(cookie);
      if (!row) return null;
      const user = {
        id: row.jellyfin_user_id,
        name: row.user_name,
        isAdmin: row.is_admin === 1,
      };
      if (now() - row.checked_at < RECHECK_MS) return user;

      const token = decrypt(tokenKey, row.id, row.jellyfin_token);
      if (!token) {
        await end(row);
        return null;
      }
      db.prepare("UPDATE sessions SET checked_at = ? WHERE id = ?").run(
        now(),
        row.id,
      );
      const result = await jellyfin.check(row.jellyfin_device_id, token);
      if (result.status === "unavailable") return user;
      if (result.status === "ended") {
        db.prepare("DELETE FROM sessions WHERE id = ?").run(row.id);
        return null;
      }
      db.prepare(
        "UPDATE sessions SET user_name = ?, is_admin = ? WHERE id = ?",
      ).run(result.user.name, result.user.isAdmin ? 1 : 0, row.id);
      return result.user;
    },

    async signOut(cookie: string): Promise<void> {
      const row = rowFor(cookie);
      if (row) await end(row);
    },
  };
}

function encrypt(key: Buffer, sessionId: string, value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(sessionId));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

function decrypt(
  key: Buffer,
  sessionId: string,
  stored: string,
): string | null {
  try {
    const bytes = Buffer.from(stored, "base64");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      bytes.subarray(0, 12),
      { authTagLength: 16 },
    );
    decipher.setAAD(Buffer.from(sessionId));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([
      decipher.update(bytes.subarray(28)),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

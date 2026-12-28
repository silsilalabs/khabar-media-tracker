// The Jellyfin calls Khabar makes. Tokens stay on this server.

export type JellyfinUser = { id: string; name: string; isAdmin: boolean };

export type SignInResult =
  | { ok: true; user: JellyfinUser; token: string }
  | { ok: false; reason: "wrong_credentials" | "not_allowed" | "unavailable" };

// "ended" means Jellyfin no longer accepts the token: the user was removed or
// disabled, or signed this device out in Jellyfin.
export type CheckResult =
  | { status: "ok"; user: JellyfinUser }
  | { status: "ended" }
  | { status: "unavailable" };

export type Jellyfin = ReturnType<typeof createJellyfin>;

const SIGN_IN_TIMEOUT_MS = 10_000;
const BACKGROUND_TIMEOUT_MS = 3_000;

export function createJellyfin(baseUrl: string) {
  // Jellyfin keeps one token per device ID and replaces it on the next sign-in,
  // so every Khabar session needs a device ID of its own.
  function headers(deviceId: string, token?: string) {
    const parts = [
      `Client="Khabar"`,
      `Device="Khabar web"`,
      `DeviceId="${deviceId}"`,
      `Version="1"`,
    ];
    if (token) parts.push(`Token="${token}"`);
    return {
      Authorization: `MediaBrowser ${parts.join(", ")}`,
      "Content-Type": "application/json",
    };
  }

  // Never follows redirects, so a password can't be forwarded somewhere else.
  async function call(path: string, timeout: number, init: RequestInit) {
    try {
      return await fetch(`${baseUrl}${path}`, {
        ...init,
        redirect: "manual",
        signal: AbortSignal.timeout(timeout),
      });
    } catch {
      return null;
    }
  }

  return {
    async signIn(
      username: string,
      password: string,
      deviceId: string,
    ): Promise<SignInResult> {
      const response = await call(
        "/Users/AuthenticateByName",
        SIGN_IN_TIMEOUT_MS,
        {
          method: "POST",
          headers: headers(deviceId),
          body: JSON.stringify({ Username: username, Pw: password }),
        },
      );
      if (response?.status === 401) {
        return { ok: false, reason: "wrong_credentials" };
      }
      if (response?.status === 403) return { ok: false, reason: "not_allowed" };

      const body = await jsonFrom(response);
      const user = userFrom(body?.User);
      const token = body?.AccessToken;
      if (!user || typeof token !== "string" || !token) {
        return { ok: false, reason: "unavailable" };
      }
      return { ok: true, user, token };
    },

    async check(deviceId: string, token: string): Promise<CheckResult> {
      const response = await call("/Users/Me", BACKGROUND_TIMEOUT_MS, {
        headers: headers(deviceId, token),
      });
      // Jellyfin answers 400 here when the token's user no longer exists.
      if (response && [400, 401, 403].includes(response.status)) {
        return { status: "ended" };
      }
      const user = userFrom(await jsonFrom(response));
      return user ? { status: "ok", user } : { status: "unavailable" };
    },

    // Best effort: a Khabar session ends whether or not Jellyfin answers.
    async signOut(deviceId: string, token: string): Promise<void> {
      await call("/Sessions/Logout", BACKGROUND_TIMEOUT_MS, {
        method: "POST",
        headers: headers(deviceId, token),
      });
    },
  };
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function jsonFrom(response: Response | null): Promise<JsonObject | null> {
  if (!response?.ok) return null;
  try {
    const body: unknown = await response.json();
    return isObject(body) ? body : null;
  } catch {
    return null;
  }
}

function userFrom(value: unknown): JellyfinUser | null {
  if (!isObject(value)) return null;
  const { Id: id, Name: name, Policy: policy } = value;
  if (typeof id !== "string" || !id || typeof name !== "string") return null;
  return {
    id,
    name,
    isAdmin: isObject(policy) && policy.IsAdministrator === true,
  };
}

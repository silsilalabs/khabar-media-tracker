// Server-only configuration. Read once at startup from the environment (.env in
// Docker). Nothing here is ever sent to the browser except the booleans in
// publicConfigFrom().

export type Env = Record<string, string | undefined>;

export type Config = {
  port: number;
  dataDir: string;
  publicUrl: string;
  sessionSecret: string;
  jellyfin: { url: string } | null;
  jellyseerr: { url: string; apiKey: string } | null;
  uptimeKuma: { url: string; statusPageSlug: string } | null;
};

export class ConfigError extends Error {}

function trimmed(env: Env, key: string): string {
  return (env[key] ?? "").trim();
}

function optionalUrl(env: Env, key: string): string {
  const value = trimmed(env, key);
  if (!value) return "";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ConfigError(
      `${key} must be a full URL, like http://jellyfin:8096`,
    );
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ConfigError(`${key} must use http or https`);
  }
  return url.toString().replace(/\/+$/, "");
}

export function configFrom(env: Env): Config {
  const port = Number(trimmed(env, "PORT") || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigError("PORT must be a whole number from 1 to 65535");
  }

  const production = env.NODE_ENV === "production";
  const sessionSecret = trimmed(env, "SESSION_SECRET");
  if (production && sessionSecret.length < 32) {
    throw new ConfigError(
      "SESSION_SECRET must be at least 32 characters. Generate one with: openssl rand -hex 32",
    );
  }

  const jellyfinUrl = optionalUrl(env, "JELLYFIN_URL");

  const jellyseerrUrl = optionalUrl(env, "JELLYSEERR_URL");
  const jellyseerrKey = trimmed(env, "JELLYSEERR_API_KEY");
  if (Boolean(jellyseerrUrl) !== Boolean(jellyseerrKey)) {
    throw new ConfigError(
      "Set both JELLYSEERR_URL and JELLYSEERR_API_KEY, or leave both empty",
    );
  }

  const kumaUrl = optionalUrl(env, "UPTIME_KUMA_URL");
  const kumaSlug = trimmed(env, "UPTIME_KUMA_STATUS_PAGE");
  if (Boolean(kumaUrl) !== Boolean(kumaSlug)) {
    throw new ConfigError(
      "Set both UPTIME_KUMA_URL and UPTIME_KUMA_STATUS_PAGE, or leave both empty",
    );
  }

  return {
    port,
    dataDir: trimmed(env, "DATA_DIR") || "./data",
    publicUrl: optionalUrl(env, "PUBLIC_URL") || `http://localhost:${port}`,
    sessionSecret: sessionSecret || "development-only-secret-do-not-use",
    jellyfin: jellyfinUrl ? { url: jellyfinUrl } : null,
    jellyseerr: jellyseerrUrl
      ? { url: jellyseerrUrl, apiKey: jellyseerrKey }
      : null,
    uptimeKuma: kumaUrl ? { url: kumaUrl, statusPageSlug: kumaSlug } : null,
  };
}

// The only part of the configuration the browser may see.
export function publicConfigFrom(config: Config) {
  return {
    integrations: {
      jellyfin: config.jellyfin !== null,
      jellyseerr: config.jellyseerr !== null,
      uptimeKuma: config.uptimeKuma !== null,
    },
  };
}

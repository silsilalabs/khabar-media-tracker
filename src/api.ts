// Browser-side calls go only to Khabar's own /api. The server talks to Jellyfin,
// Jellyseerr and Uptime Kuma, so no service address or key is needed here.
export type PublicConfig = {
  integrations: { jellyfin: boolean; jellyseerr: boolean; uptimeKuma: boolean };
};

export async function fetchPublicConfig(): Promise<PublicConfig | null> {
  try {
    const response = await fetch("/api/config");
    if (!response.ok) return null;
    return (await response.json()) as PublicConfig;
  } catch {
    return null;
  }
}

export type SessionUser = { name: string; isAdmin: boolean };

// Null when signed out, and also when Khabar's server can't be reached.
export async function fetchSession(): Promise<SessionUser | null> {
  try {
    const response = await fetch("/api/session");
    if (!response.ok) return null;
    const body = (await response.json()) as { user: SessionUser | null };
    return body.user;
  } catch {
    return null;
  }
}

export async function signIn(
  username: string,
  password: string,
): Promise<{ user: SessionUser } | { error: string }> {
  try {
    const response = await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const body = (await response.json()) as {
      user?: SessionUser;
      error?: string;
    };
    if (response.ok && body.user) return { user: body.user };
    return { error: body.error ?? "unreachable" };
  } catch {
    return { error: "unreachable" };
  }
}

export async function signOut(): Promise<boolean> {
  try {
    return (await fetch("/api/session", { method: "DELETE" })).ok;
  } catch {
    return false;
  }
}

const signInMessages = new Map([
  ["wrong_credentials", "That username or password isn't right."],
  [
    "not_allowed",
    "Jellyfin didn't let this account in. Ask the server admin to check it.",
  ],
  [
    "too_many_attempts",
    "Too many tries for this username. Wait 15 minutes, then try again.",
  ],
  [
    "jellyfin_unavailable",
    "Khabar can't reach Jellyfin right now. Try again in a few minutes.",
  ],
  ["jellyfin_not_configured", "Jellyfin isn't connected to Khabar yet."],
]);

export function signInMessage(error: string): string {
  return (
    signInMessages.get(error) ??
    "Khabar's server isn't answering right now. Try again in a few minutes."
  );
}

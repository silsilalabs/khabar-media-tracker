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

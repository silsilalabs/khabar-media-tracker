// Limits password guessing per username. Client addresses aren't usable here:
// every request arrives through Vercel and the tunnel. Kept in memory, so a
// restart clears it.
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60_000;
const MAX_TRACKED = 10_000;

export function createAttemptLimiter(now: () => number) {
  const attempts = new Map<string, { count: number; until: number }>();
  const keyFor = (username: string) => username.trim().toLowerCase();

  function makeRoom() {
    if (attempts.size < MAX_TRACKED) return;
    for (const [key, entry] of attempts) {
      if (entry.until <= now()) attempts.delete(key);
    }
    for (const key of attempts.keys()) {
      if (attempts.size < MAX_TRACKED) break;
      attempts.delete(key);
    }
  }

  return {
    // Counts an attempt before the password is checked, so guesses sent in
    // parallel are limited too. Returns the seconds to wait, or 0 to go ahead.
    take(username: string): number {
      const key = keyFor(username);
      const entry = attempts.get(key);
      if (!entry || entry.until <= now()) {
        attempts.delete(key);
        makeRoom();
        attempts.set(key, { count: 1, until: now() + WINDOW_MS });
        return 0;
      }
      if (entry.count >= MAX_ATTEMPTS) {
        return Math.ceil((entry.until - now()) / 1000);
      }
      entry.count += 1;
      return 0;
    },
    // For attempts Jellyfin never judged.
    giveBack(username: string) {
      const entry = attempts.get(keyFor(username));
      if (entry && entry.count > 0) entry.count -= 1;
    },
    clear(username: string) {
      attempts.delete(keyFor(username));
    },
  };
}

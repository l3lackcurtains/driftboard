/**
 * Default public infrastructure, checked into the repo so the app works with zero
 * configuration: no env vars to set for a basic deploy. `VITE_BLOSSOM` (comma-separated
 * URLs) still overrides this list when set, for anyone self-hosting or using different
 * servers; editing this file is the other way to change the default.
 */
export const DEFAULT_BLOSSOM_SERVERS = ["https://blossom.primal.net", "https://cdn.satellite.earth"];

/** Blossom servers that store encrypted images, in priority order. */
export function blossomServers(): string[] {
  const override = import.meta.env.VITE_BLOSSOM;
  const list = override ? String(override).split(",") : DEFAULT_BLOSSOM_SERVERS;
  return list.map((s) => s.trim()).filter(Boolean);
}

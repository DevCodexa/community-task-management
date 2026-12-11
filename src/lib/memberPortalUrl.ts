/** Configured deployment URL only; never accepts a URL supplied by a visitor. */
export function memberPortalUrl(input: unknown, development = false): string | null {
  if (typeof input !== 'string' || !input.trim()) return null;
  try {
    const value = new URL(input.trim());
    const local = /^(localhost|.*\.localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])$/i.test(value.hostname);
    if (!development && (local || /(?:^|\.)local$/i.test(value.hostname) || /^\[::ffff:7f[0-9a-f]{2}:[0-9a-f]+\]$/i.test(value.hostname))) return null;
    if (value.protocol !== 'https:' && !(development && local && value.protocol === 'http:')) return null;
    if (value.username || value.password || value.search || value.hash) return null;
    // First release is a standalone origin, not an admin route/subpath.
    if (value.pathname !== '/') return null;
    return value.href;
  } catch { return null; }
}

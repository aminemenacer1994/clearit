/** HTTPS API origin for standalone builds. Localhost is never used in release binaries. */
export function readApiBaseUrl(): string | undefined {
  const raw = process.env.EXPO_PUBLIC_CLEARIT_API_URL?.trim();
  if (!raw) {
    return undefined;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:') {
    return undefined;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local')
  ) {
    return undefined;
  }
  return parsed.origin;
}
function isPrivateIp(host: string): boolean {
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const parts = [ipv4[1], ipv4[2], ipv4[3], ipv4[4]].map((part) => Number(part));
    if (parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
      return true;
    }
    const [a, b, c] = parts;
    if (a === undefined || b === undefined || c === undefined) {
      return true;
    }
    if (a === 10 || a === 127 || a === 0 || a >= 224) {
      return true;
    }
    if (a === 169 && b === 254) {
      return true;
    }
    if (a === 172 && b >= 16 && b <= 31) {
      return true;
    }
    if (a === 192 && b === 168) {
      return true;
    }
    if (a === 192 && b === 0 && c === 2) {
      return true;
    }
    if (a === 198 && b === 51 && c === 100) {
      return true;
    }
    if (a === 203 && b === 0 && c === 113) {
      return true;
    }
    if (a === 100 && b >= 64 && b <= 127) {
      return true;
    }
    return false;
  }

  const ipv6 = host.toLowerCase();
  if (ipv6.startsWith('::ffff:')) {
    return isPrivateIp(ipv6.slice('::ffff:'.length));
  }
  if (ipv6 === '::1' || ipv6 === '::') {
    return true;
  }
  if (ipv6.includes(':') && (ipv6.startsWith('fe80:') || ipv6.startsWith('fc') || ipv6.startsWith('fd'))) {
    return true;
  }
  return false;
}

export function safePublicHttpsUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') {
    return false;
  }
  if (url.username || url.password) {
    return false;
  }
  if (url.port && url.port !== '443') {
    return false;
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  if (host === 'metadata.google.internal') {
    return false;
  }
  return !isPrivateIp(host);
}

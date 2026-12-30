// Xác định địa chỉ máy chủ API theo môi trường chạy ứng dụng.
type EndpointOptions = {
  configured?: string;
  platform: string;
  development: boolean;
  metroAddresses?: (string | null | undefined)[];
};

const defaultPort = '4000';

function loopback(hostname: string) {
  return hostname === 'localhost' || /^127\.\d+\.\d+\.\d+$/.test(hostname) || hostname === '[::1]' || hostname === '0.0.0.0';
}

function emulatorHost(hostname: string) {
  return hostname === '10.0.2.2' || hostname === '10.0.3.2';
}

function localNetwork(hostname: string) {
  if (loopback(hostname) || emulatorHost(hostname)) return false;
  return hostname.endsWith('.local') || /^\[f[cd][0-9a-f]{2}:/i.test(hostname) ||
    /^(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2[0-9]|3[01])|169\.254)\.\d{1,3}\.\d{1,3}$/.test(hostname);
}

function metroHost(address?: string | null) {
  if (!address) return undefined;
  const normalized = address.replace(/^exps?:\/\//i, 'http://');
  try {
    return new URL(normalized.includes('://') ? normalized : 'http://' + normalized).hostname.toLowerCase();
  } catch {
    return undefined;
  }
}

function withBasePath(url: URL, hostname = url.hostname) {
  return url.protocol + '//' + hostname + (url.port ? ':' + url.port : '') + url.pathname.replace(/\/+$/, '');
}

export function resolveApiEndpoint({ configured, platform, development, metroAddresses = [] }: EndpointOptions): string {
  const value = configured?.trim();
  const web = platform === 'web';
  const host = development && !web ? metroAddresses.map(metroHost).find(Boolean) : undefined;
  const lan = host && localNetwork(host) ? host : undefined;
  if (value) {
    if (web && /^\/(?!\/)[^\s?#\\]+$/.test(value)) return value.replace(/\/+$/, '');
    try {
      const url = new URL(value);
      if (url.username || url.password || url.search || url.hash || !url.hostname) return '';
      if (url.protocol === 'https:') return withBasePath(url);
      if (url.protocol !== 'http:' || (!development && !(web && loopback(url.hostname)))) return '';
      return withBasePath(url, lan && (loopback(url.hostname) || emulatorHost(url.hostname)) ? lan : url.hostname);
    } catch {
      return '';
    }
  }
  if (!development) return '';
  if (web) return 'http://localhost:' + defaultPort;
  if (lan) return 'http://' + lan + ':' + defaultPort;
  if (host && !loopback(host) && !emulatorHost(host)) return '';
  return 'http://' + (platform === 'android' ? '10.0.2.2' : 'localhost') + ':' + defaultPort;
}

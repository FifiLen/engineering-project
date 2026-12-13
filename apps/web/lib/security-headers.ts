/**
 * Nagłówki bezpieczeństwa panelu i strony (ADR 0079, S7). Jeden plik dla `next.config.ts` i map panelu, żeby host
 * kafelków był wpisany raz. Adresy pochodzą z konfiguracji w czasie budowania.
 */

/** Kafelki, styl i czcionki map panelu (MapLibre, ADR 0017). */
export const MAP_TILES_ORIGIN = 'https://tiles.openfreemap.org';

/** `ws://` albo `wss://` z adresu API: Socket.IO panelu łączy się przez WebSocket. */
function websocketOrigin(apiOrigin: string): string {
  const url = new URL(apiOrigin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.origin;
}

/**
 * Polityka CSP. `'unsafe-inline'` w skryptach zostaje, bo strona korzysta z ISR, który wyklucza jednorazowy `nonce`
 * (ADR 0079); przed XSS chronią React i Markdown bez HTML (ADR 0063). `next dev` potrzebuje też `'unsafe-eval'`.
 */
export function contentSecurityPolicy(apiUrl: string, development: boolean, panel = false): string {
  const api = new URL(apiUrl).origin;
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", ...(development ? ["'unsafe-eval'"] : [])],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', api, MAP_TILES_ORIGIN],
    'font-src': ["'self'"],
    'connect-src': ["'self'", api, websocketOrigin(api), MAP_TILES_ORIGIN],
    'worker-src': ["'self'", 'blob:'],
    // Panel: podgląd PDF szablonu wydruku w `<object>` z adresem `blob:` utworzonym przez panel z odpowiedzi API
    // (adres `blob:` należy do pochodzenia, które go utworzyło); Chrome pokazuje PDF w ramce, stąd też `frame-src`.
    // Strona nie osadza obiektów ani ramek.
    'object-src': panel ? ['blob:'] : ["'none'"],
    'frame-src': panel ? ['blob:'] : ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

type Header = { key: string; value: string };

/**
 * Reguły dla `headers()` w `next.config.ts`. Druga reguła nadpisuje CSP pod `/admin` (w Next.js przy tym samym
 * nagłówku wygrywa późniejsza reguła).
 */
export function securityHeaderRules(
  apiUrl: string,
  development: boolean,
): Array<{ source: string; headers: Header[] }> {
  return [
    { source: '/:path*', headers: securityHeaders(apiUrl, development) },
    {
      source: '/admin/:path*',
      headers: [{ key: 'Content-Security-Policy', value: contentSecurityPolicy(apiUrl, development, true) }],
    },
  ];
}

export function securityHeaders(apiUrl: string, development: boolean): Header[] {
  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(apiUrl, development) },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ];
}

import type { NextConfig } from 'next';
import { securityHeaderRules } from './lib/security-headers';

// .env z katalogu głównego, jak w API i symulatorze; zmienne z powłoki mają pierwszeństwo.
try {
  process.loadEnvFile('../../.env');
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

const config: NextConfig = {
  reactStrictMode: true,
  // Bez `X-Powered-By: Next.js` (S7).
  poweredByHeader: false,
  // CSP, ramki, typy treści i uprawnienia przeglądarki na każdej ścieżce panelu i strony (ADR 0079).
  async headers() {
    return securityHeaderRules(apiUrl, process.env.NODE_ENV === 'development');
  },
  // Adres API widziany z przeglądarki; wpisywany do paczki przy budowaniu.
  env: {
    NEXT_PUBLIC_API_URL: apiUrl,
    // Adres strony w kodach QR (ADR 0041): podgląd naklejki w panelu pokazuje ten sam adres co PDF z API.
    NEXT_PUBLIC_SITE_URL: process.env.PUBLIC_SITE_URL ?? 'http://localhost:3000',
  },
};

export default config;

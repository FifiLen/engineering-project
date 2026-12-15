import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { loadSeedMedia, loadStarterTemplates, type SeedFileStorage } from '../seed-assets.js';
import type { SeedContentFiles } from '../seed-content.js';
import type { SeedDocument } from '../seed.js';
import { requireEnv } from './env.js';

/**
 * Wspólne wejście danych startowych dla `pnpm db:seed` i `pnpm demo:prepare` (ADR 0082): dokumenty prawne
 * z `seed/documents` oraz grafiki i szablony wydruków w SeaweedFS.
 */

/** Treść deweloperska dokumentu z `seed/documents` (bez komentarza HTML z nagłówka pliku). */
function doc(slug: string): string {
  const path = join(import.meta.dirname, '..', '..', 'seed', 'documents', `${slug}.md`);
  return readFileSync(path, 'utf8')
    .replace(/^<!--[\s\S]*?-->\n/, '')
    .trim();
}

/**
 * Grafiki i szablony startowe trafiają do SeaweedFS przez bramę S3 (ADR 0024), tak jak pliki wysyłane do API,
 * więc seed wymaga `pnpm infra:up`. Klucze z `.env` jak w API (`pnpm infra:secrets`, ADR 0083).
 * `FILE_STORAGE=memory` pomija grafiki i szablony (treści powstają bez nich).
 */
export function contentFiles(): { files: SeedContentFiles; close: () => void } | null {
  if (process.env.FILE_STORAGE === 'memory') return null;
  const bucket = process.env.S3_BUCKET ?? 'hulajnogi';
  const client = new S3Client({
    endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:8333',
    region: process.env.S3_REGION ?? 'us-east-1',
    forcePathStyle: true,
    credentials: {
      accessKeyId: requireEnv('S3_ACCESS_KEY'),
      secretAccessKey: requireEnv('S3_SECRET_KEY'),
    },
  });
  const storage: SeedFileStorage = {
    async put(key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          ContentLength: body.length,
        }),
      );
    },
  };
  return {
    files: { storage, media: loadSeedMedia(), templates: loadStarterTemplates() },
    close: () => client.destroy(),
  };
}

/** Dokumenty prawne danych startowych (wersja 1 obowiązuje od razu). */
export function seedDocuments(): SeedDocument[] {
  return [
    {
      slug: 'regulamin',
      name: 'Regulamin',
      consentType: 'TERMS',
      title: 'Regulamin świadczenia usług',
      bodyMd: doc('regulamin'),
    },
    {
      slug: 'polityka-prywatnosci',
      name: 'Polityka prywatności',
      consentType: 'PRIVACY',
      title: 'Polityka prywatności',
      bodyMd: doc('polityka-prywatnosci'),
    },
    {
      slug: 'zasady-jazdy',
      name: 'Zasady jazdy',
      consentType: null,
      title: 'Zanim ruszysz',
      bodyMd: doc('zasady-jazdy'),
    },
    // Strona bez ciasteczek i banera; stopka prowadzi do tego dokumentu (ADR 0065, pytanie 11).
    {
      slug: 'polityka-cookies',
      name: 'Polityka cookies',
      consentType: null,
      title: 'Polityka cookies',
      bodyMd: doc('polityka-cookies'),
    },
  ];
}

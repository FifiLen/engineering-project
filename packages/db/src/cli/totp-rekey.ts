import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { Pool } from 'pg';
import { databaseUrl, nodeEnv, requireEnv } from './env.js';

/**
 * Przeszyfrowanie sekretów TOTP operatorów nowym kluczem (ADR 0083, 0084):
 *   pnpm db:totp:rekey [--from <klucz base64>]
 *   pnpm db:with hulajnogi_history pnpm db:totp:rekey
 *
 * Nowy klucz to `TOTP_ENCRYPTION_KEY` z `.env`. Stary domyślnie to klucz deweloperski API (tylko poza produkcją),
 * bo `pnpm infra:secrets` zastępuje pusty klucz losowym. Sekret, który nowy klucz już otwiera, zostaje bez zmian,
 * więc polecenie można powtarzać. Format zapisu jak w API (ADR 0086): `v2.<iv>.<tag>.<szyfrogram>` (AES-256-GCM,
 * base64url) z danymi uwierzytelnionymi `staff:{id}`; odczyt przyjmuje też stary `v1` bez nich, a zapis zawsze `v2`.
 */
const DEV_TOTP_KEY = Buffer.alloc(32, 7).toString('base64');

function key(base64: string, name: string): Buffer {
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length !== 32) throw new Error(`${name} musi mieć 32 bajty w base64`);
  return buffer;
}

const aad = (staffId: string) => Buffer.from(`staff:${staffId}`, 'utf8');

function open(sealed: string, secretKey: Buffer, staffId: string): string | null {
  const [version, iv, tag, data] = sealed.split('.');
  if ((version !== 'v1' && version !== 'v2') || !iv || !tag || !data) {
    throw new Error('Nieznany format zaszyfrowanego sekretu');
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', secretKey, Buffer.from(iv, 'base64url'));
    if (version === 'v2') decipher.setAAD(aad(staffId));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function seal(plain: string, secretKey: Buffer, staffId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secretKey, iv);
  cipher.setAAD(aad(staffId));
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v2', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), data.toString('base64url')].join(
    '.',
  );
}

async function main() {
  const { values } = parseArgs({ options: { from: { type: 'string' } } });
  if (!values.from && nodeEnv() === 'production') {
    console.error('W produkcji podaj stary klucz: pnpm db:totp:rekey --from <klucz base64>');
    process.exit(1);
  }
  const oldKey = key(values.from ?? DEV_TOTP_KEY, 'Stary klucz');
  const newKey = key(requireEnv('TOTP_ENCRYPTION_KEY'), 'TOTP_ENCRYPTION_KEY');
  const pool = new Pool({ connectionString: databaseUrl() });
  const client = await pool.connect();
  const counts = { rekeyed: 0, current: 0, unreadable: [] as string[] };
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string; email: string; sealed: string }>(
      'SELECT id, email, totp_secret_enc AS sealed FROM staff WHERE totp_secret_enc IS NOT NULL FOR UPDATE',
    );
    for (const row of rows) {
      // Sekret w `v2` z nowym kluczem zostaje; `v1` z nowym kluczem przechodzi na `v2` z danymi uwierzytelnionymi.
      const current = open(row.sealed, newKey, row.id);
      if (current !== null && row.sealed.startsWith('v2.')) {
        counts.current++;
        continue;
      }
      const plain = current ?? open(row.sealed, oldKey, row.id);
      if (plain === null) {
        counts.unreadable.push(row.email);
        continue;
      }
      await client.query('UPDATE staff SET totp_secret_enc = $2 WHERE id = $1', [row.id, seal(plain, newKey, row.id)]);
      counts.rekeyed++;
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
  const url = new URL(databaseUrl());
  console.log(
    `Baza ${url.pathname.slice(1)}: przeszyfrowano ${counts.rekeyed}, już z nowym kluczem ${counts.current}.`,
  );
  if (counts.unreadable.length > 0) {
    console.error(
      `Żaden klucz nie otwiera sekretu TOTP kont: ${counts.unreadable.join(', ')}. ` +
        'Zresetuj im TOTP w karcie operatora w panelu albo podaj właściwy --from.',
    );
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

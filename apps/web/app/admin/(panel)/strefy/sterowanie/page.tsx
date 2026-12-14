import { Suspense } from 'react';
import { ZoneControlList } from '../../../../../components/admin/zones/zone-lists';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.strefy_sterowanie') };

/** Strefy → Komendy stref (ADR 0076): stan limitu prędkości i zatrzymania uzgadniany ze strefami. */
export default function ZoneControlPage() {
  return (
    <main className="page-main">
      <Suspense>
        <ZoneControlList />
      </Suspense>
    </main>
  );
}

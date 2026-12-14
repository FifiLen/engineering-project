import { Suspense } from 'react';
import { ZonePresenceList } from '../../../../../components/admin/zones/zone-lists';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.strefy_obecnosc') };

/** Strefy → Obecność w strefach (ADR 0076): hulajnogi w strefach w trwających przejazdach. */
export default function ZonePresencePage() {
  return (
    <main className="page-main">
      <Suspense>
        <ZonePresenceList />
      </Suspense>
    </main>
  );
}

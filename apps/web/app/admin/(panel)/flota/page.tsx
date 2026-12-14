import { Suspense } from 'react';
import { ScooterList } from '../../../../components/admin/fleet/scooters';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.flota') };

export default function FleetPage() {
  return (
    <main className="page-main">
      <Suspense>
        <ScooterList />
      </Suspense>
    </main>
  );
}

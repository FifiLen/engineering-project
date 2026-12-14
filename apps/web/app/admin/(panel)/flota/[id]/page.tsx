import { Suspense } from 'react';
import { ScooterCard } from '../../../../../components/admin/service/scooter-service';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.flota_id') };

/** Karta hulajnogi: zakładki „Przegląd” (formularz) i „Serwis” (makieta hulajnoga-serwis). */
export default async function ScooterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="page-main">
      <Suspense>
        <ScooterCard id={id} />
      </Suspense>
    </main>
  );
}

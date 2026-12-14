import { Suspense } from 'react';
import { RentalEventList } from '../../../../../components/admin/rentals/rental-events';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.przejazdy_zdarzenia') };

/** Przejazdy → Zdarzenia (ADR 0076): zdarzenia przejazdów z filtrami, tylko do odczytu. */
export default function RentalEventsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <RentalEventList />
      </Suspense>
    </main>
  );
}

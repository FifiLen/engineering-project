import { Suspense } from 'react';
import { RentalList } from '../../../../components/admin/rentals/rentals';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.przejazdy') };

export default function RentalsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <RentalList />
      </Suspense>
    </main>
  );
}

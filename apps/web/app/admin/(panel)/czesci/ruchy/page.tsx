import { Suspense } from 'react';
import { MovementList } from '../../../../../components/admin/parts/parts';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.czesci_ruchy') };

export default function PartMovementsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <MovementList />
      </Suspense>
    </main>
  );
}

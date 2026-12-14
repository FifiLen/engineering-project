import { Suspense } from 'react';
import { PartList } from '../../../../components/admin/parts/parts';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.czesci') };

export default function PartsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <PartList />
      </Suspense>
    </main>
  );
}

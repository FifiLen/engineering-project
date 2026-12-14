import { Suspense } from 'react';
import { TariffsPage } from '../../../../components/admin/tariffs/tariffs';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.cennik') };

export default function TariffPage() {
  return (
    <main className="page-main">
      <Suspense>
        <TariffsPage />
      </Suspense>
    </main>
  );
}

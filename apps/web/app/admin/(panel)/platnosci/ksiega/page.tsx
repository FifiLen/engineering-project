import { Suspense } from 'react';
import { LedgerList } from '../../../../../components/admin/payments/payment-lists';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.platnosci_ksiega') };

export default function LedgerPage() {
  return (
    <main className="page-main">
      <Suspense>
        <LedgerList />
      </Suspense>
    </main>
  );
}

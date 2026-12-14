import { Suspense } from 'react';
import { RefundList } from '../../../../../components/admin/payments/payment-lists';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.platnosci_zwroty') };

export default function RefundsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <RefundList />
      </Suspense>
    </main>
  );
}

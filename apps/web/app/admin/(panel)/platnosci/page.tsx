import { Suspense } from 'react';
import { PaymentList } from '../../../../components/admin/payments/payments';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.platnosci') };

export default function PaymentsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <PaymentList />
      </Suspense>
    </main>
  );
}

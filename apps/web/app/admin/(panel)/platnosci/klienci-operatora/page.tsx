import { Suspense } from 'react';
import { PaymentCustomerList } from '../../../../../components/admin/payments/payment-customers';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.platnosci_klienci_operatora') };

/** Płatności → Klienci operatora (ADR 0076): powiązania klientów z operatorem płatności. */
export default function PaymentCustomersPage() {
  return (
    <main className="page-main">
      <Suspense>
        <PaymentCustomerList />
      </Suspense>
    </main>
  );
}

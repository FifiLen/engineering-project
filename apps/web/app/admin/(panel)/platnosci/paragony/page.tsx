import { Suspense } from 'react';
import { ReceiptList } from '../../../../../components/admin/payments/receipts';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.platnosci_paragony') };

export default function ReceiptsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <ReceiptList />
      </Suspense>
    </main>
  );
}

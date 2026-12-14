import { Suspense } from 'react';
import { WalletList } from '../../../../../components/admin/payments/payment-lists';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.platnosci_portfele') };

export default function WalletsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <WalletList />
      </Suspense>
    </main>
  );
}

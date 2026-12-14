import { PaymentPage } from '../../../../../components/admin/payments/payments';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.platnosci_id') };

export default async function PaymentDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="page-main">
      <PaymentPage id={id} />
    </main>
  );
}

import { ReceiptPage } from '../../../../../../components/admin/payments/receipts';
import type { Metadata } from 'next';
import { t } from '../../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.platnosci_paragony_id') };

export default async function ReceiptDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="page-main">
      <ReceiptPage id={id} />
    </main>
  );
}

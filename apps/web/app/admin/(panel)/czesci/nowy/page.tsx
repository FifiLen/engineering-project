import { PartForm } from '../../../../../components/admin/parts/part-form';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.czesci_nowy') };

export default function NewPartPage() {
  return (
    <main className="page-main">
      <PartForm />
    </main>
  );
}

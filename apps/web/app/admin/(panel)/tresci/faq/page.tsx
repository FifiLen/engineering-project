import { FaqPage } from '../../../../../components/admin/content/faq';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.tresci_faq') };

/** FAQ z kategoriami i kolejnością (makieta tresci-faq). */
export default function ContentFaqPage() {
  return (
    <main className="page-main">
      <FaqPage />
    </main>
  );
}

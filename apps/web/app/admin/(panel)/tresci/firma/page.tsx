import { CompanyPage } from '../../../../../components/admin/content/company';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.tresci_firma') };

/** Dane firmy (makieta tresci-dane-firmy); zapis z `company.write`. */
export default function ContentCompanyPage() {
  return (
    <main className="page-main">
      <CompanyPage />
    </main>
  );
}

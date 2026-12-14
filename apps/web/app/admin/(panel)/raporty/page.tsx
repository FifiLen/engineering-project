import { ReportsCatalogPage } from '../../../../components/admin/reports/catalog';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.raporty') };

/** Analiza → Raporty: katalog z kartami i „Twoje ostatnie eksporty” (ADR 0071, makieta raporty-katalog). */
export default function ReportsPage() {
  return (
    <main className="page-main">
      <ReportsCatalogPage />
    </main>
  );
}

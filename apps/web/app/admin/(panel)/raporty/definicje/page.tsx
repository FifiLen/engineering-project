import { ReportDefinitionsPage } from '../../../../../components/admin/reports/definitions';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.raporty_definicje') };

/** Raporty → Definicje (`reports.manage`, makieta raport-definicja): bez kodu otwiera pierwszą definicję. */
export default function ReportDefinitionsIndexPage() {
  return (
    <main className="page-main">
      <ReportDefinitionsPage />
    </main>
  );
}

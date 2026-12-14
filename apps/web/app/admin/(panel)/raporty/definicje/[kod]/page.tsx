import { ReportDefinitionsPage } from '../../../../../../components/admin/reports/definitions';
import type { Metadata } from 'next';
import { t } from '../../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.raporty_definicje_kod') };

/** Raporty → Definicje → definicja raportu (nazwa, opis, aktywność, kolejność; pola z kodu tylko do odczytu). */
export default async function ReportDefinitionPage({ params }: { params: Promise<{ kod: string }> }) {
  const { kod } = await params;
  return (
    <main className="page-main">
      <ReportDefinitionsPage code={kod} />
    </main>
  );
}

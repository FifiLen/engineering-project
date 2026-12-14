import { Suspense } from 'react';
import { ReportPage } from '../../../../../components/admin/reports/report-page';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.raporty_kod') };

/** Raport z parametrami w adresie URL i podglądem (ADR 0071, makiety raport-przychody, raport-strefy-godziny). */
export default async function ReportPreviewPage({ params }: { params: Promise<{ kod: string }> }) {
  const { kod } = await params;
  return (
    <main className="page-main">
      <Suspense>
        <ReportPage code={kod} />
      </Suspense>
    </main>
  );
}

import { Suspense } from 'react';
import { ReportHistoryList } from '../../../../../components/admin/reports/history';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.raporty_historia') };

/** Raporty → Historia uruchomień (ADR 0071, makieta raporty-historia). */
export default function ReportHistoryPage() {
  return (
    <main className="page-main">
      <Suspense>
        <ReportHistoryList />
      </Suspense>
    </main>
  );
}

import { DashboardPage } from '../../../components/admin/dashboard/dashboard';
import type { Metadata } from 'next';
import { t } from '../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.dashboard') };

/** Pulpit „Wymaga uwagi” (iteracja 6, D1); bez `dashboard.read` panel otwiera mapę floty. */
export default function AdminPage() {
  return (
    <main className="page-main">
      <DashboardPage />
    </main>
  );
}

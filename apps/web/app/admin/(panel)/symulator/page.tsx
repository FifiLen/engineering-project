import { SimulatorPage } from '../../../../components/admin/simulator/simulator';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.symulator') };

export default function SimulatorRoute() {
  return (
    <main className="page-main">
      <SimulatorPage />
    </main>
  );
}

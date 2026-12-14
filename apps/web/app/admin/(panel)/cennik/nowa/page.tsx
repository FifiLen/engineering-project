import { NewTariffPage } from '../../../../../components/admin/tariffs/tariff-form';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.cennik_nowa') };

export default function NewTariff() {
  return (
    <main className="page-main">
      <NewTariffPage />
    </main>
  );
}

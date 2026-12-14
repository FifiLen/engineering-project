import { TemplatesPage } from '../../../../components/admin/prints/templates';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.wydruki') };

/** Wydruki → Szablony (`templates.read`, makieta wydruki-szablony); bez uprawnienia przejście do Wygenerowanych. */
export default function PrintsPage() {
  return (
    <main className="page-main">
      <TemplatesPage />
    </main>
  );
}

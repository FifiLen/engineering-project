import { Suspense } from 'react';
import { NewsPage } from '../../../../../../components/admin/content/news';
import type { Metadata } from 'next';
import { t } from '../../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.tresci_aktualnosci_nowy') };

/** Nowa aktualność: lista z otwartym panelem edycji (przycisk „Nowa aktualność” prowadzi pod `/nowy`). */
export default function NewNewsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <NewsPage creating />
      </Suspense>
    </main>
  );
}

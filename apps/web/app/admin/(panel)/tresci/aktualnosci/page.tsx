import { Suspense } from 'react';
import { NewsPage } from '../../../../../components/admin/content/news';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.tresci_aktualnosci') };

/** Aktualności z planowaniem (makieta tresci-aktualnosci). */
export default function ContentNewsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <NewsPage />
      </Suspense>
    </main>
  );
}

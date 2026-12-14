import { Suspense } from 'react';
import { GeneratedList } from '../../../../../components/admin/prints/generated';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.wydruki_wygenerowane') };

/** Wydruki → Wygenerowane (`documents.generate`, makieta wydruki-wygenerowane). */
export default function GeneratedDocumentsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <GeneratedList />
      </Suspense>
    </main>
  );
}

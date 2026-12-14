import { Suspense } from 'react';
import { ConsentList } from '../../../../../components/admin/access/consents';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.klienci_zgody') };

/** Użytkownicy → Zgody (ADR 0076): zgody klientów z wycofaniem zgody marketingowej. */
export default function ConsentsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <ConsentList />
      </Suspense>
    </main>
  );
}

import { Suspense } from 'react';
import { SessionList } from '../../../../../components/admin/access/sessions';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.klienci_sesje') };

/** Użytkownicy → Sesje (ADR 0076): sesje klientów z unieważnieniem. */
export default function SessionsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <SessionList />
      </Suspense>
    </main>
  );
}

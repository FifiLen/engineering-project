import { Suspense } from 'react';
import { StaffSessionList } from '../../../../../components/admin/access/staff-lists';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.operatorzy_sesje') };

/** Operatorzy i role → Sesje (ADR 0076): sesje operatorów z unieważnieniem. */
export default function StaffSessionsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <StaffSessionList />
      </Suspense>
    </main>
  );
}

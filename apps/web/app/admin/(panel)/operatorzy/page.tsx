import { Suspense } from 'react';
import { StaffList } from '../../../../components/admin/access/staff';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.operatorzy') };

export default function StaffPage() {
  return (
    <main className="page-main">
      <Suspense>
        <StaffList />
      </Suspense>
    </main>
  );
}

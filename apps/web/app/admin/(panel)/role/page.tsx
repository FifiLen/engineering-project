import { Suspense } from 'react';
import { RoleList } from '../../../../components/admin/access/roles';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.role') };

export default function RolesPage() {
  return (
    <main className="page-main">
      <Suspense>
        <RoleList />
      </Suspense>
    </main>
  );
}

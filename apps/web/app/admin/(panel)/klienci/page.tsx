import { Suspense } from 'react';
import { UserList } from '../../../../components/admin/access/users';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.klienci') };

export default function UsersPage() {
  return (
    <main className="page-main">
      <Suspense>
        <UserList />
      </Suspense>
    </main>
  );
}

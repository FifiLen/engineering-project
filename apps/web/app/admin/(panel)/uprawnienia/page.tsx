import { Suspense } from 'react';
import { PermissionList } from '../../../../components/admin/access/permissions';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.uprawnienia') };

/** Operatorzy i role → Uprawnienia (ADR 0076): katalog z kodu, w panelu tylko opis. */
export default function PermissionsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <PermissionList />
      </Suspense>
    </main>
  );
}

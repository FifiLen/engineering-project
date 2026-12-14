import { Suspense } from 'react';
import { AuditList } from '../../../../components/admin/access/audit';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.dziennik') };

export default function AuditPage() {
  return (
    <main className="page-main">
      <Suspense>
        <AuditList />
      </Suspense>
    </main>
  );
}

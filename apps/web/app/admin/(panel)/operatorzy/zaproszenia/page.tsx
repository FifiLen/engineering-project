import { Suspense } from 'react';
import { InvitationList } from '../../../../../components/admin/access/staff-lists';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.operatorzy_zaproszenia') };

/** Operatorzy i role → Zaproszenia (ADR 0076): ponowne wysłanie i unieważnienie. */
export default function StaffInvitationsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <InvitationList />
      </Suspense>
    </main>
  );
}

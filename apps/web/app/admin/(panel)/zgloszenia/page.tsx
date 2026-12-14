import { Suspense } from 'react';
import { TicketList } from '../../../../components/admin/tickets/tickets';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.zgloszenia') };

export default function TicketsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <TicketList />
      </Suspense>
    </main>
  );
}

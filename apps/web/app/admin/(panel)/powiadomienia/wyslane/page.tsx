import { Suspense } from 'react';
import { SentNotificationList } from '../../../../../components/admin/notifications/notification-lists';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.powiadomienia_wyslane') };

export default function SentNotificationsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <SentNotificationList />
      </Suspense>
    </main>
  );
}

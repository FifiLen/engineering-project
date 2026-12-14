import { Suspense } from 'react';
import { TemplatesPage } from '../../../../components/admin/notifications/templates';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.powiadomienia') };

export default function NotificationTemplatesPage() {
  return (
    <main className="page-main">
      <Suspense>
        <TemplatesPage />
      </Suspense>
    </main>
  );
}

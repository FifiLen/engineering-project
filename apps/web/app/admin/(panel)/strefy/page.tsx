import { Suspense } from 'react';
import { ZonesScreen } from '../../../../components/admin/zones/zones-page';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.strefy') };

export default function ZonesPage() {
  return (
    <Suspense>
      <ZonesScreen />
    </Suspense>
  );
}

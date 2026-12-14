import { Suspense } from 'react';
import { Activation } from '../../../../components/admin/auth/activation';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.aktywacja') };

export default function ActivationPage() {
  return (
    <Suspense>
      <Activation />
    </Suspense>
  );
}

import { Suspense } from 'react';
import { LoginFlow } from '../../../../components/admin/auth/login-flow';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.logowanie') };

export default function LoginPage() {
  // useSearchParams (adres powrotu) wymaga granicy Suspense przy renderowaniu statycznym.
  return (
    <Suspense>
      <LoginFlow />
    </Suspense>
  );
}

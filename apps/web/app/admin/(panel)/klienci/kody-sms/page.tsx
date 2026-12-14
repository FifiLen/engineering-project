import { Suspense } from 'react';
import { OtpCodeList } from '../../../../../components/admin/access/otp-codes';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.klienci_kody_sms') };

/** Użytkownicy → Kody SMS (ADR 0076): kody logowania bez kodu, z „Usuń wygasłe kody”. */
export default function OtpCodesPage() {
  return (
    <main className="page-main">
      <Suspense>
        <OtpCodeList />
      </Suspense>
    </main>
  );
}

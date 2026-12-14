import { Suspense } from 'react';
import { TelemetryPage } from '../../../../../components/admin/fleet/telemetry';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.flota_telemetria') };

/** Flota → Telemetria (ADR 0076): odczyty jednej hulajnogi w zakresie do 24 h, kursorem bez liczby wszystkich. */
export default function FleetTelemetryPage() {
  return (
    <main className="page-main">
      <Suspense>
        <TelemetryPage />
      </Suspense>
    </main>
  );
}

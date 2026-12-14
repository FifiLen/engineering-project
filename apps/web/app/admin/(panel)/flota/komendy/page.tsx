import { Suspense } from 'react';
import { CommandList } from '../../../../../components/admin/fleet/commands';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.flota_komendy') };

/** Flota → Komendy (ADR 0076): komendy MQTT hulajnóg, tylko do odczytu. */
export default function FleetCommandsPage() {
  return (
    <main className="page-main">
      <Suspense>
        <CommandList />
      </Suspense>
    </main>
  );
}

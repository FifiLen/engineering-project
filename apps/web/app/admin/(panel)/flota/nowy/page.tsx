import { ScooterForm } from '../../../../../components/admin/fleet/scooters';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.flota_nowy') };

export default function NewScooterPage() {
  return (
    <main className="page-main">
      <ScooterForm />
    </main>
  );
}

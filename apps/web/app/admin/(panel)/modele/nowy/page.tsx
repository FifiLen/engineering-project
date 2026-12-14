import { ScooterModelForm } from '../../../../../components/admin/fleet/scooter-models';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.modele_nowy') };

export default function NewModelPage() {
  return (
    <main className="page-main">
      <ScooterModelForm />
    </main>
  );
}

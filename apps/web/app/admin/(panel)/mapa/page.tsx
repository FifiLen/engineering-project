import { FleetMap } from '../../../../components/admin/fleet/fleet-map';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.mapa') };

export default function FleetMapPage() {
  return <FleetMap />;
}

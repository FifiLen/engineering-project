import { MediaPage } from '../../../../../components/admin/content/media';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.tresci_media') };

/** Biblioteka mediów (makiety tresci-media, tresci-media-wysylka). */
export default function ContentMediaPage() {
  return (
    <main className="page-main">
      <MediaPage />
    </main>
  );
}

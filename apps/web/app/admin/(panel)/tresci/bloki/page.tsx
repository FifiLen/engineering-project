import { BlocksPage } from '../../../../../components/admin/content/blocks';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.tresci_bloki') };

/** Bloki treści: sekcje strony, aplikacji i panelu z rejestru (makieta tresci-bloki). */
export default function ContentBlocksPage() {
  return (
    <main className="page-main">
      <BlocksPage />
    </main>
  );
}

import { SectionEditor } from '../../../../../../components/admin/content/section-editor';
import type { Metadata } from 'next';
import { t } from '../../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.tresci_bloki_key') };

/** Edytor sekcji (makiety tresci-blok-edycja, tresci-sekcja-lista). */
export default async function SectionPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return (
    <main className="page-main">
      <SectionEditor key={key} sectionKey={decodeURIComponent(key)} />
    </main>
  );
}

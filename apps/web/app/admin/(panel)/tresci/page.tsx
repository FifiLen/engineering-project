import { DocumentsPage } from '../../../../components/admin/access/documents';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.tresci') };

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ dokument?: string }> }) {
  const { dokument } = await searchParams;
  return (
    <main className="page-main">
      <DocumentsPage selectedId={dokument} />
    </main>
  );
}

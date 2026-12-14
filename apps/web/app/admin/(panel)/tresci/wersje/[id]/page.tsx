import { VersionEditor } from '../../../../../../components/admin/access/documents';
import type { Metadata } from 'next';
import { t } from '../../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.tresci_wersje_id') };

export default async function VersionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="page-main">
      <VersionEditor versionId={id} />
    </main>
  );
}

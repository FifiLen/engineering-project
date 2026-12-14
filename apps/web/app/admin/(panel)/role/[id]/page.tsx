import { RoleEditor } from '../../../../../components/admin/access/roles';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.role_id') };

export default async function RolePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="page-main">
      <RoleEditor id={id} />
    </main>
  );
}

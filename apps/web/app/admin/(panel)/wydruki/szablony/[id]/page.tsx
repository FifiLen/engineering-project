import { TemplateDetailsPage } from '../../../../../../components/admin/prints/template-details';
import type { Metadata } from 'next';
import { t } from '../../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.wydruki_szablony_id') };

/** Szablon wydruku z wersjami, walidacją i podglądem PDF (makiety wydruki-szablon-wersja, wydruki-wgranie-bledy). */
export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="page-main">
      <TemplateDetailsPage id={id} />
    </main>
  );
}

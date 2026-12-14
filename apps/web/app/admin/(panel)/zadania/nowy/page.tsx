import { Suspense } from 'react';
import { TaskList } from '../../../../../components/admin/tasks/tasks';
import type { Metadata } from 'next';
import { t } from '../../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.zadania_nowy') };

/** „Nowe zadanie” z listy zadań: lista z oknem tworzenia zadania (wybór hulajnogi po numerze). */
export default function NewTaskPage() {
  return (
    <main className="page-main">
      <Suspense>
        <TaskList creating />
      </Suspense>
    </main>
  );
}

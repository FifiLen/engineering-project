import { Suspense } from 'react';
import { TaskList } from '../../../../components/admin/tasks/tasks';
import type { Metadata } from 'next';
import { t } from '../../../../lib/i18n';

/** Tytuł karty przeglądarki z trasy (ICK U7; szablon „%s · panel [nazwa]” w układzie panelu). */
export const metadata: Metadata = { title: t('meta.adminPages.zadania') };

export default function TasksPage() {
  return (
    <main className="page-main">
      <Suspense>
        <TaskList />
      </Suspense>
    </main>
  );
}

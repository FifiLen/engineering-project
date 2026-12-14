import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { t } from '../../lib/i18n';
import './admin.css';
import './analytics.css';
import './lists.css';

// Każda trasa panelu ma własny tytuł (`meta.adminPages.*`, ICK U7, WCAG 2.4.2); bez niego zostaje nazwa panelu.
export const metadata: Metadata = {
  title: { template: t('meta.adminTemplate'), default: t('meta.adminTitle') },
};

/** Panel operatora: ekrany z nawigacją w grupie `(panel)`, logowanie i aktywacja w grupie `(auth)`. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}

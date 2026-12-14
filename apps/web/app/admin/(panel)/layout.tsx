import type { ReactNode } from 'react';
import { SessionExpiry } from '../../../components/admin/session-expiry';
import { Sidebar } from '../../../components/admin/sidebar';
import { t } from '../../../lib/i18n';
import { SessionProvider } from '../../../lib/session';

/** Ekrany panelu wymagają zalogowanego operatora (ADR 0035); bez sesji przekierowanie do logowania. */
export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <SessionProvider
      fallback={
        <div className="session-loading" role="status">
          {t('admin.auth.restoring')}
        </div>
      }
    >
      <div className="admin">
        <Sidebar />
        {/* Pasek „Sesja wygaśnie” nad treścią każdej strony i okno przedłużenia sesji (ICK U16). */}
        <div className="admin-body">
          <SessionExpiry />
          {children}
        </div>
      </div>
    </SessionProvider>
  );
}

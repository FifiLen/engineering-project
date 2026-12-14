'use client';

/**
 * Strażnik niezapisanych zmian (ICK U5, ADR 0087; makieta `35-poprawki-jakosci/panel-niezapisane-zmiany`). Jeden hak
 * dla formularza zasobu i edytorów (strefy, treści, szablony powiadomień):
 * - odnośniki panelu (menu, okruszki, „Anuluj”, odnośniki w kartach): kliknięcie przechwycone w fazie capture, okno
 *   „Niezapisane zmiany” z listą pól „było → jest”, a po decyzji przejście przez `router.push`;
 * - działania na tej samej stronie (np. wybór innej strefy albo szablonu): `guard(proceed, cel)`;
 * - przeładowanie, zamknięcie karty i wpisanie adresu: `beforeunload` (okno przeglądarki z jej własnym tekstem).
 * Przycisku „Wstecz” przeglądarki App Router nie pozwala zatrzymać; to ograniczenie jest opisane w pracy.
 * Wylogowanie i koniec sesji nie przechodzą przez to okno (sesję przedłuża okno ponownego logowania).
 */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../../lib/i18n';
import { AlertIcon } from './icons';

export interface ChangedField {
  label: string;
  before: string;
  after: string;
}

export interface UnsavedChangesOptions {
  /** Zmienione pola (pusta lista = nic do zapisania) albo sama flaga, gdy edytor nie umie wymienić pól. */
  changes: ReadonlyArray<ChangedField> | boolean;
  /** Nazwa edytowanego rekordu w treści okna (np. „X-200”). */
  subject?: string;
  /** „Zapisz i przejdź”: `true`, gdy zapis się udał. Bez tej funkcji okno ma tylko „Odrzuć zmiany” i „Zostań”. */
  onSave?: () => Promise<boolean>;
}

interface Pending {
  /** Nazwa celu z tekstu odnośnika albo z wywołania `guard`. */
  target: string | null;
  run: () => void;
}

export function useUnsavedChanges(options: UnsavedChangesOptions): {
  dialog: ReactNode;
  guard: (proceed: () => void, target?: string) => void;
  dirty: boolean;
} {
  const router = useRouter();
  const dirty = Array.isArray(options.changes) ? options.changes.length > 0 : options.changes === true;
  const latest = useRef({ dirty, router });
  latest.current = { dirty, router };
  const [pending, setPending] = useState<Pending | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Starsze przeglądarki pokazują okno tylko z ustawionym `returnValue`.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!latest.current.dirty || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return;
      const url = new URL(link.href, window.location.href);
      // Inna domena: przeglądarka zapyta przez `beforeunload`; odnośnik w obrębie strony (np. do pola) nie wychodzi.
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      const href = url.pathname + url.search + url.hash;
      const target = (link.textContent ?? '').trim() || link.getAttribute('aria-label');
      setPending({ target, run: () => latest.current.router.push(href) });
    };
    // Faza capture na `window`: przed obsługą `Link` z Next.js, która nasłuchuje na korzeniu Reacta.
    window.addEventListener('click', onClick, true);
    return () => window.removeEventListener('click', onClick, true);
  }, []);

  const guard = useCallback((proceed: () => void, target?: string) => {
    if (latest.current.dirty) setPending({ target: target ?? null, run: proceed });
    else proceed();
  }, []);

  const go = () => {
    const next = pending;
    setPending(null);
    next?.run();
  };

  const saveAndGo = async () => {
    if (!options.onSave || saving) return;
    setSaving(true);
    try {
      if (await options.onSave()) go();
      // Nieudany zapis (walidacja albo konflikt wersji): okno się zamyka, formularz pokazuje błędy.
      else setPending(null);
    } finally {
      setSaving(false);
    }
  };

  const rows = Array.isArray(options.changes) ? options.changes : [];
  const dialog = (
    <UnsavedDialog
      open={pending !== null}
      subject={options.subject}
      target={pending?.target ?? null}
      rows={rows}
      canSave={options.onSave !== undefined}
      saving={saving}
      onDiscard={go}
      onStay={() => setPending(null)}
      onSave={() => void saveAndGo()}
    />
  );
  return { dialog, guard, dirty };
}

function UnsavedDialog(props: {
  open: boolean;
  subject?: string;
  target: string | null;
  rows: ReadonlyArray<ChangedField>;
  canSave: boolean;
  saving: boolean;
  onDiscard: () => void;
  onStay: () => void;
  onSave: () => void;
}) {
  const { open, subject, target, rows, canSave, saving, onDiscard, onStay, onSave } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const stay = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) {
      dialog?.showModal();
      // `showModal` ustawia fokus na pierwszym przycisku („Odrzuć zmiany”), a `autoFocus` Reacta działa przed nim:
      // bezpieczny wybór („Zostań”) dostaje fokus jawnie.
      stay.current?.focus();
    }
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  const lead = subject ? t('form.unsaved.bodySubject', { subject }) : t('form.unsaved.body');
  const outcome = target ? t('form.unsaved.lostTarget', { target }) : t('form.unsaved.lost');
  return (
    // Escape zamyka okno jak „Zostań” (zdarzenie `close` natywnego `<dialog>`).
    <dialog
      ref={ref}
      className="confirm unsaved"
      role="alertdialog"
      aria-labelledby="unsaved-title"
      aria-describedby="unsaved-lead"
      onClose={onStay}
    >
      <div className="dlg-head">
        <span className="dlg-ic warn" aria-hidden="true">
          <AlertIcon size={20} />
        </span>
        <div>
          <h2 id="unsaved-title">{t('form.unsaved.title')}</h2>
          <p id="unsaved-lead">
            {lead} {outcome}
          </p>
        </div>
      </div>
      {rows.length > 0 && (
        <div className="changes-box">
          <span className="label">{t('form.unsaved.changed', { count: rows.length })}</span>
          <dl className="changes">
            {rows.map((row) => (
              <div key={row.label} className="change">
                <dt>{row.label}</dt>
                <dd>
                  <del className="diff-old num">{row.before || t('common.none')}</del>
                  <span className="muted" aria-hidden="true">
                    →
                  </span>
                  <ins className="diff-new num">{row.after || t('common.none')}</ins>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <div className="unsaved-actions">
        <button type="button" className="btn danger" onClick={onDiscard} disabled={saving}>
          {t('form.unsaved.discard')}
        </button>
        <span className="spacer" />
        <button ref={stay} type="button" className="btn" onClick={onStay}>
          {t('form.unsaved.stay')}
        </button>
        {canSave && (
          <button type="button" className="btn primary" onClick={onSave} disabled={saving} aria-busy={saving}>
            {t('form.unsaved.saveAndGo')}
          </button>
        )}
      </div>
    </dialog>
  );
}

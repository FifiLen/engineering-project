'use client';

/**
 * Komunikaty zadań w tle w rogu panelu (ICK U14, ADR 0087; makieta `35-poprawki-jakosci/panel-komunikaty-stan`).
 * Region w układzie panelu słucha `report.ready` i `document.ready` z pokoju `staff:{id}` (zadania zlecone przez
 * zalogowanego operatora) i pokazuje kartę z „Pobierz” i odnośnikiem do historii, a przy błędzie z „Ponów”.
 * - Okno eksportu albo wydruku, które zleciło zadanie i jest nadal otwarte, pokazuje wynik samo: jego hak stanu
 *   (`useReportRun`, `useGeneratedDocument`) zgłasza zadanie przez `useOwnedJob`, więc komunikat się nie dubluje.
 *   Wynik, który okno już pokazało (także z odpytywania), też nie wraca jako komunikat po zamknięciu okna.
 * - Komunikaty nie znikają same (WCAG 2.2.1); najnowszy jest na dole, widać najwyżej 3, starsze są w historii.
 * - Czytnik ekranu: stały, ukryty region `role="status"` dostaje tekst „Raport gotowy: …” w chwili zdarzenia; karty
 *   są w `<section>` z etykietą i nie przejmują fokusu.
 */
import type { DocumentReady, GeneratedDocumentView, ReportRunView } from '@hulajnogi/shared';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { formatClock, t } from '../../lib/i18n';
import { useStaffFeed } from '../../lib/realtime';
import { AlertIcon, CheckIcon, CloseIcon, DownloadIcon, RetryIcon } from './icons';
import { formatSize, openDocumentFile, PRINTS_PATHS, typeName } from './prints/prints-common';
import {
  formatFileSize,
  formatMonthYear,
  formatRangeShort,
  isWholeMonth,
  openReportFile,
  reportErrorMessage,
  REPORTS_PATHS,
  runErrorText,
  storedParams,
} from './reports/reports-common';

const MAX_TOASTS = 3;

// ---------------------------------------------------------------------------------------------
// Zadania obsłużone przez okna, które je zleciły
// ---------------------------------------------------------------------------------------------

/** Zadania śledzone przez otwarte okno (liczba okien, np. ten sam wydruk w dwóch miejscach). */
const owners = new Map<string, number>();
/** Zadania, których wynik użytkownik już widział (w oknie albo w komunikacie). */
const shown = new Set<string>();

/**
 * Okno eksportu albo wydruku śledzi zadanie `id`: dopóki jest otwarte, region komunikatów pomija jego wynik, a wynik
 * pokazany w oknie (`finished`) nie wraca jako komunikat po jego zamknięciu.
 */
export function useOwnedJob(id: string, finished: boolean): void {
  useEffect(() => {
    owners.set(id, (owners.get(id) ?? 0) + 1);
    return () => {
      const left = (owners.get(id) ?? 1) - 1;
      if (left > 0) owners.set(id, left);
      else owners.delete(id);
    };
  }, [id]);
  useEffect(() => {
    if (finished) shown.add(id);
  }, [id, finished]);
}

/** Czy pokazać komunikat dla zadania; zadanie z komunikatem nie pokaże go drugi raz (np. po ponownym zdarzeniu). */
function claim(id: string): boolean {
  if (owners.has(id) || shown.has(id)) return false;
  shown.add(id);
  return true;
}

// ---------------------------------------------------------------------------------------------
// Region komunikatów
// ---------------------------------------------------------------------------------------------

type Toast =
  | { key: string; kind: 'report'; run: ReportRunView }
  | { key: string; kind: 'document'; ready: DocumentReady; doc: GeneratedDocumentView | null };

const failed = (toast: Toast) => (toast.kind === 'report' ? toast.run.status : toast.ready.status) === 'FAILED';

function heading(toast: Toast): string {
  if (toast.kind === 'report') return failed(toast) ? t('admin.toasts.reportFailed') : t('admin.toasts.reportReady');
  return failed(toast) ? t('admin.toasts.documentFailed') : t('admin.toasts.documentReady');
}

/** „Przychody, listopad 2026”, „Karta hulajnogi #0142”. */
function title(toast: Toast): string {
  if (toast.kind === 'report') {
    const { from, to } = storedParams(toast.run.params);
    if (!from || !to) return toast.run.reportName;
    const period = isWholeMonth(from, to) ? formatMonthYear(from).toLowerCase() : formatRangeShort(from, to);
    return t('admin.toasts.reportTitle', { name: toast.run.reportName, period });
  }
  const type = typeName(toast.ready.documentType);
  return toast.doc ? t('admin.toasts.documentTitle', { type, number: toast.doc.entityLabel }) : type;
}

/** „PDF · 3 strony · 212 KB · zlecony 14:31” albo opis błędu. */
function details(toast: Toast): string {
  if (toast.kind === 'report') {
    const run = toast.run;
    if (run.status === 'FAILED') return runErrorText(run.errorCode);
    return [
      run.format,
      run.format === 'PDF' && run.pageCount !== null ? t('reports.export.pages', { count: run.pageCount }) : null,
      run.format === 'XLSX' && run.rowCount !== null ? t('reports.export.rows', { count: run.rowCount }) : null,
      run.fileSizeBytes !== null ? formatFileSize(run.fileSizeBytes) : null,
      t('admin.toasts.requested', { time: formatClock(run.createdAt) }),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  const { ready, doc } = toast;
  if (ready.status === 'FAILED') {
    const code = ready.errorCode ?? 'RENDER_FAILED';
    return t.has(`prints.errorCodes.${code}`) ? t.dynamic(`prints.errorCodes.${code}`) : t('prints.errorCodes.other');
  }
  const file = ready.format === 'PDF' ? ready.files.pdf : ready.files.docx;
  return [
    ready.format,
    file ? formatSize(file.sizeBytes) : null,
    doc ? t('admin.toasts.requested', { time: formatClock(doc.createdAt) }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function JobToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const push = (toast: Toast) => {
    if (!mounted.current) return;
    setToasts((list) => [...list.filter((x) => x.key !== toast.key), toast].slice(-MAX_TOASTS));
    setAnnouncement(`${heading(toast)}: ${title(toast)}`);
  };

  useStaffFeed({
    reportReady: (run) => {
      if (run.status !== 'SUCCEEDED' && run.status !== 'FAILED') return;
      if (claim(run.id)) push({ key: run.id, kind: 'report', run });
    },
    documentReady: (ready) => {
      if (!claim(ready.id)) return;
      // Zdarzenie nie ma numeru obiektu ani chwili zlecenia; bez szczegółów komunikat ma samą nazwę rodzaju.
      void api<GeneratedDocumentView>(`/admin/documents/${ready.id}`)
        .then((doc) => push({ key: ready.id, kind: 'document', ready, doc }))
        .catch(() => push({ key: ready.id, kind: 'document', ready, doc: null }));
    },
  });

  const dismiss = (key: string) => setToasts((list) => list.filter((x) => x.key !== key));

  return (
    <>
      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>
      {toasts.length > 0 && (
        <section className="toasts" aria-label={t('admin.toasts.label')}>
          {toasts.map((toast) => (
            <JobToast key={toast.key} toast={toast} onClose={() => dismiss(toast.key)} />
          ))}
        </section>
      )}
    </>
  );
}

function JobToast({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bad = failed(toast);

  const download = () => {
    setError(null);
    if (toast.kind === 'report') {
      void openReportFile(toast.run).catch((e: unknown) => setError(reportErrorMessage(e)));
      return;
    }
    const kind = toast.ready.format === 'PDF' ? 'pdf' : 'docx';
    void openDocumentFile(toast.ready.id, kind, toast.ready.files[kind]).catch((e: unknown) =>
      setError(errorMessage(e)),
    );
  };

  // Ponowienie tworzy nowe zadanie; jego wynik przyjdzie jako nowy komunikat.
  const retry = async () => {
    setBusy(true);
    setError(null);
    try {
      if (toast.kind === 'report') await api(`/admin/report-runs/${toast.run.id}/retry`, { method: 'POST' });
      else await api(`/admin/documents/${toast.ready.id}/retry`, { method: 'POST' });
      onClose();
    } catch (e) {
      setError(toast.kind === 'report' ? reportErrorMessage(e) : errorMessage(e));
      setBusy(false);
    }
  };

  const history =
    toast.kind === 'report' ? (
      <Link className="btn sm" href={`${REPORTS_PATHS.history}?q=${toast.run.shortId}`}>
        {t('reports.export.showInHistory')}
      </Link>
    ) : (
      <Link className="btn sm" href={PRINTS_PATHS.generated}>
        {t('prints.tabs.generated')}
      </Link>
    );

  return (
    <div className={bad ? 'toast failed' : 'toast'}>
      <span className="toast-ic" aria-hidden="true">
        {bad ? <AlertIcon size={16} /> : <CheckIcon size={16} />}
      </span>
      <div className="stack">
        <span className="toast-kind">
          {heading(toast)}
          <span className="visually-hidden">: </span>
        </span>
        <span className="toast-title">{title(toast)}</span>
        <span className="toast-body">{details(toast)}</span>
        <div className="toast-actions">
          {bad ? (
            <button type="button" className="btn primary sm" disabled={busy} onClick={() => void retry()}>
              <RetryIcon size={14} />
              {t('reports.export.retry')}
            </button>
          ) : (
            <button type="button" className="btn primary sm" onClick={download}>
              <DownloadIcon size={14} />
              {t('admin.toasts.download')}
            </button>
          )}
          {history}
        </div>
        {error && (
          <span className="err" role="alert">
            {error}
          </span>
        )}
      </div>
      <button
        type="button"
        className="icon-btn plain"
        aria-label={t('admin.toasts.close')}
        title={t('common.close')}
        onClick={onClose}
      >
        <CloseIcon size={16} />
      </button>
    </div>
  );
}

'use client';

/**
 * Stan połączenia na żywo (ICK U15, ADR 0087; makieta `35-poprawki-jakosci/panel-komunikaty-stan`): tekst zamiast
 * samego koloru kropki. „Na żywo” (kobalt), „Łączenie…” przed pierwszym połączeniem i „Rozłączono, ponawiam…”
 * (bursztyn, pusta kropka) po utracie połączenia; Socket.IO ponawia połączenie samo. `role="status"` ogłasza zmianę.
 * `compact` (tytuł mapy floty): przy połączeniu i łączeniu widać samą kropkę, tekst tylko dla czytnika.
 */
import { useState } from 'react';
import { t } from '../../lib/i18n';

export function LiveStatus({ live, label, compact }: { live: boolean; label: string; compact?: boolean }) {
  const [seen, setSeen] = useState(live);
  // Pierwsze połączenie zapamiętane w trakcie renderu (bez efektu), żeby utrata połączenia nie mignęła jako łączenie.
  if (live && !seen) setSeen(true);
  const state = live ? 'live' : seen ? 'lost' : 'connecting';
  const text = state === 'live' ? label : state === 'lost' ? t('common.liveLost') : t('common.liveConnecting');
  return (
    <span className={state === 'live' ? 'live' : state === 'lost' ? 'live lost' : 'live off'} role="status">
      {compact && state !== 'lost' ? <span className="visually-hidden">{text}</span> : text}
    </span>
  );
}

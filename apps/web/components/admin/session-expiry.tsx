'use client';

/**
 * Koniec sesji panelu (ICK U16, ADR 0080; makiety `35-poprawki-jakosci/panel-sesja-wygasa` i `panel-sesja-przedluz`).
 * Pasek nad treścią każdej strony 5 min przed końcem sesji z odliczaniem i „Przedłuż sesję”; okno ponownego
 * logowania (hasło i kod TOTP) przedłuża sesję bez opuszczania strony. Po wygaśnięciu okno zostaje jako „Sesja
 * wygasła”, a żądania z 401 czekają w `lib/api.ts`, więc ekran i wpisane dane nie giną (WCAG 2.2.1, 2.2.5).
 * Odliczanie nie jest ogłaszane co sekundę; czytnik słyszy komunikat przy 5:00, 1:00 i po wygaśnięciu.
 */
import { useEffect, useRef, useState } from 'react';
import {
  abandonSession,
  errorMessage,
  getSession,
  isSessionExpired,
  onSessionExpired,
  reauthenticate,
  waitForReauth,
} from '../../lib/api';
import { t } from '../../lib/i18n';
import { useSession } from '../../lib/session';
import { CodeInput } from './auth/auth-parts';
import { AlertIcon, ClockIcon, CloseIcon, ShieldIcon } from './icons';

const WARN_MS = 5 * 60_000;
const LAST_MINUTE_MS = 60_000;

const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export function SessionExpiry() {
  const { sessionEndsAt, logout } = useSession();
  const [now, setNow] = useState(() => Date.now());
  const [hidden, setHidden] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [expired, setExpired] = useState(isSessionExpired);
  const [announcement, setAnnouncement] = useState('');
  const announced = useRef<Set<string>>(new Set());
  const remaining = sessionEndsAt - now;

  // Zegar co sekundę tylko w ostatnich 5 minutach; wcześniej jeden budzik na początek ostrzeżenia.
  useEffect(() => {
    const left = sessionEndsAt - Date.now();
    if (left > WARN_MS) {
      const timer = setTimeout(() => setNow(Date.now()), Math.min(left - WARN_MS, 2 ** 31 - 1));
      return () => clearTimeout(timer);
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sessionEndsAt, now > sessionEndsAt - WARN_MS]);

  // Nowa sesja (przedłużenie tutaj albo w innej karcie): pasek znika, komunikaty mogą wrócić przy kolejnym końcu.
  useEffect(() => {
    setHidden(false);
    announced.current.clear();
    setNow(Date.now());
  }, [sessionEndsAt]);

  useEffect(
    () =>
      onSessionExpired((value) => {
        setExpired(value);
        if (value) setDialog(true);
      }),
    [],
  );

  // Czas minął, zanim żądanie dostało 401: żądania od teraz czekają na przedłużenie.
  useEffect(() => {
    if (remaining <= 0 && !isSessionExpired()) void waitForReauth();
  }, [remaining]);

  useEffect(() => {
    const say = (key: string, text: string) => {
      if (announced.current.has(key)) return;
      announced.current.add(key);
      setAnnouncement(text);
    };
    if (expired) say('expired', t('admin.session.announceExpired'));
    else if (remaining > 0 && remaining <= LAST_MINUTE_MS) say('minute', t('admin.session.announceMinute'));
    else if (remaining > 0 && remaining <= WARN_MS) say('warn', t('admin.session.announceWarn'));
  }, [remaining, expired]);

  const showBar = !expired && remaining > 0 && remaining <= WARN_MS && !(hidden && remaining > LAST_MINUTE_MS);

  // Pasek ostatni: styl `.session-bar + .page-main` zmniejsza górny odstęp strony pod paskiem.
  return (
    <>
      <div className="visually-hidden" role="alert">
        {announcement}
      </div>
      <ReauthDialog
        open={dialog || expired}
        expired={expired}
        remaining={remaining}
        onClose={() => setDialog(false)}
        onLogout={() => {
          setDialog(false);
          void logout();
        }}
      />
      {showBar && (
        <div className="session-bar" role="region" aria-label={t('admin.session.region')}>
          <span className="ic" aria-hidden="true">
            <ClockIcon size={16} />
          </span>
          <span className="text">
            <b>
              {t('admin.session.expiresIn')}{' '}
              <span className="num" aria-live="off">
                {clock(remaining)}
              </span>
            </b>
            {t('admin.session.barText', { length: sessionLength() })}
          </span>
          <button type="button" className="btn primary" aria-haspopup="dialog" onClick={() => setDialog(true)}>
            {t('admin.session.extend')}
          </button>
          {remaining > LAST_MINUTE_MS && (
            <button
              type="button"
              className="icon-btn"
              aria-label={t('admin.session.hide')}
              title={t('admin.session.hide')}
              onClick={() => setHidden(true)}
            >
              <CloseIcon size={16} />
            </button>
          )}
        </div>
      )}
    </>
  );
}

const sessionLength = () =>
  getSession()?.remembered ? t('admin.session.lengthRemembered') : t('admin.session.lengthShift');

function ReauthDialog(props: {
  open: boolean;
  expired: boolean;
  remaining: number;
  onClose: () => void;
  onLogout: () => void;
}) {
  const { open, expired, remaining, onClose, onLogout } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const email = getSession()?.staff.email ?? '';

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) {
      dialog?.showModal();
      // `showModal` ustawia fokus na pierwszym polu (e-mail tylko do odczytu): hasło dostaje fokus jawnie.
      passwordRef.current?.focus();
    }
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  const reset = () => {
    setPassword('');
    setCode('');
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await reauthenticate(password, code);
      reset();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      className="confirm reauth"
      aria-labelledby="reauth-title"
      aria-describedby="reauth-lead"
      // Po wygaśnięciu okna nie da się zamknąć: praca na ekranie czeka na ponowne logowanie. Chrome pozwala anulować
      // `cancel` tylko po interakcji użytkownika, więc okno zamknięte mimo to (Escape) otwiera się od razu ponownie.
      onCancel={(e) => {
        if (expired) e.preventDefault();
      }}
      onClose={() => {
        if (expired) {
          ref.current?.showModal();
          passwordRef.current?.focus();
          return;
        }
        reset();
        onClose();
      }}
    >
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="dlg-head">
          <span className={expired ? 'dlg-ic warn' : 'dlg-ic accent'} aria-hidden="true">
            {expired ? <ClockIcon size={20} /> : <ShieldIcon size={20} />}
          </span>
          <div>
            <h2 id="reauth-title">{expired ? t('admin.session.expiredTitle') : t('admin.session.dialogTitle')}</h2>
            <p id="reauth-lead">
              {expired ? t('admin.session.expiredLead') : t('admin.session.dialogLead', { length: sessionLength() })}
            </p>
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor="reauth-email">
            {t('admin.auth.email')}
          </label>
          <input id="reauth-email" className="input ro" value={email} readOnly autoComplete="username" />
        </div>
        <div className="field">
          <label className="label" htmlFor="reauth-password">
            {t('admin.auth.password')}
          </label>
          <input
            id="reauth-password"
            className="input"
            type="password"
            ref={passwordRef}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="field">
          <span className="label" id="reauth-code">
            {t('admin.auth.totpCodeLabel')}
          </span>
          <CodeInput value={code} onChange={setCode} label={t('admin.auth.totpCodeLabel')} invalid={error !== null} />
          <span className="hint">{t('admin.session.attemptsNote')}</span>
        </div>
        {error && (
          <div className="auth-error" role="alert">
            <AlertIcon size={15} />
            {error}
          </div>
        )}
        <div className="reauth-actions">
          {!expired && (
            <span className="reauth-left">
              <ClockIcon size={15} />
              {t('admin.session.expiresInShort')} <span className="num">{clock(remaining)}</span>
            </span>
          )}
          <span className="spacer" />
          {expired ? (
            <button type="button" className="btn" onClick={() => abandonSession()}>
              {t('admin.session.otherAccount')}
            </button>
          ) : (
            <button type="button" className="btn" onClick={onLogout}>
              {t('admin.session.logout')}
            </button>
          )}
          <button type="submit" className="btn primary" disabled={busy || !password || code.length !== 6}>
            {expired ? t('admin.auth.loginSubmit') : t('admin.session.extend')}
          </button>
        </div>
      </form>
    </dialog>
  );
}

'use client';

import { useEffect, useRef } from 'react';

/**
 * Natywny `<dialog>` otwierany przy montowaniu (fokus w środku i Escape z przeglądarki). Okno znika z DOM razem
 * z komponentem, bez `close()`, więc przeglądarka nie oddaje fokusu sama: hook zapamiętuje element, który miał fokus
 * przed otwarciem, i wraca do niego przy odmontowaniu (ICK U11, grupa 16 iteracji 9). Tryb ścisły Reacta sprząta
 * i powtarza efekt przy wciąż podłączonym oknie, więc wtedy fokus zostaje w oknie, a zapamiętany element się
 * nie zmienia.
 */
export function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    opener.current ??= document.activeElement;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.isConnected) return;
      const target = opener.current;
      if (target instanceof HTMLElement && target.isConnected) target.focus();
    };
  }, []);
  return ref;
}

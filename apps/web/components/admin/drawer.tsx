'use client';

/**
 * Szuflada wysuwana z prawej strony (filtry listy, panel uprawnienia, wycofanie zgody) jako natywny `<dialog>`
 * z `showModal()` (ICK U11, ADR 0087): fokus wchodzi do środka i w nim zostaje, Escape i kliknięcie w zasłonę
 * zamykają, a po zamknięciu przeglądarka oddaje fokus elementowi, który szufladę otworzył.
 * Szuflada jest otwarta, dopóki jest zamontowana: rodzic pokazuje ją warunkowo i chowa w `onClose`.
 */
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';

interface DrawerProps {
  /** Identyfikator nagłówka szuflady (`aria-labelledby`). */
  labelledBy: string;
  className?: string;
  /**
   * Element, który dostaje fokus po otwarciu. `showModal` ustawia fokus na pierwszym elemencie (zwykle „Zamknij”)
   * i pomija `autoFocus` Reacta, więc inny cel trzeba wskazać jawnie.
   */
  initialFocus?: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
}

export function Drawer({ labelledBy, className, initialFocus, onClose, children }: DrawerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // Efekt układu: okno otwiera się przed pierwszym malowaniem, a przy odmontowaniu zamyka się, zanim React usunie
  // je z dokumentu (`close()` oddaje fokus; samo usunięcie otwartego okna zostawia fokus na `body`).
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    let pressedOutside = false;
    // Zdarzenie `close` przychodzi z kolejki zadań, nie od razu. W trybie ścisłym Reacta (development) efekt
    // jest sprzątany i uruchamiany ponownie: zdarzenie z `close()` w sprzątaniu dociera po ponownym `showModal()`
    // i zamknęłoby właśnie otwartą szufladę. Otwarte okno w chwili zdarzenia znaczy, że zamknięcie jest nieaktualne.
    const onDialogClose = () => {
      if (!dialog.open) close.current();
    };
    // Kliknięcie w zasłonę trafia w sam `<dialog>` (treść wypełnia go w całości); zaznaczanie tekstu, które
    // kończy się poza szufladą, nie zamyka jej.
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = event.target === dialog;
    };
    const onClick = (event: MouseEvent) => {
      if (pressedOutside && event.target === dialog) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener('close', onDialogClose);
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('click', onClick);
    if (!dialog.open) dialog.showModal();
    initialFocus?.current?.focus();
    return () => {
      dialog.removeEventListener('close', onDialogClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('click', onClick);
      if (dialog.open) dialog.close();
    };
    // Otwarcie tylko przy montowaniu; `initialFocus` to obiekt ref, stały między renderami.
  }, []);

  return (
    <dialog ref={ref} className={className ? `drawer ${className}` : 'drawer'} aria-labelledby={labelledBy}>
      {children}
    </dialog>
  );
}

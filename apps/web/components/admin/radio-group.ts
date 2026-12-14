/**
 * Grupa przycisków `role="radio"` według wzorca WAI-ARIA „Radio Group” (ICK U12, ADR 0087): w kolejności Tab jest
 * tylko wybrana opcja (albo pierwsza, gdy nic nie wybrano), a strzałki przenoszą fokus i wybór na sąsiednią opcję.
 * Kontener ma `role="radiogroup"` z etykietą i `onKeyDown={radioGroupKeyDown}`, opcje `aria-checked` i `tabIndex`
 * z `radioTabIndex`.
 */
import type { KeyboardEvent } from 'react';

const STEP: Partial<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function radioGroupKeyDown(event: KeyboardEvent<HTMLElement>): void {
  const step = STEP[event.key];
  if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
  const radios = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)'));
  const index = radios.indexOf(event.target as HTMLElement);
  if (index < 0) return;
  event.preventDefault();
  const next = radios[(index + step + radios.length) % radios.length]!;
  next.focus();
  // Wybór idzie przez zwykłą obsługę kliknięcia opcji, więc zachowuje się tak samo jak kliknięcie myszą.
  next.click();
}

/** `tabIndex` opcji: 0 dla wybranej (albo pierwszej, gdy nic nie wybrano), -1 dla pozostałych. */
export const radioTabIndex = (checked: boolean, index: number, anyChecked: boolean): 0 | -1 =>
  checked || (!anyChecked && index === 0) ? 0 : -1;

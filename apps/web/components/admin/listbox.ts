'use client';

import { type KeyboardEvent, useEffect, useState } from 'react';

/**
 * Klawiatura pola wyboru z listą (`role="combobox"` + `role="listbox"`, wzorzec ARIA APG z
 * `aria-activedescendant`): fokus zostaje w polu, strzałki przesuwają wskazaną opcję, Enter ją wybiera,
 * Escape zamyka listę. Opcje nie są osobnymi przystankami fokusu (bez przycisków w `role="option"`, ICK U12).
 */
export function useListboxKeys(options: {
  listId: string;
  count: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  onPick: (index: number) => void;
}) {
  const { listId, count, open, setOpen, onPick } = options;
  const [active, setActive] = useState(-1);

  useEffect(() => setActive(-1), [count, open]);
  useEffect(() => {
    if (active >= 0) document.getElementById(optionId(listId, active))?.scrollIntoView({ block: 'nearest' });
  }, [listId, active]);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (count === 0) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i < 0 ? (step > 0 ? 0 : count - 1) : (i + step + count) % count));
    } else if (e.key === 'Enter' && open && active >= 0 && active < count) {
      e.preventDefault();
      onPick(active);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  return {
    active,
    onKeyDown,
    activeDescendant: open && active >= 0 && active < count ? optionId(listId, active) : undefined,
    optionId: (index: number) => optionId(listId, index),
  };
}

const optionId = (listId: string, index: number) => `${listId}-${index}`;

import { AccessibilityInfo, Platform } from 'react-native';

let region: HTMLElement | null = null;

/**
 * Ogłoszenie dla czytnika ekranu (ICK U14, ADR 0087, WCAG 4.1.3): VoiceOver i TalkBack nie odczytują same
 * `role="alert"` ani zmiany treści. W wersji web `announceForAccessibility` z react-native-web nic nie robi, więc
 * tekst trafia do ukrytego regionu `aria-live="polite"`.
 */
export function announce(text: string): void {
  if (!text) return;
  if (Platform.OS !== 'web') {
    AccessibilityInfo.announceForAccessibility(text);
    return;
  }
  if (typeof document === 'undefined') return;
  if (!region) {
    region = document.createElement('div');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('role', 'status');
    Object.assign(region.style, {
      position: 'absolute',
      width: '1px',
      height: '1px',
      overflow: 'hidden',
      clip: 'rect(0 0 0 0)',
      whiteSpace: 'nowrap',
    });
    document.body.appendChild(region);
  }
  // Ten sam tekst drugi raz też musi zostać odczytany: najpierw pusty region, potem treść.
  const target = region;
  target.textContent = '';
  setTimeout(() => {
    target.textContent = text;
  }, 50);
}

// Hermes na iOS nie ma Intl.PluralRules, a teksty z liczbą ({count, plural, …}) bez niego kończą się błędem renderu.
// Polyfill włącza się tylko bez natywnej implementacji (przeglądarka i Android jej nie podmieniają).
import '@formatjs/intl-pluralrules/polyfill.js';
import '@formatjs/intl-pluralrules/locale-data/pl.js';
import { createTranslator } from '@hulajnogi/shared';
import messages from './pl.json';

/**
 * Etykiety aplikacji z pliku tłumaczeń (ADR 0027, ADR 0032); w komponentach tylko klucze.
 * Treści merytoryczne (np. hasło na ekranie startowym) przejdą do bloków treści z API w iteracji 7.
 */
export const t = createTranslator(messages, 'pl');

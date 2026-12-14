import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/**
 * Szablon strony wersji web (statyczne renderowanie Expo Router). Język polski dla czytników ekranu i tłumaczy
 * przeglądarki (ICK U7, WCAG 3.1.1); tytuł karty ustawia `useDocumentTitle` w układzie z nazwy ekranu.
 */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="pl">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}

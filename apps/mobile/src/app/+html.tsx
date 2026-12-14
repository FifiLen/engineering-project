import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/**
 * Szablon strony wersji web (statyczne renderowanie Expo Router). Język polski dla czytników ekranu i tłumaczy
 * przeglądarki (ICK U7, WCAG 3.1.1); tytuł karty ustawia `useDocumentTitle` w układzie z nazwy ekranu.
 * Od Expo Router 58 szablon sam wstawia style, skrypty i metadane z `useServerDocumentContext` (bez `headNodes`
 * i `bodyNodes` strona nie ładuje JavaScriptu ani stylów react-native-web).
 */
export default function Root({ children }: PropsWithChildren) {
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } = useServerDocumentContext();
  return (
    <html {...htmlAttributes} lang="pl">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <ScrollViewStyleReset />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}

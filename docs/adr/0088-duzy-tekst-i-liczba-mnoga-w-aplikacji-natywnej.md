# ADR 0088: Duży tekst i liczba mnoga w aplikacji natywnej

- **Status:** zaakceptowana
- **Data:** 2026-12-15

## Kontekst

ADR 0087 (U13) zapisał zasady dużego tekstu:
- `minHeight` zamiast stałej wysokości;
- przewijany arkusz przejazdu;
- `maxFontSizeMultiplier` 1,5 tylko w elementach na mapie o stałym rozmiarze.

Sprawdzenie w symulatorze iOS (development build, iPhone 16 Pro, iOS 18.6) zostawił na koniec kroku 6. Sprawdzenie 15 grudnia 2026 przy największym rozmiarze Dynamic Type (AX5, `fontScale` ≈ 3,1) pokazało, że te zasady nie wystarczają:
- **Karta hulajnogi nad mapą:** zamieniła się w kolumnę po jednej literze i zasłoniła górne przyciski mapy.
- **Duże liczby:** procent baterii (36 pt) rósł razem z tekstem.
- **Ekran szczegółów hulajnogi:** nie przewijał się, więc suwak odblokowania był poza ekranem.
- **Ekrany aparatu (skan, zdjęcie parkowania):** tytuł wchodził na ramkę.
- **Teksty z `numberOfLines={1}`:** kończyły się wielokropkiem, np. podtytuł wiersza pomocy w przejeździe.
- **Kwoty w wierszach `Lines`:** łamały się w środku („30,6 / 0 zł”).

Makieta `35-poprawki-jakosci/mobile-duzy-tekst` z 13 grudnia daje regułę, której ADR 0087 nie przeniósł:
- tekst rośnie najwyżej 2 razy (200% z WCAG 1.4.4);
- duże liczby nie rosną;
- arkusze mają `maxHeight` i przewijanie;
- nic nie jest ucięte.

W tym samym sprawdzeniu lista „W pobliżu” skończyła się błędem renderu `Intl.PluralRules is not available`. Hermes na iOS nie ma `Intl.PluralRules`, a tłumacz z `packages/shared` (`intl-messageformat`) używa go przy każdym tekście `{…, plural, …}`. Takich tekstów jest w aplikacji sześć, od iteracji 2 (np. „Została 1 próba” przy błędnym kodzie SMS). Testy, wersja web i Node mają `Intl.PluralRules`, więc błąd był widoczny tylko w aplikacji natywnej na iOS.

Sprawdzone 15 grudnia 2026:
- **`Text` w React Native 0.88:** to komponent funkcyjny, więc `Text.defaultProps` nie działa i nie da się ustawić `maxFontSizeMultiplier` dla wszystkich tekstów naraz. Potrzebny jest własny komponent.
- **`@formatjs/intl-pluralrules` 7.2.1** (4 grudnia 2026):
  - zależności: `@formatjs/bigdecimal` 0.2.12 i `@formatjs/intl-localematcher` 0.10.4, obie starsze niż 3 dni;
  - `polyfill.js` podmienia `Intl.PluralRules` tylko wtedy, gdy go brak;
  - dane `locale-data/pl.js` mają kategorie `one`, `few`, `many`, `other`.

## Rozważane opcje

**Granica powiększenia tekstu**
1. **`maxFontSizeMultiplier` w każdym tekście osobno.** 359 elementów `Text` i `TextInput`; nowy tekst łatwo pominąć.
2. **Własne `Text` i `TextInput` w `components/text.tsx` z regułą lintera, która zabrania ich importu z `react-native`.** Jedno miejsce z zasadą, a linter pilnuje nowych ekranów.
3. **`allowFontScaling={false}`.** Wyłącza Dynamic Type, wbrew WCAG 1.4.4.

**Liczba mnoga**
1. **Polyfill formatjs w aplikacji.** Standardowa droga dla `intl-messageformat` w React Native, tylko dane dla `pl`.
2. **Własna funkcja liczby mnogiej w `shared`.** Trzeba by zastąpić `intl-messageformat` albo podsuwać mu atrapę `Intl.PluralRules`; więcej kodu do utrzymania.
3. **Teksty bez `plural`.** Gorsza polszczyzna („1 kodów”).

## Decyzja

Opcja 2 dla tekstu i opcja 1 dla liczby mnogiej.

- **`components/text.tsx`:**
  - `Text` i `TextInput` mają `maxFontSizeMultiplier` 2 (`MAX_FONT_SCALE`);
  - tekst od 36 pt (`LARGE_DISPLAY_SIZE`: licznik przejazdu, saldo, bateria na karcie) ma 1;
  - własna wartość w propsach wygrywa (pigułki nad mapą i etykieta suwaka mają 1,5);
  - przy dużym tekście (`useLargeText`, `fontScale` ≥ 1,35) `numberOfLines={1}` przestaje ucinać, chyba że element ma `adjustsFontSizeToFit` (stały kształt, np. suwak);
  - `useLargeText` i `LARGE_TEXT_SCALE` są w tym pliku, a `ui.tsx` je dalej eksportuje.
- **Reguła lintera:** `no-restricted-imports` w `apps/mobile/eslint.config.js` zabrania `Text` i `TextInput` z `react-native` poza `components/text.tsx`.
- **Arkusze:**
  - `FloatingSheet` przy dużym tekście ma `maxHeight` 62% ekranu (`MAP_SHEET_MAX`) i przewijaną treść; `scroll={false}` wyłącza to dla arkusza z własną listą;
  - `BottomSheet` ma do 85% ekranu z przewijaniem;
  - arkusz przejazdu ma przy dużym tekście też `MAP_SHEET_MAX` (makieta mówi 85%; odstępstwo w dzienniku 15 grudnia: przy 85% arkusz zasłaniał komunikat strefy i prowadzenia u góry).
- **Układ przy dużym tekście:**
  - wiersze karty hulajnogi przechodzą w kolumnę, a render hulajnogi znika z karty;
  - `Stats inCard` układa liczby w wiersze z odstępem od krawędzi karty;
  - wartość w `Lines` przechodzi w całości pod etykietę (`flexWrap`);
  - ekran hulajnogi przewija treść nad przypiętym suwakiem;
  - ramka skanu i zdjęcia zaczyna się pod nagłówkiem (wysokości z `onLayout`).
- **Liczba mnoga:** `apps/mobile/src/i18n/index.ts` importuje `@formatjs/intl-pluralrules/polyfill.js` i `locale-data/pl.js` przed `createTranslator`. Kolejność pilnuje test w `apps/web/test/quality.test.ts`.

Reszta ADR 0087 (U13 i U18) zostaje bez zmian; ta decyzja zastępuje tylko zdanie o `maxFontSizeMultiplier` 1,5.

## Konsekwencje

Pozytywne:

- przy AX5 ekrany przejazdu, mapy, profilu, portfela, płatności, zgłoszeń, pomocy i aparatu pokazują całą treść, a przyciski są osiągalne;
- teksty z liczbą działają w aplikacji natywnej na iOS (wcześniej błąd renderu);
- nowy ekran dostaje granicę powiększenia bez pamiętania o niej.

Negatywne i ryzyka:

- powyżej 200% tekst przestaje rosnąć; użytkownik AX5 dostaje 200%, nie 310% (WCAG 1.4.4 wymaga 200%);
- przy dużym tekście karta hulajnogi nie ma renderu (odstępstwo od makiety karty, zapisane w dzienniku);
- polyfill to nowa zależność aplikacji (ok. 140 kB źródeł przed minifikacją, z dopasowaniem języków i liczbami dziesiętnymi); włącza się tylko bez natywnego `Intl.PluralRules` (w przeglądarce nie);
- Android i prawdziwy telefon nie były sprawdzane (jak w development buildzie z 27 listopada).

## Powiązane

ADR 0032 (teksty z pliku tłumaczeń), ADR 0087 (U13, U18), makieta `docs/projekt/ekrany/35-poprawki-jakosci/mobile-duzy-tekst.html`, [`docs/obrona/ick.md`](../obrona/ick.md), dziennik z 15 grudnia 2026.

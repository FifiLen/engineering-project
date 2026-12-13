# ADR 0087: Dostępność i użyteczność interfejsu po przeglądzie ICK

- **Status:** zaakceptowana
- **Data:** 2026-12-13

## Kontekst

Przegląd ICK z 13 grudnia 2026 ([`docs/obrona/ick.md`](../obrona/ick.md)) objął heurystyki Nielsena, zasady Shneidermana, WCAG 2.2 AA i przebieg axe-core na 121 trasach w dwóch trybach. Wynik to 28 ustaleń: 4 wysokie, 14 średnich i 10 niskich. Autor zdecydował, że poprawiamy wysokie i średnie (U1–U18). Niskie idą do [arc42 §11](../arc42/11-ryzyka-i-dlug-techniczny.md), oprócz tych, które naprawia ten sam mechanizm (U23, U25, U26).

Część poprawek to wspólne mechanizmy, które zostaną w projekcie na stałe (tokeny, strażniki, wzorce potwierdzeń). Część zmienia regułę biznesową: blokada z panelu w trakcie przejazdu. Ten ADR zapisuje te decyzje, a pojedyncze poprawki opisują ustalenia w `ick.md`.

Sprawdzone 13 grudnia 2026:
- **Tokeny trybu ciemnego:** `tokens.json` ma w trybie ciemnym `accentOnDark: #7A88FF`. Ma on kontrast 5,74:1 do `bg` (#16181D) i 5,15:1 do `surface` (#1F2229).
  - Panel nie nadpisuje `--accent` w trybie ciemnym (`globals.css:22-40`) i ma 53 użycia `color: var(--accent)`.
  - Aplikacja ma w trybie ciemnym `accent: #2B3FF5`, a `#7A88FF` tylko jako `accentMap` (42 użycia `color: theme.accent`).
  - Aktywna pozycja menu: `#7A88FF` na `#252A4A` to 4,50:1, czyli na samej granicy.
- **Obramowania pól:** `line` (#E3E3DE) ma 1,2–1,4:1. Szary `#868990` ma 3,50:1 do `surface` i 3,24:1 do `bg`.
- **Komendy z mapy:** `ensurePanelCommandAllowed` w `packages/core/src/fleet/commands.ts:50-63` ogranicza tylko `UNLOCK`, więc `LOCK` z mapy przechodzi przy otwartym przejeździe.
- **Biblioteki aplikacji:**
  - Expo SDK 58 z `expo-router` ~58.0.30 eksportuje `usePreventRemove`;
  - `react-native-reanimated` 4.7.1 ma `useReducedMotion`;
  - `AccessibilityInfo.announceForAccessibility` jest w React Native.

  Aplikacja nie ma `@react-native-community/netinfo`.
- **Narzędzie przeglądu:** `pnpm a11y:scan` (`tools/a11y`) powtarza przegląd. Stan wyjściowy to `docs/obrona/ick/axe/2026-12-13.json`.

## Rozważane opcje

Kolor tekstu akcji w trybie ciemnym:

1. **Zmiana `accent` na `#7A88FF` w trybie ciemnym.** Jedna zmiana, ale tła przycisków z białym tekstem dostałyby 2,9:1, a kobalt przestałby być jednym kolorem akcji.
2. **Osobny token tekstu akcji (`accentText`).** Wartość `#2B3FF5` w jasnym i `#7A88FF` w ciemnym. Tła i obramowania przycisków zostają kobaltowe, a tekst i ikony linii używają nowego tokenu. Tak mówi już zasada 5 design systemu.

Ochrona przed pomyłką przy działaniach płatnych i nieodwracalnych:

1. **Przytrzymanie przycisku.** Mało tekstu, ale niedostępne bez precyzyjnego dotyku i niezgodne z WCAG 2.5.7, tak jak suwak.
2. **Arkusz albo okno potwierdzenia ze skutkiem i kosztem.** Ten sam wzorzec co anulowanie rezerwacji i „Zakończ zdalnie”.

## Decyzja

Opcja 2 w obu przypadkach, a do tego mechanizmy niżej. Makiety: `docs/projekt/ekrany/35-poprawki-jakosci/`.

### Tokeny i kontrast (U1, U9, U25)

- **Nowe tokeny w `tokens.json`** (z kopią w `--accent-text`, `theme.accentText` i `packages/shared`):
  - `accentText`: jasny `#2B3FF5`, ciemny `#7A88FF`. Zastępuje `accentOnDark` i `accentMap`.
  - `lineStrong`: obramowania pól i pól wyboru, co najmniej 3:1 do `bg` i `surface` w obu trybach: jasny `#8A8C93` (3,36:1 i 3,10:1), ciemny `#737781` (3,55:1 i 3,96:1). Zastępuje też `--checkbox`.
  - ciemny `accentTint`: `#21264A` zamiast `#252A4A`, więc `accentText` ma na nim 4,71:1 zamiast 4,50:1.
  - `neutralTint`: dziś jest tylko w CSS panelu.
- **Zamiana użyć:** każde `color: var(--accent)` i `color: theme.accent` zmienia się na `accentText`. Tła przycisków zostają kobaltowe.
- **Aktywna pozycja menu w trybie ciemnym:** `accentText` na nowym ciemnym `accentTint` (plansza `panel-ciemny-tekst-akcji`). Obwódka fokusu w trybie ciemnym też ma kolor `accentText`.
- **Pigułki i tła ostrzeżeń:** pigułki `muted` dostają tło `surface` (zamiast `#EDEDE9`), a `dangerTint` jest o ton jaśniejszy. Docelowo wszystkie pary tekstu mają co najmniej 4,5:1.
- **Wykres stanów floty:** segmenty dostają obramowanie `surface`, więc sąsiednie kolory da się rozróżnić bez progu kontrastu (U25).
- **Test kontrastu par tokenów** w `packages/shared` (D7 planu):
  - lista par z rolą: tekst 4,5:1, element interfejsu 3:1;
  - obejmuje oba tryby;
  - nowa para bez progu nie przejdzie CI.

### Reguła i potwierdzenia działań (U2, U3, U4, U8)

- **Blokada z panelu w trakcie przejazdu (U4):**
  - `ensurePanelCommandAllowed` odrzuca `LOCK` przy otwartym przejeździe kodem `SCOOTER_HAS_OPEN_RENTAL`;
  - panel w tym stanie pokazuje „Zakończ zdalnie” (okno z iteracji 3, [ADR 0036](0036-proces-wypozyczenia-w-api.md));
  - „Zablokuj” na wolnej hulajnodze wymaga potwierdzenia;
  - przycisk komendy jest zajęty do potwierdzenia albo przekroczenia czasu, więc podwójne kliknięcie nie wyśle dwóch komend;
  - „Dzwonek” zostaje bez potwierdzenia (nieszkodliwy), ale też jest zajęty w trakcie wysyłki.
- **Odblokowanie (U3):** pod suwakiem jest przycisk tekstowy „Odblokuj bez przesuwania”. Otwiera arkusz z numerem, baterią i stawkami, a „Odblokuj” w arkuszu wysyła to samo żądanie co suwak. Gdy start wymaga płatności, potwierdzeniem jest istniejący arkusz bramki płatności, więc klient nie potwierdza dwa razy. W wersji web suwak obsługuje też strzałki i Enter.
- **Zakończenie przejazdu (U8):** „Zakończ” w strefie parkowania (także z pauzy) otwiera arkusz z czasem, dystansem, kosztem do tej chwili i nazwą strefy, z „Zakończ przejazd” i „Jedź dalej”. Poza strefą od razu pojawia się istniejący komunikat „Tu nie zakończysz jazdy”. To zmiana wobec makiety `20-mobile-wypozyczenie`, która przewidywała jedno dotknięcie.
- **Pomoc w trakcie przejazdu (U2):**
  - `RideTakeover` dopuszcza `/pomoc`, `/zglos` i `/zasady`;
  - ekran przejazdu ma wejście „Pomoc i zgłoszenie” z telefonem pomocy;
  - zgłoszenie z przejazdu ma wybraną bieżącą hulajnogę i powiązanie z przejazdem ([ADR 0055](0055-zgloszenia-i-proces-serwisowy.md)).

### Strażnik niezapisanych zmian i sesja (U5, U16)

- **Panel:**
  - hak `useUnsavedChanges(changed)` przechwytuje przejścia odnośnikami panelu i pokazuje okno „Niezapisane zmiany” ze zmienionymi polami oraz przyciskami „Odrzuć zmiany”, „Zostań” i „Zapisz i przejdź”. Zamknięcie i przeładowanie karty obsługuje `beforeunload`;
  - przycisku „Wstecz” przeglądarki App Router nie pozwala zatrzymać. To ograniczenie opisujemy w pracy;
  - używają go `ResourceForm` i edytory, które dziś mają własne strażniki (strefy, treści, szablony powiadomień), więc te strażniki znikają.
- **Aplikacja:** `usePreventRemove` z Expo Router na formularzach. `/dane` pyta „Przerwać rejestrację?” przed wylogowaniem.
- **Koniec sesji panelu:** ostrzeżenie 5 min przed końcem i przedłużenie w oknie ([ADR 0080](0080-sesja-operatora-przy-kazdym-zadaniu.md)).

### Błędy, tytuły, język i etykiety (U6, U7, U17, U23, U26)

- **Kompletność tłumaczeń:** test zbiera kody `DomainError` z core, kody błędów repozytoriów i kody filtrów API. Sprawdza, że każdy ma klucz `error.*` w `apps/web/messages/pl.json` i `apps/mobile/src/i18n/pl.json` (aplikacja tylko dla kodów punktów klienta). Drugi test sprawdza etykietę każdego enuma z `packages/shared` używanego w panelu (U23).
- **Tytuły i język:**
  - każda trasa panelu ma `metadata.title` z szablonem „%s · panel [nazwa]”;
  - aplikacja web ma `app/+html.tsx` z `lang="pl"` i tytuł z nagłówka ekranu.
- **Nazwy dostępne** zaczynają się od widocznego tekstu, np. „Strefy, pokaż legendę” (U26).
- **Błędy w aplikacji:** `ErrorBox` przyjmuje `onRetry` i pokazuje „Spróbuj ponownie” obok „Wstecz”.
- **Błędy w formularzach panelu:** po nieudanym zapisie podsumowanie błędów nad formularzem z odnośnikami do pól, fokus na pierwszym polu z `aria-invalid` i tekst błędu połączony z polem przez `aria-describedby`. Dotyczy także okien portfela i zwrotu.

### Fokus, role ARIA, cele dotykowe, duży tekst i ruch (U11, U12, U13, U18)

- **Szuflady panelu:** szuflada filtrów i panel uprawnień przechodzą na natywny `<dialog>` z `showModal()` (wzór: `confirm-dialog.tsx`). Fokus wchodzi do środka, zostaje w nim i wraca po zamknięciu.
- **Obwódka fokusu:** `:focus-visible` także na polach z klasą `.changed`.
- **Pasek akcji zbiorczych:** lista ma odstęp u dołu na jego wysokość.
- **Role ARIA:**
  - aplikacja: pola wyboru i przełączniki dostają `accessibilityState={{ checked }}`, a odnośniki regulaminu wychodzą poza pole wyboru zgody;
  - panel: pigułki wyboru dostają `aria-checked` i obsługę strzałek, a stan pusty listy wychodzi poza `role="table"`.
- **Cele dotykowe:** co najmniej 44 pt (zasada 6 design systemu) przez `minHeight` albo `hitSlop`. Dotyczy awatara, „Strefy”, pigułek kategorii, przełącznika motywu, odnośników w tekście i wierszy zgód.
- **Duży tekst:**
  - przyciski, pola i arkusze używają `minHeight` zamiast stałej wysokości;
  - arkusz przejazdu się przewija;
  - `maxFontSizeMultiplier` (1,5) tylko w elementach na mapie o stałym rozmiarze (znaczniki, przyciski okrągłe).

  Sprawdzenie w symulatorze iOS z największym rozmiarem tekstu.
- **Ograniczenie ruchu:** `useReducedMotion` wyłącza animację kamery mapy, przejścia arkuszy i sprężynę suwaka.
- **Lista „W pobliżu” (U18):** pigułka „W pobliżu” obok „Strefy” otwiera arkusz z hulajnogami z tej samej odpowiedzi `GET /scooters/nearby`: numer, wariant, odległość, czas dojścia, bateria i zasięg. Wiersz jest jednym elementem z pełną etykietą dla czytnika. To alternatywa dla znaczników, których czytnik ekranu nie widzi.

### Stan, łączność i komunikaty (U14, U15)

- **Komunikaty zadań w tle w panelu:** region komunikatów w układzie panelu (`role="status"`) słucha `report.ready` i `document.ready` z pokoju `staff:{id}`. Pokazuje komunikat z „Pobierz” także po zamknięciu okna eksportu.
- **Ogłoszenia w aplikacji:** `AccessibilityInfo.announceForAccessibility` przy zmianie stanu rezerwacji i przejazdu, komunikatach stref i wyniku odblokowania.
- **Stan połączenia na żywo:** pigułka ma tekst stanu („Na żywo”, „Rozłączono, ponawiam…”), a nie sam kolor, tak jak na mapie floty.
- **Brak połączenia w aplikacji:** pasek „Brak połączenia · dane z {godzina}” nad mapą i ekranem przejazdu. Stan wyznacza rozłączenie Socket.IO albo nieudane żądanie, bez nowej zależności. Po powrocie połączenia aplikacja odświeża dane.

### Sesja aplikacji przy wejściu z adresu (U10)

- **Wspólny strażnik:** `useSessionGate` w `apps/mobile/src/lib/session.tsx` czeka na `status !== 'loading'`, zanim ekran podejmie decyzję o przekierowaniu.
- **`/witaj` przy zalogowanym kliencie** przekierowuje na `homeFor(me)`.

Po poprawce `tools/a11y` może otwierać ekrany wprost z adresu, bez obejścia przez `/` i historię przeglądarki.

### Sprawdzenie

- Testy jednostkowe reguł i haków, test kontrastu tokenów i test kluczy tłumaczeń.
- Pełny `pnpm a11y:scan` po poprawkach z porównaniem z przeglądem z 13 grudnia w `docs/obrona/ick.md`.
- Próba w symulatorze iOS z VoiceOver, największym tekstem i ograniczeniem ruchu.

## Konsekwencje

Pozytywne:

- Tryb ciemny spełnia WCAG 1.4.3 bez zmiany koloru akcji, a test tokenów pilnuje kontrastu przy każdej zmianie palety.
- Działania płatne i zatrzymanie jadącej hulajnogi wymagają świadomego potwierdzenia. Blokada w trakcie przejazdu jest regułą w core, a nie tylko w interfejsie.
- Wspólne mechanizmy (strażnik zmian, region komunikatów, `ErrorBox` z ponowieniem, strażnik sesji) zastępują rozwiązania z pojedynczych ekranów.

Negatywne i ryzyka:

- Dwa dodatkowe dotknięcia przy zakończeniu przejazdu i przy odblokowaniu bez suwaka. Arkusz ma domyślny fokus na działaniu, a suwak zostaje szybszą drogą.
- Zmiana kolorów dotyka wielu ekranów, więc odstępstwa od makiet z iteracji 1–8 wpisujemy do dziennika jako zmianę z tego ADR.
- Lista „W pobliżu” to nowy widok. Spis widoków (krok 7) go policzy.

## Powiązane

[ADR 0007](0007-kierunek-wizualny.md), [ADR 0032](0032-etykiety-w-plikach-tlumaczen.md), [ADR 0036](0036-proces-wypozyczenia-w-api.md), [ADR 0040](0040-mapa-lokalizacja-aparat-w-aplikacji.md), [ADR 0055](0055-zgloszenia-i-proces-serwisowy.md), [ADR 0072](0072-wykresy-w-panelu-i-w-pdf.md), [ADR 0080](0080-sesja-operatora-przy-kazdym-zadaniu.md); przegląd ICK U1–U18, U23, U25, U26; [plan iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md).

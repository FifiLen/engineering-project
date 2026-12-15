# Zestawienie interfejsu z zasadami ICK

Krok 4 [planu iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md), druga część (wymagania uczelni 15 i 16), zakres z pytania 1 i decyzji D7. Przegląd z 13 grudnia 2026 na commicie `a866799`. Spisujemy ustalenia bez poprawek; o poprawkach decyduje autor według D1 (krok 5), a makiety zmienionych ekranów trafią do `35-poprawki-jakosci`.

**Zasady.** Materiałów z wykładu Interakcja Człowiek–Komputer nie ma (pytanie 1), więc korzystamy z zestawu zastępczego:
- 10 heurystyk Nielsena;
- 8 złotych zasad Shneidermana;
- WCAG 2.2 na poziomie AA.

Gdy materiały się znajdą, tabele dostaną kolumnę z nazwami zasad z wykładu.

**Metoda: każda ocena ma dowód.**
- **Automatyczny przegląd wszystkich tras** poleceniem `pnpm a11y:scan` (pakiet [`tools/a11y`](../../tools/a11y)). Narzędzie:
  - uruchamia axe-core 4.14.1 w Chrome z systemu przez playwright-core 1.65.2;
  - przechodzi 77 tras panelu, 6 tras strony i 38 tras wersji web aplikacji w trybie jasnym i ciemnym;
  - w panelu i na stronie robi próbę klawiatury: do 80 przystanków klawiszem Tab, z oceną widoczności fokusu i nazwy elementu;
  - w aplikacji mierzy cele dotykowe.

  Trasy zbiera z plików tras Next.js i Expo Router, więc nowy ekran sam trafia do przeglądu. Wynik: [podsumowanie](ick/axe/podsumowanie.md) (ostatni pełny przegląd; ten z 13 grudnia w [`podsumowanie-2026-12-13.md`](ick/axe/podsumowanie-2026-12-13.md)) i JSON z przykładami elementów w `docs/obrona/ick/axe/`.
- **Kontrast par tokenów** z [`tokens.json`](../projekt/tokens.json), liczony wzorem WCAG ([tabela niżej](#kontrast-tokenów)).
- **Przegląd kodu** panelu (`apps/web`) i aplikacji (`apps/mobile`) pod kątem każdej heurystyki, z odwołaniem do pliku i wiersza. Najważniejsze ustalenia sprawdziliśmy drugi raz w kodzie.
- **Zrzuty ekranów** z przeglądu (`tools/a11y/.out/`, poza repozytorium). Wybrane leżą w [`ick/zrzuty/`](ick/zrzuty).

**Środowisko.**
- **Baza:** demonstracyjna `hulajnogi_history` z generatora (ADR 0075).
- **API:** z buildu na porcie 3005, bez MQTT (konfiguracja `api-history`).
- **Panel i strona:** `next start` na 3009.
- **Wersja web aplikacji:** Expo na 8082.
- **Sesje:** operatora z rolą Administrator i klienta z historią przejazdów, zakładane w bazie z prawdziwym tokenem odświeżającym i unieważniane po przeglądzie.

**Ograniczenia.**
- **Aplikacja natywna:** VoiceOver, Dynamic Type i `hitSlop` oceniamy z kodu, bo axe działa tylko w wersji web. Wersja web pomija `hitSlop`, więc zmierzone cele bywają mniejsze niż na telefonie.
- **Stany przejazdu i rezerwacji:** baza nie ma otwartego przejazdu, więc `/przejazd` w przeglądzie przekierowuje na mapę. Te ekrany oceniamy z kodu i z makiet `20-mobile-wypozyczenie` i `22-mobile-strefy`.
- **Treść map** (płótno MapLibre) jest poza zasięgiem axe.

**Wagi:**
- **wysoka:** uniemożliwia albo poważnie utrudnia główne zadanie części użytkowników, może narazić klienta lub operatora na skutki w świecie rzeczywistym, albo łamie WCAG AA na większości ekranów jednego klienta; według D1 poprawka w tej iteracji;
- **średnia:** utrudnia zadanie albo łamie kryterium WCAG w ograniczonym obszarze, a obejście istnieje; decyduje autor;
- **niska:** drobna niespójność albo dobra praktyka; opis w [arc42 §11](../arc42/11-ryzyka-i-dlug-techniczny.md).

## Wynik w skrócie

| Waga | Liczba | Ustalenia |
|---|---|---|
| Wysoka | 4 | U1–U4 |
| Średnia | 14 | U5–U18 |
| Niska | 10 | U19–U28 |

**Mocne strony:**
- **Spójność:** wspólny design system i komponenty. `ResourceList` i `ResourceForm` obsługują około 30 ekranów panelu, a `components/ui.tsx` i `sheet.tsx` aplikację.
- **Język i jednostki:** wszystkie teksty po polsku z plików tłumaczeń (ADR 0032), kwoty i daty w formacie polskim i strefie Europe/Warsaw.
- **Stan listy w adresie:** filtry jako pigułki z licznikami, sortowanie opisane słowami.
- **Przejazd i płatności:** bogata informacja o stanie (odliczanie rezerwacji, licznik i koszt na żywo, kroki odblokowania i zakończenia, karty awarii z ponowieniem) i ścieżki naprawy (zaległość, nieudana płatność, zakończenie bez łączności).
- **Fokus i dialogi:** widoczny fokus w próbie klawiatury na 79 z 83 tras (pozostałe 4 to pojedyncze pola, U11), natywne `<dialog>` z Escape i fokusem na „Anuluj”.
- **Komunikaty i ruch:** `role="status"` i `role="alert"` w panelu, ograniczenie ruchu w CSS panelu i strony.
- **Uwierzytelnianie:** logowanie bez blokady wklejania (`autocomplete="one-time-code"`, `current-password`).

**Słabe strony:**
- **Tryb ciemny:** kolor akcji `#2B3FF5` jako tekst na ciemnym tle we wszystkich trzech klientach;
- **Przejazd:** pomoc i zgłoszenie problemu niedostępne w trakcie przejazdu;
- **Odblokowanie:** tylko gestem przesunięcia;
- **Mapa floty:** komenda „Zablokuj” bez potwierdzenia, także w trakcie przejazdu klienta;
- **Tytuły stron:** brak tytułów (aplikacja web) albo jeden wspólny tytuł (panel);
- **Kody błędów:** brak tłumaczeń części kodów, więc użytkownik widzi surowy kod.

## Kontrast tokenów

Wzór WCAG 2.2 (luminancja względna), wartości z `docs/projekt/tokens.json`. Tekst wymaga 4,5:1 (duży tekst 3:1), a obramowania i ikony potrzebne do rozpoznania elementu wymagają 3:1 (1.4.11). Poniżej tylko pary, które występują w interfejsie i nie spełniają progu, oraz najbliższe progu.

| Tryb | Para | Kontrast | Próg | Gdzie |
|---|---|---|---|---|
| ciemny | `accent` #2B3FF5 na `bg` #16181D | 2,65 | 4,5 | odnośniki, „Zmień”, aktywna pozycja menu (U1) |
| ciemny | `accent` #2B3FF5 na `surface` #1F2229 | 2,37 | 4,5 | odnośniki w kartach, pigułki „Obowiązuje”, „Na żywo” (U1) |
| ciemny | `accent` #2B3FF5 na `accentTint` #252A4A | 2,07 | 4,5 | aktywna pozycja menu panelu (U1) |
| jasny | `danger` #C62F2F na `dangerTint` #FBE3E3 | 4,47 | 4,5 | pigułki „Pilne”, „Nieudana”, etykieta strefy zakazu (U9) |
| jasny | `muted` #6B6E75 na `#EDEDE9` (`--neutral-tint`, spoza tokenów) | 4,35 | 4,5 | pigułka „Offline” i inne szare pigułki, pola tylko do odczytu (U9) |
| jasny | `muted` #6B6E75 na `line` #E3E3DE | 3,97 | 4,5 | tekst na tle `line` (U9) |
| jasny | `heatmap[2]` #9A9CA1 na `surface` | 2,74 | 4,5 | „bez zmian” w nowej wersji cennika (U9) |
| jasny | `#B9B9B2` (`--checkbox`, spoza tokenów) na `surface` | 1,97 | 3 | obramowanie pola wyboru, wskaźnik widoczności FAQ (U9) |
| jasny | `line` #E3E3DE na `surface` / `bg` | 1,29 / 1,19 | 3 | obramowanie pól tekstowych i pigułek filtrów (U9) |
| ciemny | `line` #2E323B na `surface` / `bg` | 1,24 / 1,38 | 3 | j.w. (U9) |
| jasny | `chart.status` RESERVED, OFFLINE, RETIRED, UNTRACKED na `surface` | 1,17–1,97 | 3 | wykres stanów floty; łagodzi go legenda z liczbami i widok tabeli (U25) |
| ciemny | `accentOnDark` #7A88FF na `bg` / `surface` | 5,74 / 5,15 | 4,5 | spełnia: token istnieje, ale kod używa go tylko do linii na mapie |

Pozostałe pary tekstowe spełniają próg z zapasem. Przykłady: `ink` na `bg` 16,4; `muted` na `surface` 5,11; `warning` na `warningTint` 5,44; biały na `accent` 6,70. Według D7 sprawdzanie przejmie test w `packages/shared`, więc zmiana koloru poniżej progu zatrzyma CI (poprawka w kroku 6).

**Po poprawce (grupa 12, 14 grudnia 2026, [ADR 0087](../adr/0087-dostepnosc-i-uzytecznosc-interfejsu.md)):**
- **Źródło i test:** kolory są w `packages/shared/src/theme.ts` (kopia `tokens.json`). Test sprawdza 28 par z rolą (tekst 4,5:1, element interfejsu 3:1) w obu trybach oraz zgodność kopii w `globals.css`.
- **Tekst akcji:** w trybie ciemnym `accentText` #7A88FF ma 5,74 na `bg`, 5,15 na `surface` i 4,71 na nowym `accentTint` #21264A.
- **Obramowania pól:** `lineStrong` ma 3,36 i 3,10 w jasnym oraz 3,55 i 3,96 w ciemnym.
- **Jasne tła:** `muted` na `neutralTint` #F2F2EF ma 4,55, a `danger` na `dangerTint` #FDEFEF 4,88.
- **Wynik axe:** ponowny przegląd ([`2026-12-14.json`](ick/axe/2026-12-14.json)) nie zgłasza `color-contrast` na żadnej trasie (wcześniej 654 elementy).

## Automatyczny przegląd (axe-core)

Pełne liczby: [podsumowanie z 13 grudnia](ick/axe/podsumowanie-2026-12-13.md). Wynik po poprawkach: [niżej](#ponowny-przegląd-po-poprawkach-15-grudnia-2026). Najważniejsze wyniki z 13 grudnia:

| Reguła axe | Kryterium | Panel | Strona | Aplikacja (web) | Ustalenie |
|---|---|---|---|---|---|
| `color-contrast` | 1.4.3 | tryb ciemny: 74 z 77 tras, 481 elementów (aktywna pozycja menu na każdej); jasny: 23 trasy, 127 elementów | ciemny: 6 z 6 tras (odnośniki w treści) | ciemny: „Zmień”, „Dodaj metodę płatności”, wyniki wyszukiwania; jasny: podpis na karcie hulajnogi 3,4:1 | U1, U9 |
| `document-title` | 2.4.2 | jeden tytuł dla wszystkich tras (axe tego nie wykrywa) | | 38 z 38 tras bez `<title>` | U7 |
| `html-has-lang`, `lang="en"` | 3.1.1 | `lang="pl"` | `lang="pl"` | `lang="en"` | U7 |
| `aria-required-attr` | 4.1.2 | | | pola wyboru i przełączniki z `role="checkbox"`/`"radio"` bez `aria-checked` (7 tras, 31 elementów) | U12 |
| `aria-allowed-attr`, `aria-required-children`, `nested-interactive`, `empty-table-header` | 1.3.1, 4.1.2 | `role="radio"` z `aria-pressed`; stan pusty `<h2>` wewnątrz `role="table"`; przycisk w wierszu z `role="button"`; pusty nagłówek kolumny zaznaczania | | zgoda z odnośnikami wewnątrz pola wyboru | U12 |
| `target-size` | 2.5.8 | „Pobierz” w wersjach szablonu 16 px, etykiety stref na mapie 19 px | | wiersz zgody 23 px | U13 |
| `label-content-name-mismatch` | 2.5.3 | | przyciski sklepów | „Strefy” z nazwą „Pokaż legendę stref” | U26 |
| `region`, `landmark-one-main` | dobra praktyka | `/admin/mapa` i `/admin/strefy` bez `<main>` | | ekrany Expo bez punktów orientacyjnych | U22 |

Na dwóch trasach aplikacji axe zgłosił też elementy nakładki deweloperskiej Expo (`expo-log`: `html-has-lang`, `svg-img-alt`, `scrollable-region-focusable`, kontrast 2,88:1). Nie należą do aplikacji, więc je pomijamy.

**Klawiatura (panel i strona, 83 trasy).**
- **Pierwszy przystanek:** w panelu „Pulpit” w menu na 74 trasach, na stronie logo. Odnośnika „przejdź do treści” nie ma (U22).
- **Widoczny fokus:** na wszystkich przystankach 79 tras. Na 4 trasach próba zgłosiła jedno pole:
  - dwa edytory Markdown (`tresci/bloki/[key]`, `tresci/wersje/[id]`): ramka `.md-box` zmienia kolor na przodku dalszym niż sprawdzany, więc to fałszywy alarm;
  - pole daty w nowej wersji cennika: klasa `.changed` daje stałe obramowanie kobaltu, a fokus niczego nie zmienia (U11);
  - jedno pole w formularzu aktualności: do sprawdzenia ręcznie przy poprawkach.
- **Nazwy:** każdy przystanek ma nazwę.
- **Pułapki fokusu:** nie wykryto. Szuflady filtrów i uprawnień nie przenoszą jednak fokusu (U11).

**Cele dotykowe (aplikacja web, 390 × 844).**
- Na 38 trasach jest 279 elementów interaktywnych. 52 mają mniej niż 44 px w jednym wymiarze, z czego 26 mniej niż 24 px.
- Mniej niż 24 px w wersji web to głównie:
  - podpisy atrybucji mapy (14 px);
  - pola tekstowe mierzone bez ramki pola (20 px), bo w React Native cel to samo pole, a nie cała ramka;
  - wiersze zgód (23 px);
  - odnośnik „Zmień” (18 px).
- Szczegóły w U13.

## Ponowny przegląd po poprawkach (15 grudnia 2026)

Koniec kroku 6 planu iteracji 9, po grupach 12–16 i po poprawkach z tego przeglądu. To samo środowisko i to samo polecenie (`pnpm db:with hulajnogi_history pnpm a11y:scan`), 242 przebiegi bez błędów i pominięć. Wynik: [`2026-12-15.json`](ick/axe/2026-12-15.json) i [podsumowanie](ick/axe/podsumowanie.md).

**Trasy bez żadnego naruszenia**

| Klient | Tryb jasny | Tryb ciemny |
|---|---|---|
| panel (77 tras) | 35 → 74 | 3 → 74 |
| strona (6 tras) | 4 → 6 | 0 → 6 |
| aplikacja web (38 tras) | 0 → 0 | 0 → 0 |

W aplikacji 37 z 38 tras w każdym trybie ma już tylko `region` (dobra praktyka, nie kryterium WCAG): react-native-web nie tworzy punktów orientacyjnych (U22).

**Naruszenia według reguły (elementy, 13 → 15 grudnia)**

| Reguła axe | Wpływ | Elementy | Co zmieniło wynik |
|---|---|---|---|
| `color-contrast` | serious | 654 → 0 | jedno źródło kolorów i test kontrastu (grupa 12, U1, U9) |
| `document-title`, `html-has-lang` | serious | 76 → 0, 4 → 0 | tytuły tras i `lang="pl"` (grupa 14, U7) |
| `aria-required-attr`, `aria-allowed-attr` | critical | 62 → 0, 22 → 0 | `aria-checked` w aplikacji, `radiogroup` w panelu (grupa 15, U12) |
| `aria-required-children` | critical | 66 → 0 | stan pusty poza tabelą (grupa 15); komórki w tabeli FAQ i wiersze grup w wydrukach (ten przegląd) |
| `nested-interactive` | serious | 16 → 0 | wiersz wersji szablonu (grupa 15); lista wyboru hulajnogi bez przycisków w opcjach i mapa przejazdu jako `region` (ten przegląd) |
| `empty-table-header` | minor | 22 → 0 | ukryty tekst w kolumnach zaznaczania i działań (ten przegląd) |
| `autocomplete-valid` | serious | 2 → 0 | `one-time-code` w polu kodu SMS w wersji web (ten przegląd) |
| `heading-order` | moderate | 2 → 0 | sekcje strony płatności jako `<h2>` (ten przegląd) |
| `scrollable-region-focusable`, `svg-img-alt` | serious | 8 → 0, 4 → 0 | nakładka deweloperska Expo nie pojawiła się w przeglądzie |
| `target-size` | serious | 8 → 4 | „Pobierz” w wersjach szablonu i wiersze zgód (grupa 15); zostały etykiety stref, niżej |
| `label-content-name-mismatch` | serious | 18 → 2 | przyciski sklepów i „Strefy” (grupa 14); zostaje wiersz „Moich zgłoszeń”, niżej |
| `landmark-one-main`, `page-has-heading-one` | moderate | 8 → 4, 6 → 2 | w aplikacji (`/mapa`, `/zablokowane`, te same trasy co nakładka Expo) już nie występują; zostają `/admin/mapa` i `/admin/strefy` (U22) |
| `region` | moderate | 350 → 322 | U22, dług świadomy |
| `aria-allowed-role` | minor | 2 → 2 | wiersz-odnośnik `<a role="row">` w Treściach, dług świadomy |

**Co zostało i dlaczego**
- **`/admin/strefy`, `target-size`:** etykiety obszaru działania i strefy S-01 mają ten sam punkt kotwicy, więc nachodzą na siebie (19 px wysokości, 1 px wolnego miejsca). Tę samą strefę wybiera lista stref obok mapy, co WCAG 2.5.8 przyjmuje jako równoważny element. Rozsuwanie etykiet jest długiem w [arc42 §11](../arc42/11-ryzyka-i-dlug-techniczny.md).
- **`/zgloszenia`, `label-content-name-mismatch`:** nazwa wiersza to teraz widoczny tekst w tej samej kolejności („Inne, Rozwiązane, Z-1232 · #0028 · 1 paź”, nowa odpowiedź na końcu). Funkcje tekstowe axe dają dla tego wiersza identyczny tekst widoczny i nazwę po normalizacji. Mimo to reguła zgłasza błąd nawet przy nazwie skopiowanej z tekstu widocznego, a ten sam fragment odtworzony poza aplikacją przechodzi. Uznajemy to za fałszywy alarm axe na drzewie react-native-web. Kryterium 2.5.3 (nazwa zawiera widoczny tekst i od niego się zaczyna) jest spełnione.
- **`/admin/mapa`, `/admin/strefy`:** bez `<main>` i `<h1>` (U22, niski).
- **Wskaźnik „Bundling…”:** w przebiegu z przebudową pakietów Metro axe zgłaszał `aria-progressbar-name` na trasach aplikacji w trybie jasnym. To dymek serwera deweloperskiego Expo Router (`SuspenseFallback`), którego nie ma w buildzie, tak jak nakładka `expo-log` 13 grudnia. Każdy `ActivityIndicator` aplikacji ma nazwę. Wynik zapisany wyżej pochodzi z przebiegu z rozgrzanym Metro.

**Klawiatura (panel i strona, 83 trasy):** pola bez widocznego fokusu 4 → 0.
- **Edytor treści dokumentu prawnego** (`/admin/tresci/wersje/[id]`) to była prawdziwa usterka. Pole bez ramki miało `outline: none`, a 13 grudnia omyłkowo zaliczyliśmy je do fałszywych alarmów edytora Markdown. Ma teraz obwódkę `:focus-visible`.
- **Pola daty** w nowej wersji cennika i w formularzu aktualności były fałszywym alarmem próby. Ostatni przystanek pola `datetime-local` w Chrome to przycisk kalendarza w cieniu pola: `:focus` nie pasuje wtedy do pola, a przycisk ma własną obwódkę przeglądarki (sprawdzone ręcznie). Próba uznaje ten przystanek za widoczny.
- **Edytory Markdown:** próba porównuje teraz styl czterech przodków zamiast dwóch, więc widzi ramkę `.md-box:focus-within`.
- **Pole `.changed`** w cenniku ma obwódkę fokusu od grupy 15.
- **Bez zmian:** odnośnika „przejdź do treści” nadal nie ma (U22).

**Cele dotykowe (aplikacja web, 38 tras):** elementów 279 → 292, poniżej 44 px 52 → 30, poniżej 24 px 26 → 24. Pozostałe poniżej 24 px to:
- pola tekstowe mierzone bez ramki pola (20 px), bo cel to cała ramka 60 pt;
- atrybucja mapy MapLibre (14 px);
- odnośniki „Regulamin” i „Politykę prywatności” w zdaniu zgody (wyjątek dla celów w tekście).

Przełączniki ustawień (51 × 31) mają `hitSlop` 8, czyli 47 pt w aplikacji natywnej. W wersji web, gdzie `hitSlop` nie działa, też przekraczają 24 px z WCAG 2.5.8.

### Duży tekst i ograniczenie ruchu w symulatorze iOS (15 grudnia 2026)

Development build na symulatorze iPhone 16 Pro (iOS 18.6), konto klienta z danymi startowymi, przejazd na hulajnodze #0021 od odblokowania do paragonu. Rozmiary tekstu ustawione przez `xcrun simctl ui … content_size`: 200% (`accessibility-large`) i największy AX5 (`accessibility-extra-extra-extra-large`, `fontScale` ≈ 3,1). Decyzje w [ADR 0088](../adr/0088-duzy-tekst-i-liczba-mnoga-w-aplikacji-natywnej.md).

**Duży tekst (U13, WCAG 1.4.4).** Przed poprawkami:
- karta hulajnogi nad mapą zamieniała się w kolumnę po jednej literze i zasłaniała górne przyciski;
- ekran szczegółów hulajnogi się nie przewijał, więc suwak odblokowania był poza ekranem;
- na ekranach skanu i zdjęcia parkowania tytuł wchodził na ramkę;
- teksty jednowierszowe kończyły się wielokropkiem, a kwoty w wierszach płatności łamały się w środku.

Po poprawkach przy AX5 całą treść i wszystkie przyciski widać albo da się do nich przewinąć. Sprawdzone ekrany:
- mapa: karta hulajnogi, rezerwacja, legenda stref, „W pobliżu”;
- skan i numer hulajnogi;
- szczegóły z suwakiem;
- przejazd z pomocą i prowadzeniem do strefy;
- „Tu nie zakończysz jazdy” i potwierdzenie zakończenia;
- zdjęcie parkowania i podsumowanie z paragonem;
- profil, historia, portfel i doładowanie;
- zgłoś problem, moje zgłoszenia i pomoc.

Tekst rośnie najwyżej do 200%, duże liczby (licznik, saldo, bateria) nie rosną. Przy domyślnym rozmiarze układ jest jak w makietach.

**Liczba mnoga.** W tym samym sprawdzeniu lista „W pobliżu” kończyła się błędem renderu. Hermes na iOS nie ma `Intl.PluralRules`, więc każdy tekst `{…, plural, …}` (sześć w aplikacji, np. liczba prób kodu SMS) przerywał ekran. Przegląd axe działa na wersji web, która ma `Intl.PluralRules`, więc tego nie wykrył. Poprawka: polyfill formatjs z danymi `pl` przed tłumaczem i test kolejności importów.

**Ograniczenie ruchu (U18).** Przełącznik „Redukuj ruch” w Ustawieniach symulatora (sam zapis `defaults` nie wysyła zdarzenia do aplikacji). Aplikacja dostaje `true` z `AccessibilityInfo`, co sprawdzono tymczasowym logiem, usuniętym po sprawdzeniu. Wyniki:
- gałka suwaka puszczona w połowie wraca bez sprężyny: ekran stoi po 0,6 s, ze sprężyną po 1,5 s;
- „moje położenie” po przesunięciu mapy przenosi kamerę skokiem: ekran stoi po 0,7 s, krócej niż sama animacja 600 ms i 0,3 s spokoju;
- arkusze dolne mają `animationType="none"`.

**Zostaje:**
- przy dużym tekście przycisk atrybucji MapLibre nachodzi na prawy górny róg karty nad mapą ([arc42 §11](../arc42/11-ryzyka-i-dlug-techniczny.md));
- Android i prawdziwy telefon niesprawdzone.

## Heurystyki Nielsena

| Heurystyka | Panel | Aplikacja | Ocena | Ustalenia |
|---|---|---|---|---|
| 1. Widoczność stanu systemu | szkielety wierszy z `aria-busy` (`resource-list.tsx:416,468-477`), odświeżanie list z Socket.IO (`:193-210`), postęp eksportu i wydruku z czasem (`export-dialog.tsx:381-405`, `print-dialog.tsx:420-440`); brak informacji o zakończeniu zadania po zamknięciu okna; „Na żywo” tylko kolorem | odliczanie rezerwacji (`mapa.tsx:1011-1026`), licznik i koszt (`przejazd.tsx:600-634`), kroki odblokowania i zakończenia (`przejazd.tsx:119-161`), stan płatności (`platnosc/[id].tsx:47-56`); utrata łączności po pierwszym wczytaniu niewidoczna | częściowo | U14, U15, U17 |
| 2. Zgodność ze światem rzeczywistym | słownictwo domeny, kwoty `pl-PL` (`packages/shared/src/money.ts:4-7`), daty w Europe/Warsaw (`lib/i18n.ts:8-10`); surowy stan (`IN_USE`) w osi czasu przejazdu (`rental-parts.tsx:311`) | teksty z `pl.json`, przyczyny niedostępności hulajnogi przetłumaczone (`hulajnoga/[number].tsx:92`), legenda stref | dobrze | U6, U23 |
| 3. Kontrola i swoboda | potwierdzenia: blokada klienta, zwrot, zdalne zakończenie, unieważnienie sesji, usuwanie (`confirm-dialog.tsx:20-41`); cofanie tylko w edytorze stref (Ctrl+Z, `zones-page.tsx:331-342`); brak ostrzeżenia o niezapisanych zmianach; „Zablokuj” i „Dzwonek” na mapie floty bez potwierdzenia | anulowanie rezerwacji z potwierdzeniem (`mapa.tsx:1079-1129`), usunięcie karty w dwóch krokach, skan ↔ numer; przejazd zabiera wszystkie ekrany poza trzema (`_layout.tsx:17-30`); „Wstecz” na `/dane` wylogowuje | częściowo | U2, U4, U5, U8, U10, U16 |
| 4. Spójność i standardy | wspólne `ResourceList`/`ResourceForm`, główna akcja zawsze w prawym górnym rogu; własne wyszukiwanie w strefach, raportach, szablonach i FAQ | wspólne `Button`, `TopBar`, `Field`, `ErrorBox`; trzy style przycisku „Wstecz” i trzy sposoby budowy odnośników | dobrze | U1 (niezgodność z zasadą 5 design systemu), U24 |
| 5. Zapobieganie błędom | walidacja tym samym schematem Zod co API (`resource-form.tsx:145-150`), blokada przycisku w trakcie zapisu; brak sprawdzenia „od ≤ do” w filtrach zakresu | numer telefonu, kod 6 cyfr, limity doładowania, przesunięcie do odblokowania, bramka salda i zaległości, zakończenie tylko w strefie parkowania (`przejazd.tsx:371-379`); nieaktywne przyciski bez wyjaśnienia | częściowo | U4, U19 |
| 6. Rozpoznawanie zamiast przypominania | filtry jako pigułki, stan listy w adresie (`resource-list.tsx:136-142`), okruszki, `aria-current` w menu; wszystkie karty przeglądarki z tym samym tytułem | ostatnie miejsca (`map-intent.tsx:50-96`), domyślna karta zaznaczona, podgląd hulajnogi przy wpisywaniu numeru (`numer.tsx:34-50`) | dobrze | U7 |
| 7. Elastyczność i efektywność | zaznaczanie i usuwanie wielu wierszy, rozmiar strony, eksport bieżącego widoku, adresy do udostępnienia; brak skrótów klawiszowych i zapisanych filtrów | skan albo numer, link `hulajnogi://hulajnoga/{n}`, zapamiętany motyw i warstwa stref, szybkie kwoty doładowania | dobrze | U27 |
| 8. Estetyka i minimalizm | styl produktowy z design systemu; gęste ekrany: szczegóły przejazdu, okno zwrotu, strefy | jeden arkusz naraz na mapie (`mapa.tsx:285-411`); gęsty ekran przejazdu (licznik, 3 statystyki, baner, karta awarii, 2 przyciski) | dobrze | (bez ustaleń) |
| 9. Rozpoznawanie i naprawa błędów | tłumaczenie `error.<kod>` ze szczegółami (`lib/api.ts:189-198`), błędy przy polach z `aria-invalid` i `aria-describedby` (`resource-form.tsx:298-301,398-407`), konflikt wersji z różnicą i „Wczytaj aktualną” (`:249-278`), „Spróbuj ponownie” na listach; kody bez tłumaczenia jako „Operacja się nie powiodła (KOD)”; fokus nie przechodzi do pierwszego błędnego pola | ten sam mechanizm (`lib/api.ts:103-111`), `OfflineState` z ponowieniem, płatność z ponowieniem albo zmianą metody; `ErrorBox` bez ponowienia | częściowo | U6, U17 |
| 10. Pomoc i dokumentacja | podpowiedzi pod polami, puste stany z wezwaniem do działania (44 z 48 zasobów), przewodnik po szablonach; brak strony pomocy | Pomoc i FAQ z treści z pamięcią offline (`pomoc.tsx`), legenda stref, „Zgłoś problem”; zasady jazdy tylko raz po rejestracji, w trakcie przejazdu pomoc niedostępna | częściowo | U2, U28 |

## Złote zasady Shneidermana

| Zasada | Dowód | Ocena | Ustalenia |
|---|---|---|---|
| 1. Dąż do spójności | design system z tokenami i komponentami ([design-system.md](../projekt/design-system.md)), te same wzorce list i formularzy w panelu, wspólne komponenty aplikacji, reguła lintera na teksty (ADR 0032) | dobrze | U1, U24 |
| 2. Projektuj dla różnych użytkowników | tryb jasny i ciemny we wszystkich klientach; panel na klawiaturze z widocznym fokusem; wykresy z widokiem tabeli i nawigacją klawiaturą (`charts/chart.tsx:170-176,402`); w aplikacji brak ograniczenia ruchu i ryzyko obcięcia przy dużym tekście; brak skrótów dla doświadczonych operatorów | częściowo | U1, U3, U13, U18, U27 |
| 3. Dawaj informacyjną odpowiedź | stany przejazdu, płatności i komend; postęp eksportu; brak komunikatu o zakończeniu zadania w tle; VoiceOver nie słyszy zmian stanu | częściowo | U14, U15 |
| 4. Projektuj dialogi z domknięciem | przejazd kończy podsumowanie z paragonem (`podsumowanie/[id]`), zgłoszenie ekran „wysłane”, płatność ekran wyniku, wydruk i eksport stan „gotowe” z pobraniem | dobrze | U14 |
| 5. Zapobiegaj błędom | walidacja Zod po obu stronach, przesunięcie do odblokowania, bramki salda, zakończenie tylko w strefie, `429` przy limitach; „Zablokuj” jednym kliknięciem także w trakcie przejazdu | częściowo | U4, U19 |
| 6. Pozwalaj łatwo cofać | anulowanie rezerwacji, wersje treści, szablonów i cennika z przywróceniem, korekta paragonu, cofanie w edytorze stref; brak ostrzeżenia o niezapisanych zmianach; zakończenie przejazdu bez potwierdzenia | częściowo | U5, U8 |
| 7. Daj poczucie kontroli | żadnych zmian bez działania użytkownika w panelu; w aplikacji przejazd przejmuje nawigację, „Wstecz” na `/dane` wylogowuje, panel kończy sesję po 12 h bez ostrzeżenia | częściowo | U2, U5, U16 |
| 8. Odciążaj pamięć krótkotrwałą | filtry i sortowanie widoczne i w adresie, okruszki, ostatnie miejsca, podgląd hulajnogi przy numerze, kod SMS z autouzupełniania | dobrze | U7 |

## WCAG 2.2 AA (wybrane kryteria)

| Kryterium | Panel i strona | Aplikacja | Ocena | Ustalenia |
|---|---|---|---|---|
| 1.1.1 Treść nietekstowa | ikony z nazwami (`sidebar.tsx:261-266`), render hulajnogi z opisem, mapa trasy jako `role="img"` z etykietą | wszystkie przyciski z samą ikoną mają `accessibilityLabel`; hulajnogi na mapie niewidoczne dla czytnika (warstwa GeoJSON) | częściowo | U18 |
| 1.3.1 Informacje i relacje | tabele jako siatki ARIA z `aria-sort` i `aria-rowcount`; stan pusty w `role="table"` | role pól wyboru bez stanu | częściowo | U12 |
| 1.4.1 Użycie koloru | „Na żywo” i jego brak tylko kolorem | strefa zakazu odróżniona od parkowania tylko kolorem na mapie (legenda z tekstem jest) | częściowo | U15, U25 |
| 1.4.3 Kontrast (minimum) | tryb jasny prawie spełnia (pigułki 4,35–4,47); tryb ciemny nie | j.w. | nie | U1, U9 |
| 1.4.4 i 1.4.10 Zmiana rozmiaru i przepływ | układ panelu od 1280 px (narzędzie operatora); strona responsywna | stałe wysokości przycisków, pól i arkuszy, arkusze bez przewijania | częściowo | U13 |
| 1.4.11 Kontrast elementów | obramowania pól i pól wyboru 1,2–2:1; fokus z obwódką kobaltu | j.w. | nie | U9 |
| 2.1.1 Klawiatura | wszystkie akcje z klawiatury poza rysowaniem stref | wersja web: odblokowanie tylko przeciągnięciem | częściowo | U3, U22 |
| 2.2.1 Regulowany czas | sesja panelu 12 h bez ostrzeżenia i przedłużenia | rezerwacja bez przedłużenia, ostrzeżenie tylko powiadomieniem; ważność kodu SMS nie jest podana | częściowo | U16, U20 |
| 2.4.1 Pomijanie bloków | punkty orientacyjne `nav` i `main` (poza mapą i strefami), bez odnośnika do treści | nie dotyczy | częściowo | U22 |
| 2.4.2 Tytuł strony | jeden tytuł dla wszystkich tras panelu | brak tytułu | nie | U7 |
| 2.4.3 i 2.4.11 Kolejność i zasłanianie fokusu | logiczna kolejność; szuflady `aria-modal` bez przeniesienia fokusu; pasek akcji zbiorczych może zasłonić wiersze | | częściowo | U11 |
| 2.4.7 Widoczny fokus | 79 z 83 tras bez uwag, pole `.changed` bez zmiany przy fokusie (próba klawiatury) | nie dotyczy | dobrze | U11 |
| 2.5.3 Etykieta w nazwie | przyciski sklepów | „Strefy” | częściowo | U26 |
| 2.5.7 Przeciąganie | edytor stref bez alternatywy (narzędzie operatora) | odblokowanie tylko przesunięciem | nie | U3, U22 |
| 2.5.8 Rozmiar celu | „Pobierz” 16 px, etykiety stref 19 px | odnośniki w tekście 18–23 px; design system wymaga 44 px | częściowo | U13 |
| 3.1.1 Język strony | `lang="pl"` | `lang="en"` | częściowo | U7 |
| 3.3.1 i 3.3.3 Identyfikacja błędów i podpowiedzi | błędy przy polach z opisem | błędy przy polach i `ErrorBox` | dobrze | U6 |
| 3.3.8 Uwierzytelnianie dostępne | hasło i TOTP z autouzupełnianiem, wklejanie dozwolone | kod SMS z autouzupełnianiem z wiadomości | dobrze | |
| 4.1.2 Nazwa, rola, wartość | role i nazwy poprawne poza `role="radio"` z `aria-pressed` | `role="checkbox"`/`"radio"` bez `aria-checked` | częściowo | U12 |
| 4.1.3 Komunikaty o stanie | 24 pliki z `role="status"`, 33 z `role="alert"`; część regionów pojawia się warunkowo | w wersji natywnej brak `accessibilityLiveRegion` i ogłoszeń | częściowo | U14 |

## Ustalenia

### Wysokie

**U1. Tryb ciemny: kolor akcji jako tekst ma kontrast 2,1–2,6:1**
- **Zasady:** WCAG 1.4.3; Nielsen 4; Shneiderman 1 i 2; zasada 5 [design systemu](../projekt/design-system.md) („linie, trasy i tekst w kolorze akcji używają `#7A88FF`”).
- **Dowód:**
  - **Panel:** axe zgłasza 481 elementów na 74 z 77 tras, m.in.:
    - aktywną pozycję menu (2,07:1 na `#252A4A`);
    - odnośniki w tabelach i okruszkach;
    - pigułki „Obowiązuje”, „Potwierdzona” i „Na żywo”.

    Przyczyna: blok `@media (prefers-color-scheme: dark)` w `apps/web/app/globals.css:22-40` nie nadpisuje `--accent`, a `admin.css` ma 53 użycia `color: var(--accent)`.
  - **Aplikacja:** `theme/tokens.ts:37` ma w trybie ciemnym `accent: '#2B3FF5'`, a `#7A88FF` jest tylko jako `accentMap`. Tekst w kolorze akcji (42 miejsca `color: theme.accent`) ma więc 2,37–2,64:1, np. „Zmień” na `/kod`, „Dodaj metodę płatności” w portfelu i wyniki wyszukiwania.
  - **Strona:** odnośniki w treści 2,64:1.

  Zrzut: [`panel-komendy-ciemny.png`](ick/zrzuty/panel-komendy-ciemny.png).
- **Rekomendacja:**
  - token tekstu akcji (`accentText`: `#2B3FF5` w jasnym, `#7A88FF` w ciemnym) w `tokens.json`, jako `--accent-text` w CSS i `theme.accentText` w aplikacji;
  - `color: var(--accent)` i `color: theme.accent` zamienić na nowy token, tła przycisków zostają kobaltowe;
  - aktywną pozycję menu sprawdzić na `accentTint` w trybie ciemnym;
  - test kontrastu par tokenów w `packages/shared` (D7).

**U2. W trakcie przejazdu nie ma pomocy ani zgłoszenia problemu**
- **Zasady:** Nielsen 3 i 10; Shneiderman 7.
- **Dowód:**
  - `RideTakeover` w `apps/mobile/src/app/_layout.tsx:17-30` przenosi z każdego ekranu poza `/przejazd`, `/dokument` i `/zdjecie` z powrotem na przejazd, więc `/pomoc`, `/zglos` i `/zasady` są nieosiągalne.
  - Numer telefonu pomocy pojawia się tylko na kartach awarii (`przejazd.tsx:523,670`).
  - Klient z usterką hamulców w trakcie jazdy nie może zgłosić problemu ani przeczytać, co robić. To najważniejsza chwila potrzeby pomocy.
- **Rekomendacja:**
  - `/pomoc` i `/zglos` w `RIDE_PATHS`;
  - na ekranie przejazdu wejście „Pomoc i zgłoszenie” z numerem telefonu;
  - zgłoszenie w trakcie przejazdu wybiera bieżącą hulajnogę (ADR 0055 przewiduje zgłoszenie do przejazdu);
  - makieta w `35-poprawki-jakosci`.

**U3. Odblokowanie tylko gestem przesunięcia**
- **Zasady:** WCAG 2.5.7 (AA, nowe w 2.2) i 2.1.1; Shneiderman 2.
- **Dowód:**
  - Suwak w `apps/mobile/src/components/scooter.tsx:76-100` reaguje na `PanResponder`.
  - Dla czytnika ekranu jest akcja `activate` (`:99`), ale bez czytnika osoba, która nie przeciągnie palcem (drżenie rąk, rysik, sterowanie przełącznikami), nie rozpocznie przejazdu.
  - W wersji web klawiatura i mysz bez przeciągania też nie mają alternatywy.
  - Suwak chroni przed przypadkowym startem płatnego przejazdu (makieta `produkt-hulajnoga`). Ten cel spełni też alternatywa jednym dotknięciem z potwierdzeniem.
- **Rekomendacja:**
  - pod suwakiem przycisk tekstowy „Odblokuj bez przesuwania”, który otwiera potwierdzenie z ceną;
  - na webie obsługa klawiszy strzałek i Enter na suwaku;
  - makieta w `35-poprawki-jakosci`.

**U4. „Zablokuj” na mapie floty: jedno kliknięcie, bez potwierdzenia, także w trakcie przejazdu klienta**
- **Zasady:** Nielsen 3 i 5; Shneiderman 5 i 6.
- **Dowód:**
  - Przyciski „Zablokuj” i „Dzwonek” w panelu hulajnogi na mapie (`apps/web/components/admin/fleet/fleet-map.tsx:420-429`) wysyłają komendę od razu (`:335-340`), bez stanu oczekiwania, więc podwójne kliknięcie to dwie komendy.
  - Reguła `ensurePanelCommandAllowed` w `packages/core/src/fleet/commands.ts:50-63` ogranicza tylko `UNLOCK`, więc `LOCK` przechodzi także przy otwartym przejeździe.
  - Pomyłka operatora zatrzymuje hulajnogę jadącego klienta, a przejazd dalej nalicza opłatę. Do kończenia przejazdu służy „Zakończ zdalnie” z oknem potwierdzenia (`remote-end-dialog.tsx`).
- **Rekomendacja:**
  - reguła w core: `LOCK` z panelu przy otwartym przejeździe odrzucony (`SCOOTER_HAS_OPEN_RENTAL`) z odesłaniem do zdalnego zakończenia;
  - potwierdzenie przed `LOCK`;
  - przycisk zajęty do potwierdzenia komendy;
  - test reguły.

  Ustalenie dotyka też przeglądu bezpieczeństwa (A06, niezamierzony skutek uprawnienia `scooters.command`).

**Po poprawce (grupa 13, 14 grudnia 2026, [ADR 0087](../adr/0087-dostepnosc-i-uzytecznosc-interfejsu.md)):**
- **U2:**
  - `RideTakeover` przepuszcza `/pomoc`, `/zglos` i `/zasady`.
  - Arkusz jazdy i pauzy ma wiersz „Pomoc i zgłoszenie” z numerem pomocy.
  - Zgłoszenie z przejazdu ma podstawioną hulajnogę i przejazd oraz ostrzeżenie, że nie kończy przejazdu.
- **U3:**
  - Pod suwakiem jest „Odblokuj bez przesuwania” z arkuszem potwierdzenia i stawkami.
  - W wersji web suwak ma fokus oraz obsługę strzałek, Enter i spacji.
- **U4:**
  - `LOCK` z panelu przy otwartym przejeździe kończy się `409 SCOOTER_HAS_OPEN_RENTAL` (test core i API).
  - „Zablokuj” ma okno potwierdzenia, a przyciski komend są zajęte do odpowiedzi.
  - W przejeździe przycisk ma `aria-disabled` z powodem i „Zakończ zdalnie”.
  - Przy teście wyszedł stary błąd: `hasOpenRental` był zawsze fałszywy (podzapytanie Drizzle bez nazwy tabeli), poprawiony.
- **U8:**
  - „Zakończ” w strefie parkowania otwiera arkusz z czasem, dystansem, kosztem i strefą („Zakończ przejazd” / „Jedź dalej”).
  - Poza strefą od razu pojawia się panel „Tu nie zakończysz jazdy”.

**Po poprawce (grupa 14, 14 grudnia 2026, [ADR 0087](../adr/0087-dostepnosc-i-uzytecznosc-interfejsu.md); obejmuje też U16, U17, U23 i U26 z dalszych tabel):**
- **U5:**
  - Hak `useUnsavedChanges` z oknem „Niezapisane zmiany” (lista pól „przed → po”, „Zapisz i przejdź”) w `ResourceForm`, strefach, sekcjach treści i szablonach powiadomień, także przy zamknięciu karty.
  - Na `/dane` arkusz „Przerwać rejestrację?” przy każdym cofnięciu.
- **U6:** 44 brakujące tłumaczenia. Test `apps/web/test/quality.test.ts` zbiera kody `DomainError`, błędów repozytoriów i HTTP i sprawdza klucze `error.*` w obu klientach.
- **U7:**
  - Własny tytuł każdej z 77 tras panelu („Flota · panel [nazwa]”).
  - W wersji web aplikacji `lang="pl"` i tytuł z nazwy ekranu (38 ekranów). Oba pilnuje test.
- **U16:**
  - Pasek 5 min przed końcem sesji z odliczaniem i komunikatami dla czytnika przy 5:00, 1:00 i po wygaśnięciu.
  - Okno przedłużenia hasłem i kodem TOTP (`POST /admin/auth/reauth`).
  - Po wygaśnięciu żądania czekają na ponowne zalogowanie, więc niezapisana praca zostaje.
- **U17:**
  - Podsumowanie błędów nad formularzem z odnośnikami i fokus na pierwszym błędnym polu.
  - `aria-describedby` w oknach portfela i zwrotu.
  - `ErrorBox` z „Spróbuj ponownie” na ekranach hulajnogi, podsumowania, paragonu, historii i zgłoszeń.
- **U23:** etykiety stanów na osi czasu przejazdu. Test sprawdza etykietę każdej wartości pól wyboru zasobów.
- **U26:**
  - Przyciski sklepów mają nazwę równą tekstowi („Pobierz z App Store”), sprawdzone w przeglądarce.
  - „Strefy” ma nazwę „Strefy, pokaż legendę”.

**Po poprawce (grupa 15, 14 grudnia 2026, [ADR 0087](../adr/0087-dostepnosc-i-uzytecznosc-interfejsu.md)):**
- **U10:**
  - Strażnik `useSessionGate` czeka na odtworzenie sesji (wskaźnik „Wczytywanie”) na mapie, w profilu, na `/dane`, `/zgody` i `/zablokowane`.
  - `/witaj` przekierowuje zalogowanego klienta na `homeFor(me)`.
  - Sprawdzone w przeglądarce: `/profil` otwarty wprost z adresu przy zapisanej sesji, `/mapa` bez sesji kończy się na `/witaj`.
- **U11 (panel):**
  - Szuflada filtrów, panel uprawnienia i wycofanie zgody to natywny `<dialog>` (wspólny `Drawer`): fokus wchodzi do środka, Escape i zasłona zamykają, fokus wraca do przycisku.
  - Obwódka fokusu na polu `.changed`.
  - Odstęp pod listą przy pasku akcji zbiorczych.
- **U12:**
  - Aplikacja: stany ról przez atrybuty `aria-*` (`aria-checked`, `aria-disabled`, `aria-expanded`, `aria-busy`), bo react-native-web 0.21 pomija `accessibilityState`. Odnośniki regulaminu leżą obok pola wyboru zgody (`Checkbox textOutside`). Każdy wskaźnik ładowania ma nazwę („Wczytywanie”, `aria-progressbar-name` z przeglądu 13 grudnia).
  - Panel: pigułki formularza jako `radiogroup` z `aria-checked` i strzałkami; stany puste i błędy poza `role="table"`; wybór wersji szablonu jako osobny przycisk.
- **U13:**
  - Cele dotykowe 44 pt: awatar, przycisk mapy, pigułki kategorii, segmenty, zamykanie komunikatów, czyszczenie wyszukiwania, „Zmień numer” i „Wyślij ponownie”. Pole wyboru zgody ma 44 × 44 także w wersji web.
  - `minHeight` zamiast stałych wysokości przycisków, pól i wierszy.
  - Przy tekście od 135% (`useLargeText`) przyciski i statystyki układają się w kolumnie, a arkusz przejazdu się przewija.
- **U14:**
  - Panel: komunikaty `report.ready` i `document.ready` w rogu z „Pobierz” i ogłoszeniem w regionie `role="status"`, bez dublowania z otwartym oknem.
  - Aplikacja: `announce` ogłasza zmianę stanu rezerwacji i przejazdu, wynik odblokowania i komunikaty stref (VoiceOver i TalkBack przez `announceForAccessibility`, wersja web przez region `aria-live`).
- **U15:**
  - Panel: pigułka „Na żywo” / „Rozłączono, ponawiam…” na pulpicie, w przejeździe i na mapie floty.
  - Aplikacja: pasek „Brak połączenia · Dane z HH:MM” z „Ponów” nad mapą i na ekranie przejazdu. Stan bierze się z nieudanego żądania albo zerwanego gniazda. Przy braku połączenia rezerwacja, skan, pauza i zakończenie są wyłączone, a karta i arkusz przejazdu mówią dlaczego.
  - Sprawdzone w przeglądarce z przerwanymi żądaniami: pasek, opis i wyłączone przyciski jak w makiecie; pasek znika po „Ponów” i sam przy następnej udanej odpowiedzi.
- **U18:**
  - Pigułka „W pobliżu” otwiera listę wolnych hulajnóg z `/scooters/nearby`: numer, wariant, odległość, minuty pieszo, bateria i zasięg. Wiersz to jeden element z pełną etykietą, a wybór pokazuje kartę hulajnogi.
  - `useReducedMotion`: kamera mapy, przejścia arkuszy i suwak odblokowania bez animacji.

### Średnie

| Nr | Ustalenie | Zasady | Dowód | Rekomendacja |
|---|---|---|---|---|
| U5 | **Niezapisane zmiany giną bez ostrzeżenia.** Nigdzie nie ma `beforeunload` ani strażnika nawigacji; `ResourceForm` traci edycję po kliknięciu w menu. Strażniki są tylko na stronach stref, treści i szablonów powiadomień. W aplikacji „Wstecz” na `/dane` wylogowuje i czyści formularz. | Nielsen 3, Shneiderman 6 i 7 | `apps/web/components/admin/resource-form.tsx`; `zones-page.tsx:288`; `apps/mobile/src/app/dane.tsx:51` | wspólny hak „niezapisane zmiany” dla `ResourceForm` i edytorów; na `/dane` potwierdzenie „Przerwać rejestrację?” |
| U6 | **Kody błędów bez tłumaczenia trafiają do użytkownika** jako „Operacja się nie powiodła (KOD)”. Panel: m.in. `TASK_CANCEL_REASON_REQUIRED`, `TARIFF_IMMUTABLE`, `USER_HAS_OPEN_RENTAL`, `WALLET_BALANCE_NOT_ZERO`, `RECEIPT_CORRECTION_EXCEEDS`, `RENTAL_NOT_ENDED`. Aplikacja: `CONFLICT` i domyślne `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`. | Nielsen 2 i 9, WCAG 3.3.3 | `apps/web/lib/api.ts:197`; `apps/mobile/src/lib/api.ts:110`; `packages/db/src/repositories/errors.ts:60,72` | test, który zbiera kody `DomainError` i błędów repozytoriów i sprawdza klucz `error.*` w obu `pl.json`; brakujące tłumaczenia |
| U7 | **Tytuły i język stron.** Wszystkie trasy panelu mają tytuł „[nazwa]: panel operatora”, więc karty przeglądarki są nie do odróżnienia. Wersja web aplikacji nie ma `<title>` (38 tras) i ma `<html lang="en">`. | WCAG 2.4.2, 3.1.1; Nielsen 6 | `apps/web/app/admin/layout.tsx:8`; axe `document-title`, `html-has-lang` | `metadata.title` w każdej trasie panelu (szablon „%s · panel”); `app/+html.tsx` z `lang="pl"` i tytuły ekranów Expo Router |
| U8 | **Zakończenie przejazdu bez potwierdzenia.** „Zakończ” zamyka płatny przejazd jednym dotknięciem; chroni tylko sprawdzenie strefy parkowania na serwerze. | Nielsen 3, Shneiderman 6 | `apps/mobile/src/app/przejazd.tsx:661-667` | arkusz potwierdzenia z kosztem i strefą (jak przy anulowaniu rezerwacji) albo przytrzymanie przycisku; decyzja autora, bo makieta przewiduje jedno dotknięcie |
| U9 | **Kontrast w trybie jasnym i kontrast elementów.** Pigułki `muted` na `#EDEDE9` 4,35:1 (37 elementów, m.in. „Offline”), `danger` na `dangerTint` 4,47:1, „bez zmian” 2,74:1, podpis na karcie hulajnogi w aplikacji 3,4:1; obramowania pól (`line`) 1,2–1,4:1 i pól wyboru (`--checkbox`) 1,97:1. Kolory `--neutral-tint` i `--checkbox` nie są w `tokens.json`. | WCAG 1.4.3, 1.4.11 | tabela kontrastów; axe `color-contrast` (tryb jasny, 23 trasy panelu) | `muted` w pigułkach na `surface` albo ciemniejszy tekst; `dangerTint` o ton jaśniejszy; obramowanie pól co najmniej 3:1 (np. `#8E9097`); brakujące kolory do `tokens.json` |
| U10 | **Ekrany aplikacji otwarte z adresu przekierowują zalogowanego klienta na `/witaj`.** `mapa`, `profil`, `dane`, `zgody` i `zablokowane` sprawdzają `me`, zanim sesja się odtworzy (`status === 'loading'`), a `/witaj` nie przekierowuje zalogowanego dalej. Dotyczy przeładowania i zakładek w wersji web oraz łączy `hulajnogi://` do tych ekranów; dotknięcia powiadomień są bezpieczne. Potwierdzone w przeglądzie (log sieci: przekierowanie przed odpowiedzią `/auth/refresh`). | Nielsen 1 i 3 | `apps/mobile/src/app/mapa.tsx:207`, `profil/index.tsx:32`, `dane.tsx:24`, `zgody.tsx:17`, `zablokowane.tsx:16`; `lib/session.tsx:31` | wspólny strażnik ekranu czekający na `status !== 'loading'`; `/witaj` przy zalogowanym → `homeFor(me)`; test ekranu |
| U11 | **Szuflady `aria-modal` bez zarządzania fokusem.** Szuflada filtrów i panel uprawnień nie przenoszą fokusu, nie zamykają go w sobie i nie oddają po zamknięciu; fokus zostaje pod zasłoną. Pasek akcji zbiorczych może zasłonić wiersze i stronicowanie. Pole z klasą `.changed` (zmieniona wartość w nowej wersji cennika) ma stałe obramowanie kobaltu, więc fokus na nim jest niewidoczny. | WCAG 2.4.3, 2.4.7, 2.4.11 | `filter-drawer.tsx:113-114`; `access/permissions.tsx:194-195`; `admin.css:500-505,3696-3698`; próba klawiatury na `/admin/cennik/nowa` | natywny `<dialog>` jak w `confirm-dialog.tsx` albo wspólny hak fokusu; `padding-bottom` listy przy pasku zbiorczym; obwódka `:focus-visible` także na `.input` |
| U12 | **Role ARIA bez stanu albo z niedozwolonym atrybutem.** Aplikacja: pola wyboru i przełączniki `role="checkbox"`/`"radio"` bez `aria-checked` (31 elementów, 7 tras; `accessibilityState={{ selected }}` zamiast `checked`), odnośniki regulaminu wewnątrz pola wyboru zgody. Panel: pigułki formularza `role="radio"` z `aria-pressed` i bez strzałek; stan pusty `<h2>` wewnątrz `role="table"` (10 tras); przycisk w wierszu z `role="button"` w wersjach szablonu. | WCAG 1.3.1, 4.1.2 | axe `aria-required-attr`, `aria-allowed-attr`, `aria-required-children`, `nested-interactive`; `resource-form.tsx:372-378`; `apps/mobile/src/components/list.tsx:173`, `payment.tsx:142` | `accessibilityState={{ checked }}`; odnośniki zgody poza polem wyboru; `aria-checked` zamiast `aria-pressed` i obsługa strzałek; stan pusty poza `role="table"` |
| U13 | **Cele dotykowe i duży tekst.** Poniżej 44 px z design systemu: awatar profilu 40 px, „Strefy” 40 px, pigułki kategorii zgłoszenia 40 px, przełącznik motywu 34 px, odnośniki w tekście „Zmień” 18 px i „Wyślij ponownie” bez `hitSlop`, wiersze zgód 23 px (poniżej 24 px z WCAG 2.5.8). Panel: „Pobierz” 16 px. Brak `maxFontSizeMultiplier` przy stałych wysokościach przycisków (56), pól (60) i arkusza przejazdu (384–400) bez przewijania, więc duży tekst systemowy obcina treść. | WCAG 2.5.8, 1.4.4; design system zasada 6 | próba celów dotykowych; `mapa.tsx:509-511,532`; `list.tsx:213`; `zglos/index.tsx:365`; `kod.tsx:107`; `przejazd.tsx:468,561`; `sheet.tsx:31` | `hitSlop` albo `minHeight: 44` w małych celach; `minHeight` zamiast `height`; przewijanie arkuszy; sprawdzenie w symulatorze z największym rozmiarem tekstu |
| U14 | **Zakończenie zadania w tle bez powiadomienia i ciche komunikaty w VoiceOver.** Okno eksportu i wydruku pozwala się zamknąć, ale `report.ready` i `document.ready` słucha tylko to okno i strony historii; panel nie ma powiadomień globalnych. W aplikacji natywnej nie ma `accessibilityLiveRegion` ani `announceForAccessibility`, a `role="alert"` VoiceOver nie odczytuje samo, więc zmiana stanu odblokowania, strefy albo rezerwacji nie jest ogłaszana. | Nielsen 1, Shneiderman 3 i 4, WCAG 4.1.3 | `export-dialog.tsx:68-72`; `sidebar.tsx:180`; brak w `apps/mobile/src` | komunikat w rogu panelu po `report.ready`/`document.ready` z odnośnikiem do pobrania; `AccessibilityInfo.announceForAccessibility` przy zmianie stanu przejazdu i komunikatach stref |
| U15 | **Stan połączenia na żywo tylko kolorem i utrata łączności niewidoczna.** Pigułka „Na żywo” na pulpicie i w przejeździe ma ten sam tekst po rozłączeniu (zmienia się tylko kolor); mapa floty robi to dobrze. W aplikacji ekran braku łączności pojawia się tylko przed pierwszym wczytaniem; później mapa pokazuje nieaktualne hulajnogi bez znaku. | WCAG 1.4.1; Nielsen 1 | `dashboard/dashboard.tsx:200`; `rentals/rental-details.tsx:191`; `fleet-map.tsx:236-237`; `apps/mobile/src/app/mapa.tsx:211` | tekst „Rozłączono, ponawiam…” jak na mapie floty; w aplikacji pasek „Brak połączenia” nad mapą i ekranem przejazdu |
| U16 | **Sesja panelu kończy się bez ostrzeżenia** po 12 h (7 dni z „Zapamiętaj to urządzenie”) i przenosi na logowanie (adres powrotu zostaje, niezapisana praca nie). | WCAG 2.2.1, Shneiderman 7 | `packages/core/src/accounts/sessions.ts:13`; `apps/web/lib/session.tsx:41` | ostrzeżenie 5 min przed końcem z „Przedłuż” (ponowne logowanie z TOTP w oknie) albo przynajmniej komunikat po wylogowaniu; razem z U5 |
| U17 | **Brak ponowienia przy błędzie w aplikacji i fokusu na błędzie w panelu.** `ErrorBox` nie ma przycisku ponowienia (np. ekran hulajnogi daje tylko „Wstecz”). Panel nie przenosi fokusu do pierwszego błędnego pola po zapisie i nie ma podsumowania błędów; okna portfela i zwrotu nie łączą tekstu błędu z polem. | Nielsen 9, WCAG 3.3.1 | `apps/mobile/src/components/ui.tsx:318`; `hulajnoga/[number].tsx:71`; `resource-form.tsx`; `customer-wallet.tsx:389-397`; `refund-dialog.tsx:114-115` | `ErrorBox` z opcjonalnym `onRetry`; `focus()` na pierwszym polu z `aria-invalid`; `aria-describedby` w oknach |
| U18 | **Hulajnogi tylko na mapie, ograniczenie ruchu pominięte w aplikacji.** Znaczniki to warstwa GeoJSON niewidoczna dla czytnika; jedyne alternatywy to karta najbliższej hulajnogi i wpisanie numeru, bez listy hulajnóg w pobliżu. Aplikacja nie sprawdza ograniczenia ruchu (kamera mapy 600 ms, przejścia arkuszy, sprężyna suwaka), choć wymaga tego zasada 6 design systemu. | WCAG 1.1.1, 2.3.3 (AAA, zasada projektu); Shneiderman 2 | `apps/mobile/src/components/map/map-view.tsx:31,62-72`; `sheet.tsx:164`; `scooter.tsx:88` | lista „W pobliżu” w arkuszu mapy (dane z `/scooters/nearby`); `useReducedMotion` dla kamery i animacji |

### Niskie (do arc42 §11, chyba że autor zdecyduje inaczej)

| Nr | Ustalenie | Zasady | Dowód | Rekomendacja |
|---|---|---|---|---|
| U19 | Nieaktywne przyciski nie mówią, czego brakuje („Wyślij kod”, „Wyślij zgłoszenie”); filtry zakresu nie sprawdzają „od ≤ do”; „Dzwonek” na karcie hulajnogi bez blokady w trakcie wysyłki. | Nielsen 5 i 9 | [`aplikacja-telefon.png`](ick/zrzuty/aplikacja-telefon.png); `filter-drawer.tsx:198-203`; `hulajnoga/[number].tsx:137` | podpis pod przyciskiem („Zaznacz zgodę na regulamin”); walidacja zakresu |
| U20 | Rezerwacji nie da się przedłużyć, a ostrzeżenie przed końcem przychodzi tylko powiadomieniem; ważność kodu SMS nie jest podana na ekranie kodu. | WCAG 2.2.1 | `packages/shared/src/notifications.ts:51`; `apps/mobile/src/app/kod.tsx` | „Kod ważny 5 min” pod polem; przedłużenie rezerwacji to zmiana procesu (poza zakresem według D5, opis w pracy) |
| U21 | Przycisk zapisu w panelu nie zmienia tekstu w trakcie („Zapisywanie…”), tylko staje się nieaktywny. | Nielsen 1 | `resource-form.tsx:238-244` | etykieta w trakcie albo wskaźnik jak w `Button` aplikacji |
| U22 | Brak odnośnika „przejdź do treści”; `/admin/mapa` i `/admin/strefy` bez `<main>` i `<h1>`; edytor geometrii stref tylko myszą (bez wpisania współrzędnych). | WCAG 2.4.1, 2.1.1 | próba klawiatury (pierwszy przystanek „Pulpit” na 74 trasach); axe `landmark-one-main`; `app/admin/(panel)/mapa/page.tsx:4` | odnośnik do `#main` w układzie panelu; `<main>` na stronach map; import GeoJSON jako alternatywa (kierunek rozwoju) |
| U23 | Oś czasu przejazdu w panelu pokazuje surowy stan (`IN_USE`), a tłumaczenie etykiet bez klucza wraca do wartości enum. | Nielsen 2 | `rentals/rental-parts.tsx:311`; `components/admin/labels.ts:13` | etykieta z `labels.ts`; test, że każdy enum z shared ma etykietę |
| U24 | Trzy style „Wstecz” (`TopBar`, `RoundButton`, `BarButton`) i trzy sposoby budowy odnośników w aplikacji; własne wyszukiwanie i filtry w strefach, raportach i szablonach panelu. | Nielsen 4, Shneiderman 1 | `ui.tsx:70`; `hulajnoga/[number].tsx:68`; `mapa.tsx:653`; `telefon.tsx:41`; `kod.tsx:94,107` | jeden komponent `TextLink` i opis wariantów „Wstecz” w design systemie (zgodnie z makietami: na mapie przycisk okrągły, w ekranach listy chevron) |
| U25 | Wykres stanów floty: kolory RESERVED, OFFLINE, RETIRED i UNTRACKED mają 1,2–2:1 do tła; na mapie strefa zakazu różni się od parkowania tylko kolorem (legenda ma tekst). | WCAG 1.4.11, 1.4.1 | tabela kontrastów; `apps/mobile/src/components/map/map-layers.ts:153` | obramowanie segmentów wykresu; wzór (kreskowanie) albo ikona dla strefy zakazu |
| U26 | Nazwa dostępna różni się od widocznego tekstu: przyciski sklepów na stronie (tekst w dwóch elementach bez odstępu) i „Strefy” w aplikacji („Pokaż legendę stref”). | WCAG 2.5.3 | axe `label-content-name-mismatch` | nazwa zaczynająca się od widocznego tekstu („Strefy, pokaż legendę”) |
| U27 | Brak skrótów klawiszowych i zapisanych filtrów w panelu (oprócz Escape i Ctrl+Z w strefach). | Nielsen 7, Shneiderman 2 | `resource-list.tsx` | „/” do wyszukiwania na listach; zapisane filtry to kierunek rozwoju |
| U28 | Zasady jazdy (`/zasady`) widać tylko raz po rejestracji; profil nie ma do nich wejścia. Panel nie ma strony pomocy (są podpowiedzi przy polach i przewodnik po szablonach). | Nielsen 10 | `apps/mobile/src/app/dane.tsx:41`; `profil/index.tsx:71-74` | „Zasady jazdy” w profilu i w Pomocy; pomoc panelu jako dokument w `docs/` (kierunek rozwoju) |

## Propozycja poprawek (do decyzji autora, D1)

| Grupa | Ustalenia | Makieta w `35-poprawki-jakosci` | Uwagi |
|---|---|---|---|
| Token tekstu akcji w trybie ciemnym, kontrasty, test tokenów | U1, U9, U25 | nie (zmiana kolorów); zrzuty przed i po | test w `packages/shared` według D7 |
| Pomoc i zgłoszenie w trakcie przejazdu | U2 | tak: ekran przejazdu z wejściem do pomocy | |
| Alternatywa dla suwaka odblokowania | U3 | tak: karta hulajnogi z przyciskiem i potwierdzeniem | |
| Komendy z mapy floty | U4 | tak: potwierdzenie „Zablokuj” | reguła w core i test; łączy się z przeglądem bezpieczeństwa |
| Niezapisane zmiany, sesja, zakończenie przejazdu | U5, U8, U16 | tak: okno „Niezapisane zmiany”, ostrzeżenie o końcu sesji, potwierdzenie zakończenia | U8 według decyzji autora |
| Tłumaczenia błędów, tytuły, język, etykiety | U6, U7, U23, U26 | nie | testy kompletności kluczy |
| Sesja aplikacji przy wejściu z adresu | U10 | nie | |
| Fokus, role ARIA, cele dotykowe, duży tekst, ruch | U11–U13, U17, U18 | lista „W pobliżu” w arkuszu mapy | sprawdzenie w symulatorze iOS z dużym tekstem i ograniczeniem ruchu |
| Komunikaty o stanie i łączności | U14, U15 | tak: komunikat „Raport gotowy”, pasek braku połączenia | |
| Niskie | U19–U28 | | do arc42 §11 według D1 |

Po poprawkach `pnpm a11y:scan` daje porównanie przed i po. Wynik tego przeglądu zostaje w `docs/obrona/ick/axe/2026-12-13.json` jako stan wyjściowy.

## Zrzuty

Z przeglądu 13 grudnia 2026 (`tools/a11y/.out/`, wszystkie trasy w obu trybach; do repozytorium trafiają tylko te):

| Plik | Co pokazuje | Ustalenia |
|---|---|---|
| [`panel-komendy-ciemny.png`](ick/zrzuty/panel-komendy-ciemny.png) | lista komend w trybie ciemnym: aktywna pozycja menu, odnośniki i pigułki „Potwierdzona” w kobalcie na ciemnym tle | U1 |
| [`panel-flota-jasny.png`](ick/zrzuty/panel-flota-jasny.png) | lista floty: pigułki „Offline” 4,35:1, jasne obramowania pól wyboru i filtrów | U9 |
| [`aplikacja-portfel-ciemny.png`](ick/zrzuty/aplikacja-portfel-ciemny.png) | portfel w trybie ciemnym: „Dodaj metodę płatności” 2,37:1 | U1 |
| [`aplikacja-telefon.png`](ick/zrzuty/aplikacja-telefon.png) | nieaktywny przycisk „Wyślij kod” bez wyjaśnienia, wiersz zgody 23 px z odnośnikami wewnątrz | U12, U13, U19 |
| [`aplikacja-zglos.png`](ick/zrzuty/aplikacja-zglos.png) | zgłoszenie problemu: pigułki kategorii 40 px, „Zmień” 18 px | U13 |

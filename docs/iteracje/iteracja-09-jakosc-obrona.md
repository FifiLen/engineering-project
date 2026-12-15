# Iteracja 9: jakość i obrona

**Status:** plan (27 listopada 2026); decyzje autora przyjęte 27 listopada 2026 ([odpowiedzi](#odpowiedzi-autora-27-listopada-2026)); development build zrobiony 27 listopada 2026 ([dziennik](../dziennik.md#iteracja-9-development-build-aplikacji-27-listopada-2026)); ADR 0077 przyjęty i pomiary zrobione 27 listopada 2026 ([§10](../arc42/10-wymagania-jakosciowe.md)); przegląd bezpieczeństwa ([ustalenia](../obrona/bezpieczenstwo.md)) i zestawienie ICK ([ustalenia](../obrona/ick.md)) zrobione 13 grudnia 2026; następny krok: decyzja autora o poprawkach (krok 5)

## Cel
Ta iteracja nie dokłada nowych procesów biznesowych. Celem jest system, który da się pokazać, zmierzyć i obronić. Konkretnie:
- **Pomiary:** testy obciążeniowe według scenariuszy jakości z [arc42 §10](../arc42/10-wymagania-jakosciowe.md) (Q1–Q9) na flocie z symulatora i danych z generatora. Do §10 trafiają zmierzone wartości, metoda i środowisko, a nie same propozycje celów.
- **Przegląd bezpieczeństwa:** model zagrożeń na granicach zaufania (aplikacja klienta–API, panel–API, hulajnoga–broker, operator płatności–webhook, strona–API), lista kontrolna OWASP i poprawki ustaleń według wagi.
- **Interfejs (wymagania 15 i 16):** zestawienie ekranów z zasadami z kursu Interakcja Człowiek–Komputer, automatyczne sprawdzenie dostępności i poprawki ustaleń.
- **Spis widoków (wymaganie 14):** zaimplementowane ekrany panelu, strony i aplikacji ze stanami, z odwołaniem do makiet i z liczbami.
- **Materiał do pracy (wymagania 1, 2, 4–7):**
  - cele biznesowe i mierniki (arc42 §1);
  - przegląd rozwiązań rynkowych;
  - rozdział o wzorcach projektowych z odniesieniami do kodu;
  - przewodnik po kodzie na pytania z obrony.
- **Obrona:** baza demonstracyjna odtwarzana jednym poleceniem i scenariusz demo całego systemu z planem awaryjnym.
- **Domknięcie długów:** development build aplikacji (czeka od iteracji 3) i decyzja o odłożonych zmianach z iteracji 5–8.

Granice:
- **Iteracja 8 (zrobiona):** generator danych `pnpm db:history` i indeksy pod raporty sprawdzone `EXPLAIN` (D8 iteracji 8). Tu powstają pomiary pod obciążeniem, a widoki zmaterializowane tylko wtedy, gdy pomiary je uzasadnią.
- **Poza projektem:** wdrożenie na serwer publiczny, aplikacja na Androida, Stripe w trybie produkcyjnym, TLS i certyfikaty urządzeń na brokerze, testy penetracyjne przez osobę trzecią. Opisujemy je w pracy jako kierunki rozwoju.

Wymagania uczelni:
- **14:** spis widoków z liczbami i odwołaniami do makiet.
- **15:** spójność widoków sprawdzona zestawieniem z design systemem i poprawkami.
- **16:** zestawienie z zasadami ICK.
- **1, 2, 4–7:** opis w pracy (cele i mierniki, przegląd rynku, wspólny backend, stos, wzorce, baza).
- **10, 11:** przegląd bezpieczeństwa uwierzytelniania i uprawnień.

## Stan wyjściowy
Sprawdzone 27 listopada 2026 w repozytorium (commit `a60c220`).

- **Widoki:**
  - strona i panel mają 83 trasy `page.tsx`: 6 strony, 2 logowania i aktywacji, 75 panelu;
  - aplikacja ma 38 tras Expo Router w `apps/mobile/src/app`;
  - [spis makiet](../projekt/README.md) liczy 194 ekrany.

  Brakuje spisu zaimplementowanych widoków ze stanami (pusty, błąd, ładowanie, tryb ciemny), który łączyłby trasę z makietą. Wymaganie 14 ma dziś stan „w toku”.
- **Scenariusze jakości** z §10 to propozycje bez pomiarów:

  | Scenariusz | Dziś |
  |---|---|
  | Q1 (dwa wypożyczenia naraz) | Pokrywa indeks częściowy z testem bazy (`db.test.ts`). Brakuje próby równoległej przez API. |
  | Q2 (powtórzony webhook) | Test e2e płatności |
  | Q8 (`UNLOCK_FAILED`) | Testy `jobs.e2e` i `rentals.e2e` |
  | Q9 (zgadywanie kodu SMS) | `OTP_POLICY` w core z testami |
  | Q3–Q7 (czas odblokowania, opóźnienie mapy, telemetria 500 hulajnóg przez 30 min, p95 REST, wykrycie utraty łączności) | Nigdy nie mierzone |
- **Utrata łączności (Q7):**
  - symulator łączy się z domyślnym `keepalive` mqtt.js (60 s);
  - `control offline` zamyka gniazdo, więc broker wysyła Last Will od razu;
  - przy zerwaniu sieci bez zamknięcia gniazda broker czeka około 1,5 × keepalive, czyli około 90 s, a cel Q7 to 30 s.

  Do zmierzenia i decyzji (pytanie 3).
- **Bezpieczeństwo:**

  | Obszar | Stan |
  |---|---|
  | Limity żądań | Tylko w regułach domeny: kody SMS (60 s przerwy, 5 na godzinę na numer, 5 prób na kod), blokada logowania operatora po nieudanych próbach, limit Geo w pamięci (30 na minutę). Brak limitu na adres IP, więc kody SMS na wiele numerów z jednego źródła nie są ograniczone. |
  | Nagłówki bezpieczeństwa | Brak w API i w Next.js (CSP, `frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`). Panel można osadzić w ramce obcej strony. |
  | Ciasteczko `admin_refresh` | `httpOnly` i `sameSite: strict`; `secure` tylko w produkcji. |
  | CORS | Lista z `CORS_ORIGINS`; poza produkcją każdy `http://localhost:*`. |
  | Sesja operatora | Unieważnienie zatrzymuje odświeżanie, a token dostępu działa do 15 min (arc42 §11; ADR 0076 odsyła sprawdzanie sesji przy każdym żądaniu do tej iteracji). |
  | Broker MQTT | `allow_anonymous true` na portach 1883 i 9001. Każdy klient sieci może publikować telemetrię i stan jako dowolna hulajnoga, potwierdzać komendy i wysyłać `simulator/control`. |
  | Sekrety | API w produkcji odmawia startu bez `JWT_SECRET` (co najmniej 32 znaki) i `TOTP_ENCRYPTION_KEY`, kluczy S3, przy kluczach Stripe `live`, przy atrapie operatora płatności, atrapie silnika dokumentów i magazynie plików w pamięci. |
  | Zależności | `pnpm audit` zgłasza 4 podatności średnie: `esbuild <= 0.24.2` (serwer deweloperski), `uuid < 11.1.1` (przez ExcelJS, używa tylko `v4`), `glob 9–14.0.1`, `minimatch 7–11.0.0`. Wysokich i krytycznych brak. |
  | Obrazy kontenerów | `postgis/postgis:16-3.4` i `eclipse-mosquitto:2` to tagi ruchome, choć `CLAUDE.md` mówi o przypiętych obrazach (zapisane w dzienniku przy iteracjach 6 i 7). |
- **Interfejs:**
  - kontrasty palety sprawdzane przy makietach (np. słupki pulpitu przyciemnione w iteracji 8);
  - w kodzie brak automatycznego sprawdzenia dostępności;
  - wymaganie 16 czeka na materiały z wykładu ICK.
- **Aplikacja natywna:**
  - mapa, aparat, push, pobranie paragonu PDF i eksportu danych, komunikat `mobile.notice` i ekrany awarii (`control silent`) sprawdzane tylko w wersji web;
  - Xcode jest zainstalowany, Android SDK nie.
- **Dane do demo:**
  - baza `hulajnogi_history` z 90 dniami z generatora, z API bez MQTT (`api-history`);
  - baza deweloperska z przejazdami z przeklikania;
  - brak polecenia, które odtwarza bazę demonstracyjną z kontami operatorów w rolach.
- **Odłożone zmiany** (dziennik, sekcje „Potrzebne zmiany odłożone” i „Braki API” iteracji 5–8): około 30 pozycji w panelu, aplikacji i raportach (pytanie 10).
- **Otwarte decyzje autora:**
  - nazwa marki (`[nazwa]` widoczne na stronie, w aplikacji i w PDF);
  - wartości biznesowe w seedzie;
  - stawka VAT;
  - konto Stripe w trybie testowym.

## Warunek wstępny: decyzje
Zanim zacznie się praca:
- autor odpowiada na pytania i decyzje poniżej;
- autor przekazuje materiały z wykładu ICK albo wybiera zestaw zasad zastępczy (pytanie 1).

Makiety powstają dopiero po przeglądach (D1), bo dziś nie wiadomo, które ekrany trzeba poprawić. Proponowany katalog: `35-poprawki-jakosci`, czyli plansze tylko dla ekranów zmienionych po przeglądzie ICK i bezpieczeństwa oraz dla odłożonych zmian z pytania 10. Przykłady: komunikat „Za dużo prób”, oznaczenie bieżącej sesji, stan przeczytania powiadomienia.

## Zakres
- [x] **Development build aplikacji** (pytanie 8) na symulatorze iOS:
  - mapa natywna, wybór zdjęcia, pobranie i udostępnienie PDF;
  - komunikat `mobile.notice`, ekrany awarii (`control silent`), zakończenie bez łączności;
  - poprawki znalezionych błędów;
  - przed pomiarami Q3, bo czas odblokowania mierzymy też w aplikacji.
- [ ] **Pomiary** (pytania 2–3, D2–D4):
  - pakiet `tools/load` w monorepo:
    - flota z symulatora (`SIM_FLEET_SIZE`);
    - skrypty HTTP i Socket.IO z pomiarem opóźnień;
    - zbieranie wyników do JSON;
  - Q1: równoległe wypożyczenie przez API;
  - Q3: odblokowanie od żądania do `ACTIVE`;
  - Q4: pozycja od publikacji do zdarzenia w panelu;
  - Q5: 500 hulajnóg przez 30 min, opóźnienie partii i bufor;
  - Q6: p95 głównych punktów REST przy obciążeniu mieszanym;
  - Q7: rozłączenie i zerwanie sieci;
  - raporty na bazie z 366 dni (podgląd, migawka, render PDF i XLSX);
  - eksport list równolegle (limit 3 i `429`);
  - wyniki w `docs/obrona/pomiary/`;
  - tabela „cel, wynik, metoda, środowisko” w arc42 §10;
  - ADR o widokach zmaterializowanych tylko przy przekroczeniu progu z D4.
- [ ] **Przegląd bezpieczeństwa** (pytania 4–7):
  - model zagrożeń STRIDE na pięciu granicach zaufania;
  - lista kontrolna według aktualnej edycji OWASP Top 10 (edycję sprawdzamy przed przeglądem) z odwołaniem do kodu dla każdej pozycji;
  - przegląd każdego punktu API pod kątem deklaracji dostępu i maskowania;
  - ustalenia z wagą w `docs/obrona/bezpieczenstwo.md`;
  - poprawki według D1.

  Kandydaci znani dziś:
  - limity żądań na adres;
  - nagłówki bezpieczeństwa;
  - uwierzytelnianie i ACL brokera;
  - sesja operatora przy każdym żądaniu;
  - zależności i obrazy.
- [ ] **Interfejs** (pytanie 1, D7):
  - zestawienie zasada → ekran → dowód (zrzut, plik, pomiar);
  - automatyczne sprawdzenie dostępności w przeglądarce (axe-core, wersja do sprawdzenia) dla panelu, strony i wersji web aplikacji, w trybie jasnym i ciemnym;
  - kontrasty tokenów z `tokens.json` liczone skryptem;
  - cele dotykowe w aplikacji;
  - poprawki ustaleń według D1 (makiety w `35-poprawki-jakosci`);
  - dokument `docs/obrona/ick.md`.
- [ ] **Spis widoków** (pytanie 9): `docs/obrona/spis-widokow.md`.
  - część tabeli generuje skrypt z tras Next.js i Expo Router;
  - autor uzupełnia stany i odwołania do makiet;
  - liczby według klienta i rodzaju widoku;
  - zrzuty reprezentatywnych ekranów do pracy.

  Wymaganie 14 zmienia się na „spełnione”.
- [ ] **Odłożone zmiany** w zakresie z pytania 10: kod, testy, makiety z `35-poprawki-jakosci`.
- [ ] **Baza demonstracyjna i scenariusz** (pytania 11–12):
  - polecenie odtwarzające bazę demo: nowa baza, migracje, seed bez przykładowych przejazdów, generator, konta operatorów w rolach;
  - API z MQTT i symulator na tej samej bazie;
  - scenariusz całego systemu z czasami, plan awaryjny i próba generalna z pomiarem czasu.
- [ ] **Dokumentacja końcowa** (pytanie 13):
  - arc42 §1: cele biznesowe i mierniki z raportów;
  - §10: zmierzone wartości;
  - §11: aktualne ryzyka i dług świadomy;
  - przegląd rozwiązań rynkowych ze źródłami i datą dostępu;
  - wzorce projektowe z odniesieniami do plików;
  - przewodnik po kodzie z pytaniami kontrolnymi;
  - [wymagania uczelni](../wymagania-uczelni.md) ze stanem końcowym każdego wymagania;
  - `docs/README.md` z mapą dokumentacji;
  - `README.md` z instrukcją uruchomienia od zera, sprawdzoną na czystym klonie.
- [ ] **Otwarte decyzje przed obroną** (pytanie 14): nazwa marki, wartości w seedzie, stawka VAT, Stripe w trybie testowym.

## ADR-y do napisania

| Nr | Temat | Kiedy | Co rozstrzyga |
|---|---|---|---|
| 0077 | Metoda testów wydajności | przed pomiarami | Narzędzia (D3), środowisko i tryb uruchomienia (D2), obciążenie dla każdego scenariusza, czas rozgrzewki, liczba powtórzeń, co znaczy „zaliczony”, format wyników. |
| 0078 | Uwierzytelnianie i ACL brokera MQTT | przed poprawkami, jeśli pytanie 6 = tak | Konta urządzeń i backendu, wzorce ACL na tematy `scooters/{id}/…` i `simulator/control`, wygenerowanie pliku haseł, zmiany w symulatorze i API, konfiguracja CI i testów. |
| 0079 | Limity żądań i nagłówki bezpieczeństwa | przed poprawkami | Limit na adres dla logowania i wysyłki kodów oraz ogólny limit na adres, `429 RATE_LIMITED` z `Retry-After` w formacie błędów API, nagłówki API, CSP panelu i strony (MapLibre, kafelki, Socket.IO), praca za serwerem pośredniczącym. |
| 0080 | Sesja operatora przy każdym żądaniu | przed poprawkami, jeśli pytanie 5 = tak | Identyfikator sesji w tokenie, sprawdzenie unieważnienia z pamięcią podręczną, czyszczenie przy unieważnieniu i dezaktywacji, Socket.IO, koszt zapytania. |
| 0081 | Widoki zmaterializowane dla raportów | tylko po przekroczeniu progu z D4 | Które funkcje, odświeżanie (zadanie, częstotliwość), chwila danych w nagłówku raportu, zgodność z `REPEATABLE READ`. |
| 0082 | Baza demonstracyjna | przed scenariuszem | Polecenie, zawartość, konta operatorów i TOTP, blokady (produkcja, istniejąca baza), praca z MQTT i symulatorem na danych z generatora. |
| 0083 | Infrastruktura na pętli zwrotnej, sekrety z `.env`, rola bazy aplikacji | po przeglądzie (13 grudnia 2026) | S1, S16 |
| 0084 | Konfiguracja domyślnie zamknięta i konta startowe | po przeglądzie | S3, S4, S13 |
| 0085 | Przydział ról w granicach uprawnień zlecającego | po przeglądzie | S12 |
| 0086 | Zdarzenia bezpieczeństwa w dzienniku audytu i redakcja logów | po przeglądzie | S14, S15, S29 |
| 0087 | Dostępność i użyteczność interfejsu | po przeglądzie ICK | U1–U18, U23, U25, U26 |

Keepalive hulajnogi 15 s z pytania 3 (utrata łączności, Q7) rozstrzyga [ADR 0078](../adr/0078-uwierzytelnianie-i-acl-brokera-mqtt.md) razem z kontami brokera, bez osobnego ADR.

## Pytania do autora

1. **Materiały z ICK.** Czy masz materiały z wykładu Interakcja Człowiek–Komputer (slajdy, sylabus, listę zasad z kolokwium)?

   Rekomendacja:
   - **jeśli tak:** zestawienie zasada po zasadzie z tych materiałów;
   - **jeśli nie:** zestaw zastępczy z trzech źródeł, z dowodem dla każdej pozycji:
     - 10 heurystyk Nielsena;
     - 8 złotych zasad Shneidermana;
     - WCAG 2.2 na poziomie AA dla kontrastu, celów, klawiatury, etykiet i komunikatów błędów.

   Zestaw zastępczy pokrywa typowy program kursu, ale prowadzący może oczekiwać nazw z własnego wykładu.
2. **Skala i cele pomiarów.** Rekomendacja: cele z §10 bez zmian.
   - **Q5:** 500 hulajnóg co 5 s przez 30 min, czyli 100 wiadomości na sekundę.
   - **Q6:** 50 równoczesnych użytkowników w mieszance odczytów:
     - mapa w aplikacji, szczegóły hulajnogi, przejazd w toku;
     - listy panelu z filtrami, pulpit.

     Cel: p95 poniżej 300 ms.
   - **Raporty:**
     - osobna baza z generatora na 366 dni i 400 przejazdach na dobę (dwa razy więcej niż demo);
     - cel: podgląd każdego raportu za 366 dni poniżej 3 s, migawka zadania poniżej 45 s (limit z ADR 0071).

   Wyniki z komputera autora, z opisem sprzętu, bez ekstrapolacji na serwer.
3. **Wykrycie utraty łączności (Q7).** Przy zerwaniu sieci bez zamknięcia gniazda broker wysyła Last Will dopiero po około 90 s (domyślny keepalive 60 s), a cel to 30 s.

   Rekomendacja:
   - keepalive hulajnogi 15 s, czyli wykrycie po około 23 s;
   - wartość w konfiguracji symulatora i w kontrakcie MQTT jako zalecenie dla urządzenia;
   - koszt to jeden pakiet PINGREQ na 15 s na hulajnogę, przy 500 hulajnogach około 33 na sekundę, pomijalne wobec telemetrii;
   - pomiar obu wariantów: zamknięte gniazdo i zerwanie sieci (np. zatrzymanie procesu symulatora `SIGSTOP`).

   Alternatywa: cel Q7 na 90 s i opis w pracy.
4. **Zakres przeglądu bezpieczeństwa.** Rekomendacja:
   - model zagrożeń STRIDE na pięciu granicach zaufania;
   - lista kontrolna według aktualnej edycji OWASP Top 10;
   - przegląd deklaracji dostępu i maskowania na każdym punkcie API (skrypt z OpenAPI i rejestru tras);
   - sprawdzenie, czy token klienta nie otwiera punktów panelu i odwrotnie;
   - pliki z podpisem;
   - wstrzyknięcia w filtrach list i w szablonach DOCX;
   - CSRF przy ciasteczku `admin_refresh`;
   - sekrety w repozytorium i w logach (kod SMS w logu tylko poza produkcją).

   Bez narzędzi skanujących spoza npm.
5. **Sesja operatora przy każdym żądaniu** (ADR 0076). Rekomendacja:
   - **operator:** tak; identyfikator sesji w tokenie dostępu i sprawdzenie unieważnienia przy każdym żądaniu i przy połączeniu Socket.IO;
     - pamięć podręczna w instancji czyszczona przy unieważnieniu i dezaktywacji, tak jak uprawnienia;
     - unieważnienie działa od razu w tej instancji, w pozostałych po 10 s;
   - **klient:** bez zmian (15 min tokenu); blokada klienta już wylogowuje, a aplikacja mobilna nie ma panelu z cudzymi danymi.

   Wynik: znika ryzyko z §11 „Unieważniona sesja działa do wygaśnięcia tokenu dostępu” dla panelu.
6. **Uwierzytelnianie brokera MQTT.** Rekomendacja:
   - koniec `allow_anonymous`;
   - plik haseł i ACL Mosquitto:
     - konto backendu z dostępem do wszystkich tematów;
     - konto na każdą hulajnogę z nazwą równą numerowi i wzorcem ACL `%u`: zapis tylko własnej telemetrii, stanu i potwierdzeń, odczyt tylko własnych komend;
     - osobne konto sterowania symulatorem;
   - hasła hulajnóg wyliczane z sekretu (HMAC numeru), więc symulator i skrypt `pnpm infra:mqtt-users` (generuje plik haseł z floty w bazie) liczą je tak samo bez przechowywania listy;
   - TLS i certyfikaty urządzeń tylko jako kierunek rozwoju w pracy.

   Na obronie pokażemy odrzucenie fałszywej telemetrii. Alternatywa: zostawić anonimowy broker i opisać ryzyko, bo projekt działa lokalnie.
7. **Limity żądań i nagłówki.** Rekomendacja:
   - **limity:** `@fastify/rate-limit` (wersja do sprawdzenia) z pamięcią w instancji:
     - logowanie klienta i operatora, wysyłka kodu SMS, odświeżenie sesji: 10 na minutę na adres;
     - wszystkie punkty: 600 na minutę na adres;
     - webhooki płatności i `GET /health` bez limitu;
     - odpowiedź `429 RATE_LIMITED` z `Retry-After` w formacie `{ code, message, details }`;
   - **nagłówki API:** `X-Content-Type-Options`, `Referrer-Policy` i `Cross-Origin-Resource-Policy`;
   - **panel i strona:** CSP z `frame-ancestors 'none'` i źródłami tylko z konfiguracji (API, WebSocket, kafelki mapy, worker MapLibre z `public/`), sprawdzone w przeglądarce na każdej trasie z mapą;
   - **aplikacja web Expo:** bez CSP; opis w pracy.
8. **Development build.** Rekomendacja:
   - w tej iteracji jako pierwszy krok, na symulatorze iOS (`expo run:ios`, Xcode jest);
   - lista do sprawdzenia: mapa natywna z MapLibre, zgoda na lokalizację, wybór zdjęcia z biblioteki (symulator nie ma aparatu), pobranie i udostępnienie paragonu PDF i eksportu danych, komunikat `mobile.notice`, ekrany awarii (`control silent`, `control offline`), tryb ciemny;
   - push na symulatorze ograniczony, więc zostaje atrapa;
   - aparat na prawdziwym iPhonie tylko wtedy, gdy masz konto Apple do podpisania (opcjonalne);
   - Android poza projektem.
9. **Spis widoków.** Rekomendacja: liczymy zaimplementowane widoki według odpowiedzi prowadzącego (pytanie 7 w wymaganiach). Jeden widok to:
   - trasa;
   - stan z osobnym układem (pusty, błąd, blokada, offline);
   - okno dialogowe z procesem (eksport, „Drukuj”, zdalne zakończenie);
   - wariant roli, jeśli zmienia zawartość.

   Tryb ciemny liczymy osobno jako wariant, nie jako widok. Format spisu:
   - tabela w `docs/obrona/spis-widokow.md` z trasą, nazwą, stanami, makietą i uprawnieniem;
   - część wygenerowana skryptem z tras (`tools/views-inventory`);
   - zrzuty około 30 reprezentatywnych ekranów (po kilka z każdego obszaru) z bazy demo do pracy.
10. **Odłożone zmiany z iteracji 5–8.** Rekomendacja: w zakresie tylko te, które widać w scenariuszu demo albo w spisie widoków jako brak.

    | Decyzja | Zmiany |
    |---|---|
    | W zakresie | punkt odczytu powiadomienia (stan przeczytania w banerze i liście w aplikacji); `payment.updated` (lista płatności i szczegóły odświeżają się na żywo); oznaczenie „bieżąca sesja” na liście sesji operatorów (łączy się z pytaniem 5); `statusReason` w szczegółach zgłoszenia; nazwisko zlecającego w `lastRun` katalogu raportów i filtr „Zlecił” w Historii raportów; ładunek komendy w liście komend |
    | Poza projektem, opis w §11 jako dług świadomy | porównanie wersji szablonów powiadomień, ulica i odległość przy odholowaniu, tempo symulatora, rozkład baterii przy końcu przejazdu (wymaga nowej kolumny), braki API płatności z iteracji 5 (identyfikator karty w rozliczeniu, hulajnoga w paragonie, saldo po przejeździe, anulowanie płatności w toku), przebieg w zadaniu serwisowym, zdjęcia w eksporcie danych (ocena prawna) i pozostałe |
11. **Baza demonstracyjna.** Rekomendacja: polecenie `pnpm demo:prepare` (ADR 0082).
    - **Kroki:**
      - nowa baza `hulajnogi_demo` (odmowa, gdy istnieje, bez `--force`);
      - migracje;
      - `SEED_SAMPLE_RENTALS=0` seed;
      - generator 90 dni z ziarnem 2026;
      - konta operatorów w czterech rolach (Administrator, Dyspozytor, Serwisant, Redaktor) z linkami aktywacji w terminalu;
      - jeden klient pokazowy z saldem.
    - **TOTP:** aktywujesz raz w aplikacji uwierzytelniającej.
    - **Na obronie:** API z MQTT, symulator i panel na tej bazie z konfiguracji `demo-*` w `.claude/launch.json` i instrukcją w `docs/obrona/scenariusz-demo.md`.
12. **Forma obrony.** Czy wiesz, ile trwa prezentacja i czy demo ma być na żywo?

    Rekomendacja, jeśli nie wiadomo:
    - scenariusz główny na 15 min z trzema ścieżkami:
      - klient: aplikacja web albo symulator iOS, od rejestracji do paragonu;
      - operator: pulpit, mapa floty, zgłoszenie, zadanie serwisowe, zmiana uprawnień na żywo;
      - analityka: raport z eksportem PDF i XLSX, zmiana szablonu wydruku w Wordzie;
    - wersja skrócona na 5 min;
    - plan awaryjny: zrzuty i nagranie ekranu każdej ścieżki z próby generalnej.
13. **Materiał do pracy.** Rekomendacja: w repozytorium powstaje materiał źródłowy w `docs/obrona/`, czyli fakty, tabele, liczby i odwołania do plików. Tekst pracy piszesz sam. Zawartość:
    - cele biznesowe i mierniki (arc42 §1), z miernikami liczonymi raportami:
      - wykorzystanie i dostępność floty;
      - przejazdy i przychód na hulajnogę na dobę;
      - średni czas naprawy i MTBF;
      - odsetek zakończeń poza strefą;
      - klienci powracający;
    - przegląd rozwiązań rynkowych: 3–4 operatorów działających w Polsce, wybór i fakty ze źródłami z datą dostępu; macierz funkcji wobec tego systemu;
    - wzorce projektowe: dla każdego wzorca definicja w jednym zdaniu, plik i fragment kodu, dlaczego tu;
    - przewodnik po kodzie: gdzie jest co (warstwy, moduły, przepływy) i około 40 pytań kontrolnych z odpowiedziami w kodzie (np. jak pilnowana jest jedna rezerwacja hulajnogi, skąd saldo jest spójne, jak działa strażnik uprawnień).
14. **Otwarte decyzje przed obroną.** Rekomendacja:
    - **nazwa marki:** decydujesz przed spisem widoków i zrzutami, bo `[nazwa]` jest na stronie, w aplikacji, na paragonie i w PDF; podmiana w plikach tłumaczeń i danych startowych;
    - **wartości w seedzie:** zostają deweloperskie z adnotacją w pracy, albo podajesz własne;
    - **VAT:** 23% zostaje z adnotacją „do potwierdzenia przez księgowość”;
    - **Stripe:** demo na atrapie, bez sieci i kluczy; jeśli założysz konto testowe, jednorazowo przejdziemy scenariusz płatności na Stripe i zapiszemy wynik w dzienniku.

## Decyzje do potwierdzenia
- **D1. Kolejność i waga poprawek.** Rekomendacja: najpierw development build, pomiary i przeglądy (ustalenia bez poprawek), potem decyzja autora o poprawkach, makiety, ADR-y i poprawki, na końcu dokumentacja i próba demo. Wagi ustaleń:
  - **krytyczne i wysokie:** poprawiamy w tej iteracji;
  - **średnie:** decyduje autor przy przeglądzie listy;
  - **niskie:** opis w §11.
- **D2. Środowisko pomiarów.** Rekomendacja:
  - komputer autora, infrastruktura z Docker Compose;
  - API z buildu (`node dist`, jak `api-local`) i panel z `next start`;
  - `NODE_ENV=development`, bo w produkcji atrapa płatności i silnika dokumentów zatrzymuje start;
  - logi na poziomie `warn`;
  - każdy scenariusz 3 razy, wynik z mediany przebiegów;
  - generator obciążenia na tym samym komputerze, co opisujemy jako ograniczenie.
- **D3. Narzędzia pomiarów.** Rekomendacja:
  - własny pakiet `tools/load` (TypeScript):
    - autocannon do HTTP (wersja do sprawdzenia, starsza niż 3 dni);
    - klient Socket.IO i mqtt.js do opóźnień;
    - flota z istniejącego symulatora;
  - bez k6 i Artillery: k6 to osobny program spoza npm, a Artillery ciągnie dużo zależności; własne skrypty mierzą też MQTT i Socket.IO, których narzędzia HTTP nie obejmują;
  - wyniki jako JSON z wersją commita.
- **D4. Próg widoków zmaterializowanych.** Rekomendacja:
  - zostają funkcje `fn_report_*`, jeśli na bazie z 366 dni podgląd każdego raportu ma p95 poniżej 3 s, a migawka zadania mieści się w 45 s;
  - inaczej ADR 0081 tylko dla funkcji ponad progiem;
  - wynik i decyzja w §11.
- **D5. Zamrożenie zakresu.** Rekomendacja: bez nowych procesów, ekranów i tabel poza poprawkami z przeglądów i pytaniem 10. Każda nowa funkcja to „kierunek rozwoju” w pracy. Migracja tylko dla poprawek (np. kolumna sesji, jeśli pytanie 5 jej wymaga).
- **D6. Zależności i obrazy.** Rekomendacja:
  - `pnpm.overrides` dla `glob`, `minimatch` i `uuid` w wersjach zgodnych z zależnymi pakietami, po sprawdzeniu testami; bez zgodnej wersji opis, dlaczego luka nie jest osiągalna;
  - `esbuild` tylko w narzędziach deweloperskich (opis);
  - przypięcie `postgis/postgis` i `eclipse-mosquitto` do konkretnych wersji (sprawdzonych, starszych niż 3 dni) w `infra/` i w CI;
  - na koniec `pnpm audit` bez wysokich i krytycznych.
- **D7. Dostępność automatycznie, ale nie w CI.** Rekomendacja:
  - axe-core uruchamiany w przeglądarce na liście tras ze spisu widoków, raport w `docs/obrona/ick.md`;
  - bez Playwright w CI: wymagałby przeglądarki, infrastruktury i danych w CI;
  - kontrasty tokenów sprawdza test w `packages/shared` (paleta jest w `tokens.json`), więc zmiana koloru poniżej progu WCAG zatrzyma CI.
- **D8. Definicja „zrobione” dla iteracji 9.** Rekomendacja:
  - zmierzone Q1–Q9 w §10;
  - przegląd bezpieczeństwa z ustaleniami i poprawkami według D1;
  - zestawienie ICK;
  - spis widoków;
  - baza demo z jednego polecenia;
  - scenariusz po próbie generalnej z czasem;
  - materiał do pracy w `docs/obrona/`;
  - tabela zgodności z wymaganiami uczelni bez stanów „w toku” i „do uzupełnienia”;
  - zielone CI;
  - wpis w dzienniku.

## Odpowiedzi autora (27 listopada 2026)
Autor przyjął wszystkie rekomendacje: pytania 1–14 i decyzje D1–D8 bez zmian.

| Pytanie | Odpowiedź |
|---|---|
| 1. Materiały z ICK | Bez materiałów z wykładu na razie, więc zestaw zastępczy: 10 heurystyk Nielsena, 8 złotych zasad Shneidermana, WCAG 2.2 AA, z dowodem dla każdej pozycji. Jeśli materiały się znajdą, zestawienie dostanie kolumnę z zasadami z wykładu. |
| 2. Skala i cele pomiarów | Cele z §10 bez zmian; Q5: 500 hulajnóg przez 30 min; Q6: 50 równoczesnych użytkowników, p95 poniżej 300 ms; raporty na bazie z 366 dni i 400 przejazdów na dobę: podgląd poniżej 3 s, migawka poniżej 45 s. |
| 3. Utrata łączności | Keepalive hulajnogi 15 s w konfiguracji symulatora i w kontrakcie MQTT jako zalecenie; pomiar zamkniętego gniazda i zerwania sieci (`SIGSTOP`). |
| 4. Przegląd bezpieczeństwa | STRIDE na pięciu granicach zaufania, aktualna edycja OWASP Top 10, deklaracje dostępu i maskowanie na każdym punkcie API, CSRF, pliki, wstrzyknięcia, sekrety w logach; bez skanerów spoza npm. |
| 5. Sesja operatora | Sprawdzenie unieważnienia przy każdym żądaniu i połączeniu Socket.IO, pamięć podręczna czyszczona przy unieważnieniu i dezaktywacji (ADR 0080); klient bez zmian. |
| 6. Broker MQTT | Koniec `allow_anonymous`: konto backendu, konta hulajnóg z ACL `%u` i hasłami z HMAC numeru, konto sterowania symulatorem, `pnpm infra:mqtt-users` (ADR 0078); TLS jako kierunek rozwoju. |
| 7. Limity i nagłówki | `@fastify/rate-limit`: 10 na minutę na adres dla logowania, kodów SMS i odświeżenia, 600 na minutę dla reszty, bez limitu dla webhooków i `/health`; nagłówki API; CSP z `frame-ancestors 'none'` w panelu i na stronie (ADR 0079). |
| 8. Development build | Pierwszy krok, symulator iOS; lista sprawdzeń z pytania; push zostaje na atrapie, iPhone opcjonalnie, Android poza projektem. |
| 9. Spis widoków | Widok = trasa, stan z osobnym układem, okno z procesem, wariant roli; tryb ciemny jako wariant; tabela ze skryptu z tras, około 30 zrzutów. |
| 10. Odłożone zmiany | W zakresie: punkt odczytu powiadomienia, `payment.updated`, „bieżąca sesja”, `statusReason` w zgłoszeniu, zlecający w `lastRun` i filtr „Zlecił”, ładunek komendy. Reszta jako dług świadomy w §11. |
| 11. Baza demonstracyjna | `pnpm demo:prepare` z bazą `hulajnogi_demo`, generatorem 90 dni, kontami w czterech rolach i klientem pokazowym; konfiguracje `demo-*` (ADR 0082). |
| 12. Forma obrony | Bez informacji o formie, więc scenariusz główny na 15 min z trzema ścieżkami, wersja na 5 min i plan awaryjny (zrzuty i nagranie z próby generalnej). Do zmiany, gdy autor pozna formę. |
| 13. Materiał do pracy | Materiał źródłowy w `docs/obrona/` (cele i mierniki, przegląd rynku, wzorce, przewodnik po kodzie z pytaniami kontrolnymi); tekst pracy pisze autor. |
| 14. Otwarte decyzje | Nazwę marki autor poda przed spisem widoków i zrzutami (krok 7); wartości w seedzie zostają deweloperskie z adnotacją w pracy; VAT 23% z adnotacją; demo na atrapie operatora płatności, Stripe testowy jednorazowo, jeśli autor założy konto. |
| D1–D8 | Bez zmian: kolejność przeglądy → decyzja o poprawkach → poprawki → dokumentacja; środowisko z buildu przy `NODE_ENV=development`; `tools/load` z autocannon, mqtt.js i Socket.IO; próg widoków zmaterializowanych 3 s i 45 s; zamrożenie zakresu; `pnpm.overrides` i przypięte obrazy; axe-core poza CI i test kontrastów tokenów w `packages/shared`; definicja „zrobione” z D8. |

## Decyzja autora o poprawkach (13 grudnia 2026)

Krok 5. Po przeglądach ([bezpieczeństwo](../obrona/bezpieczenstwo.md), [ICK](../obrona/ick.md)) autor zdecydował: **poprawiamy wszystkie ustalenia wysokie i średnie**. Z przeglądu bezpieczeństwa to S1–S16, z ICK U1–U18. Niskie (S17–S29, U19–U28) trafiają do [arc42 §11](../arc42/11-ryzyka-i-dlug-techniczny.md) według D1. Wyjątek: niskie, które naprawia ten sam mechanizm co poprawka średnia, wchodzą razem z nią i są oznaczone w tabeli.

| Grupa | Ustalenia | ADR | Migracja | Ponowny pomiar |
|---|---|---|---|---|
| 1. Infrastruktura lokalna, sekrety i rola bazy aplikacji | S1, S16 | [0083](../adr/0083-infrastruktura-lokalna-i-rola-bazy.md) | 0015 (rola `hulajnogi_app`, dziennik audytu tylko do dopisywania) | Q1, Q2 (spójność na nowej roli) |
| 2. Konfiguracja domyślnie zamknięta (`NODE_ENV`, SMS, push, API na `127.0.0.1`) i konta startowe | S3, S4, S13 | [0084](../adr/0084-konfiguracja-domyslnie-zamknieta.md) | | |
| 3. Broker MQTT z kontami i ACL, keepalive 15 s | S2, S21 (niskie, ten sam mechanizm) | [0078](../adr/0078-uwierzytelnianie-i-acl-brokera-mqtt.md) | | Q7, Q3, Q5 |
| 4. Atomowe limity prób | S5 | bez ADR (poprawka reguły) | 0015 (funkcje prób) | Q9 i wariant równoległy |
| 5. Limity żądań i nagłówki | S6, S7, S17 i S18 (niskie, ten sam mechanizm) | [0079](../adr/0079-limity-zadan-i-naglowki.md) | | Q6 (limit nie może zaniżyć wyniku) |
| 6. Sesja operatora przy każdym żądaniu i Socket.IO po unieważnieniu, dezaktywacji i blokadzie | S8 | [0080](../adr/0080-sesja-operatora-przy-kazdym-zadaniu.md) | | Q6 |
| 7. Maskowanie i położenie (REST i Socket.IO) | S9, S10, S11, S24 | bez ADR (zgodne z ADR 0068, 0073, 0076) | | |
| 8. Przydział ról | S12 | [0085](../adr/0085-przydzial-rol-w-granicach-uprawnien.md) | | |
| 9. Logi i dziennik zdarzeń bezpieczeństwa | S14, S15, S29 (niskie, ten sam mechanizm) | [0086](../adr/0086-dziennik-zdarzen-bezpieczenstwa-i-logi.md) | 0015 (nowe akcje w dzienniku) | |
| 10. Raporty ponad progiem D4 | `users`, `fleet_usage` (pomiar) | 0081 po profilowaniu (niżej) | według przyczyny | raporty |
| 11. Punkty REST ponad celem Q6 | pulpit, przejazdy w panelu, portfel, `nearby`, strefy (pomiar) | bez ADR (plany zapytań, indeksy) | według planów zapytań | Q6 |
| 12. Interfejs: kolory, kontrast, test tokenów | U1, U9, U25 (niskie, ten sam test) | [0087](../adr/0087-dostepnosc-i-uzytecznosc-interfejsu.md) | | `pnpm a11y:scan` |
| 13. Interfejs: przejazd i komendy | U2, U3, U4, U8 | 0087 | | |
| 14. Interfejs: niezapisane zmiany, sesja, błędy, tytuły, etykiety | U5, U6, U7, U16, U17, U23 i U26 (niskie, ten sam test kluczy) | 0087 | | |
| 15. Interfejs: sesja aplikacji, fokus, ARIA, cele, duży tekst, ruch, komunikaty, łączność | U10–U15, U18 | 0087 | | `pnpm a11y:scan`, symulator iOS |
| 16. Odłożone zmiany z pytania 10 | (lista w pytaniu 10) | bez ADR | według potrzeby | |

**Raporty ponad progiem (grupa 10).** Funkcje SQL raportu `users` dla okresu z pomiaru (26 listopada 2025 – 26 listopada 2026) i okresu porównawczego liczą się na bazie pomiarowej bez obciążenia w około 0,3 s łącznie (sprawdzone 13 grudnia 2026, `jit = off`). Podgląd w pomiarze trwał 7,5 s. `fleet_usage_by_scooter` liczy się w 0,47 s przy 3,1 s podglądu. Większość czasu leży więc poza samymi funkcjami: w API, w pracy core albo w obciążeniu tła. Najpierw profilowanie podglądu (czas zapytań w transakcji, praca core, serializacja). ADR 0081 (widoki zmaterializowane) piszemy tylko wtedy, gdy przyczyną okaże się baza pod obciążeniem. Przy przyczynie w kodzie poprawka idzie bez ADR, z ponownym pomiarem.

**Wynik grupy 10** (13 grudnia 2026): profil podglądu w migawce pokazał, że czas leży w trzech funkcjach SQL, a praca core zajmuje kilka milisekund. Wcześniejsze 0,3 s z psql było zaniżone, bo `count(*)` na wstawionej funkcji SQL pomija nieużyte kolumny. Przyczyną było sformułowanie zapytań, nie obciążenie, więc ADR 0081 nie powstaje. Migracja 0019 i zestawienie po modelach w core: `users` 7,5 → 0,5 s, `fleet_usage` 3,1 → 1,7 s; szczegóły w [dzienniku](../dziennik.md).

**Wynik grupy 11** (13 grudnia 2026): pod obciążeniem Q6 baza zużywała 8 rdzeni kontenera, a większa pula połączeń nie pomogła. Przyczyną były plany zapytań. Lista przejazdów w panelu brała 57% czasu bazy: żaden indeks nie pasował do sortowania listy, a licznik szedł po widoku z kilkunastoma złączeniami. Migracja 0020 i licznik z samej tabeli dały p95 115 ms przy 770 żądaniach/s (3/3). Przy okazji domyślne widoki czterech innych list spadły z 0,4–51 s do 0,15 s. Bez ADR, bez pamięci podręcznej pulpitu.

**Wynik grupy 12** (14 grudnia 2026): kolory interfejsu mają jedno źródło w `packages/shared/src/theme.ts` (kopia `tokens.json`) z testem kontrastu 28 par w obu trybach. Nowe tokeny `accentText` i `lineStrong` rozdzielają tekst akcji od tła przycisku i obramowanie pól od linii podziału. Pełny `pnpm a11y:scan`: `color-contrast` 654 → 0 elementów (panel 608 → 0, strona 8 → 0, aplikacja 38 → 0), trasy panelu bez naruszeń w trybie ciemnym 3 → 49. Wykres stanów floty i strefa zakazu na mapie nie polegają już tylko na kolorze (U25).

**Wynik grupy 13** (14 grudnia 2026):
- **Komendy panelu:** core odrzuca blokadę z panelu przy otwartym przejeździe albo rezerwacji. Mapa floty potwierdza „Zablokuj” i trzyma przyciski komend zajęte do odpowiedzi, a w przejeździe pokazuje powód i „Zakończ zdalnie”.
- **Odblokowanie:** aplikacja odblokowuje bez gestu („Odblokuj bez przesuwania” z arkuszem stawek, w wersji web suwak z klawiatury).
- **Zakończenie:** potwierdzenie z kosztem i strefą, a poza strefą od razu panel odmowy.
- **Pomoc w przejeździe:** wejście do Pomocy i zgłoszenia z podstawionym przejazdem.
- **Stary błąd:** przy teście wyszedł błąd z iteracji 1, `hasOpenRental` w `findState` był zawsze fałszywy (kolumny bez nazwy tabeli w podzapytaniu Drizzle). Poprawka ma test API.

**Wynik grupy 14** (14 grudnia 2026):
- **Niezapisane zmiany:** hak `useUnsavedChanges` z oknem różnic w formularzach zasobów, strefach, sekcjach treści i szablonach powiadomień; w aplikacji arkusz „Przerwać rejestrację?” na `/dane`.
- **Sesja panelu:** pasek 5 min przed końcem i okno przedłużenia hasłem i TOTP (`POST /admin/auth/reauth`, `staff.session_extended`, Socket.IO 1.9.0); po wygaśnięciu żądania czekają na ponowne zalogowanie, więc praca zostaje na ekranie.
- **Błędy:** podsumowanie błędów z fokusem na pierwszym polu, `aria-describedby` w oknach portfela i zwrotu, `ErrorBox` z „Spróbuj ponownie” w aplikacji, 44 brakujące tłumaczenia kodów.
- **Tytuły, język i etykiety:** tytuł każdej z 77 tras panelu, `lang="pl"` i tytuły 38 ekranów wersji web aplikacji, etykiety stanów na osi czasu przejazdu, nazwy dostępne zgodne z tekstem (sklepy, „Strefy”).
- **Testy kompletności** w nowym pakiecie testów `apps/web` (kody błędów w obu klientach, etykiety wartości, tytuły).

**Wynik grupy 15** (14 grudnia 2026):
- **Sesja aplikacji:** ekrany z sesją czekają na jej odtworzenie (`useSessionGate`), więc działają wprost z adresu i z łączy; `/witaj` przekierowuje zalogowanego.
- **Fokus i role:** szuflady panelu jako natywny `<dialog>`, pigułki formularza jako `radiogroup` ze strzałkami, stany puste poza tabelą; w aplikacji `aria-*` zamiast `accessibilityState`, zgoda z odnośnikami obok pola wyboru, nazwy wskaźników ładowania.
- **Cele i duży tekst:** cele 44 pt, `minHeight` zamiast stałych wysokości, przy dużym tekście przyciski i statystyki w kolumnie i przewijany arkusz przejazdu.
- **Komunikaty:** komunikaty zadań w tle w rogu panelu; w aplikacji ogłoszenia zmian stanu przejazdu i komunikatów stref dla VoiceOver i TalkBack.
- **Łączność:** „Rozłączono, ponawiam…” w panelu; w aplikacji pasek „Brak połączenia” z „Ponów” nad mapą i przejazdem, z wyłączeniem działań wymagających serwera.
- **W pobliżu i ruch:** lista wolnych hulajnóg na mapie i ograniczenie ruchu w kamerze, arkuszach i suwaku.
- **Przy sprawdzaniu** wyszły dwa błędy z grupy 14 (szablon `+html.tsx` bez skryptów, `/dane` bez przejścia po zapisie), oba poprawione; szczegóły w [dzienniku](../dziennik.md).

**Wynik grupy 16** (15 grudnia 2026):
- **Zrobione (pytanie 10, „w zakresie”):** odczyt powiadomienia (`POST /me/notifications/{id}/read`, zapis z push i baneru, „przeczytano” i filtr w „Wysłane”), `payment.updated` w pokoju `payments` (Socket.IO 1.10.0) z odświeżaniem listy i szczegółów płatności, „bieżąca sesja” na liście sesji operatorów, `statusReason` w szczegółach zgłoszenia, zlecający w katalogu raportów i filtr „Zlecił” w Historii, parametr komendy na liście komend. Migracja 0021.
- **Przy okazji:** okna eksportu, wydruku i korekty salda oddają fokus po zamknięciu (z grupy 15), filtr „Kod błędu” w Historii raportów ma opcje z błędów, które wystąpiły.
- **Poza projektem:** pozostałe pozycje jako dług świadomy w [arc42 §11](../arc42/11-ryzyka-i-dlug-techniczny.md).

**Usterka w trakcie przejazdu** (decyzja autora z 13 grudnia 2026): zgłoszenie pilnej usterki nie pozwala zakończyć przejazdu poza strefą parkowania. Reguła strefy zostaje bez zmian, a aplikacja radzi doprowadzić hulajnogę do strefy (plansza `mobile-przejazd-zglos`).

**ADR 0082** (baza demonstracyjna) zostaje przed scenariuszem w kroku 8, bo zależy od kont startowych z [ADR 0084](../adr/0084-konfiguracja-domyslnie-zamknieta.md).

**Krok 8, część pierwsza** (15 grudnia 2026, przed krokiem 7, bo nie zależy od nazwy marki):
- [ADR 0082](../adr/0082-baza-demonstracyjna.md);
- `pnpm demo:prepare` z bazą `hulajnogi_demo` (26 s, 18 231 przejazdów, 17 z 17 kontroli spójności);
- konfiguracje `demo-*`;
- szkic [scenariusza demo](../obrona/scenariusz-demo.md).

Zostaje próba generalna z pomiarem czasu i nagraniem planu awaryjnego.

**Kolejność w kroku 6.**
1. **Grupy 1–2:** fundament dla reszty i dla bazy demo, bo zmieniają rolę bazy i sposób uruchamiania.
2. **Grupy 3–9:** bezpieczeństwo.
3. **Grupy 10–11:** wydajność, z ponownymi pomiarami.
4. **Grupy 12–15:** interfejs, na makietach z `35-poprawki-jakosci`.
5. **Grupa 16:** odłożone zmiany.

Każda grupa to osobny commit z testami. Na końcu kroku: pełny `pnpm a11y:scan` i porównanie z przeglądem z 13 grudnia.

**Przegląd końcowy kroku 6** (15 grudnia 2026): pełny `pnpm a11y:scan` po grupach 12–16. Trasy panelu bez naruszeń 35 → 74 (tryb jasny) i 3 → 74 (ciemny) na 77, strona 6 z 6, naruszenia krytyczne 150 → 0 elementów, pola bez widocznego fokusu 4 → 0. Resztki U11–U13, które pokazał przegląd (tabele FAQ i wydruków, lista wyboru hulajnogi, nagłówki kolumn, fokus edytora dokumentu, „Zmień” w zgłoszeniu), poprawione od razu; pozostałe niskie pozycje w [arc42 §11](../arc42/11-ryzyka-i-dlug-techniczny.md). Szczegóły w [zestawieniu ICK](../obrona/ick.md#ponowny-przegląd-po-poprawkach-15-grudnia-2026). Duży tekst i ograniczenie ruchu sprawdzone w symulatorze iOS 15 grudnia ([ADR 0088](../adr/0088-duzy-tekst-i-liczba-mnoga-w-aplikacji-natywnej.md), [ICK](../obrona/ick.md#duży-tekst-i-ograniczenie-ruchu-w-symulatorze-ios-15-grudnia-2026)); przy tym poprawiony błąd liczby mnogiej w aplikacji na iOS.

## Kolejność kroków
1. Odpowiedzi autora (27 listopada 2026, wszystkie rekomendacje); materiały ICK opcjonalnie później.
2. Development build i poprawki aplikacji natywnej.
3. ADR 0077 (metoda testów), pakiet `tools/load`, baza z 366 dni, pomiary Q1–Q9 i raportów.
4. Przegląd bezpieczeństwa i przegląd ICK: lista ustaleń z wagą.
5. Decyzja autora o poprawkach (D1), makiety `35-poprawki-jakosci`, ADR 0078–0082 według odpowiedzi.
6. Poprawki bezpieczeństwa, ICK i odłożone zmiany z pytania 10, z testami. Ponowne pomiary scenariuszy, których poprawki dotyczą (limity, sesja, ACL).
7. Spis widoków ze zrzutami (po decyzji o nazwie marki).
8. `pnpm demo:prepare`, scenariusz demo, próba generalna z pomiarem czasu i nagraniem planu awaryjnego.
9. Dokumentacja końcowa, wymagania uczelni, `README.md` sprawdzone na czystym klonie, wypchnięcie i zielone CI.

## Poza zakresem (świadomie)
- Nowe procesy biznesowe i nowe tabele (D5).
- Wdrożenie na serwer publiczny, aplikacja na Androida, Stripe w trybie produkcyjnym.
- TLS i certyfikaty urządzeń na brokerze (opis w pracy).
- Testy penetracyjne przez osobę trzecią i skanery spoza npm.
- Testy interfejsu w CI (D7).
- Odłożone zmiany spoza pytania 10.

## Scenariusz demo (szkic do pytania 12)
1. **Przygotowanie (przed obroną):** `pnpm infra:up`, `pnpm demo:prepare`, API z MQTT, symulator, panel i aplikacja według `docs/obrona/scenariusz-demo.md`. Na mapie floty jeżdżą hulajnogi, a raporty mają 90 dni danych.
2. **Klient (4 min):**
   - rejestracja kodem SMS ze zgodą na regulamin;
   - doładowanie BLIK-iem na atrapie;
   - rezerwacja i odblokowanie (komenda MQTT z potwierdzeniem);
   - jazda przez strefę wolnej jazdy z ograniczeniem;
   - zakończenie w strefie parkowania;
   - paragon PDF.
3. **Dyspozytor (4 min):**
   - pulpit i mapa floty na żywo;
   - `control silent` na hulajnodze, czyli zgłoszenie automatyczne;
   - zdalne zakończenie;
   - zgłoszenie klienta ze zdjęciem i zadanie serwisowe z częścią z magazynu;
   - powrót do floty.
4. **Administrator (4 min):**
   - zmiana uprawnień roli na żywo: Dyspozytor traci dostęp do punktu, a panel ukrywa pozycję;
   - nowa wersja cennika;
   - zmiana treści na stronie z odświeżeniem;
   - zmiana szablonu wydruku w Wordzie i wydruk karty hulajnogi.
5. **Analityka (3 min):**
   - raport przychodów za październik z porównaniem;
   - eksport PDF i XLSX;
   - eksport listy z filtrami;
   - wpis w dzienniku audytu.
6. **Jakość (na pytania):**
   - wyniki pomiarów w §10;
   - odrzucenie fałszywej telemetrii przez broker (jeśli pytanie 6 = tak);
   - `429` po serii logowań;
   - spis widoków.

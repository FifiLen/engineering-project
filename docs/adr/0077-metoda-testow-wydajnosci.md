# ADR 0077: Metoda testów wydajności

- **Status:** zaakceptowana
- **Data:** 2026-11-27

## Kontekst

[arc42 §10](../arc42/10-wymagania-jakosciowe.md) ma scenariusze jakości Q1–Q9 z wartościami docelowymi „do potwierdzenia w testach”. Q1, Q2, Q8 i Q9 pokrywają testy bazy i API, ale scenariusze Q3–Q7 nie były nigdy mierzone. Raporty ([ADR 0071](0071-modul-raportow.md)) mierzyliśmy tylko na 90 dniach bez obciążenia, a próg widoków zmaterializowanych czeka na pomiar (D8 iteracji 8).

Odpowiedzi autora z 27 listopada 2026 ([plan iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md)):
- **Pytanie 2 (skala):**
  - Q5: 500 hulajnóg co 5 s przez 30 min;
  - Q6: 50 równoczesnych użytkowników, p95 poniżej 300 ms;
  - raporty na bazie z 366 dni i 400 przejazdach na dobę: podgląd poniżej 3 s, migawka poniżej 45 s.
- **Pytanie 3 (utrata łączności):** keepalive hulajnogi 15 s; pomiar zamkniętego gniazda i zerwania sieci.
- **D2 (środowisko):** komputer autora, API z buildu, `NODE_ENV=development`, 3 przebiegi i mediana.
- **D3 (narzędzia):** własny pakiet z autocannon, mqtt.js i klientem Socket.IO, flota z symulatora.
- **D4 (próg widoków zmaterializowanych):** podgląd raportu p95 poniżej 3 s, migawka zadania poniżej 45 s.

Sprawdzone 27 listopada 2026:
- **Komputer autora:** Apple M1 Pro (8 rdzeni), 32 GB, macOS 27.0.1, Node 24 (`.nvmrc`), Docker 28.5.1.
- **autocannon:**
  - najnowsze wydanie 9.0.0 z 6 listopada 2026, czyli starsze niż 3 dni (`minimumReleaseAge` w `pnpm-workspace.yaml`);
  - liczy percentyle z histogramu HDR;
  - przyjmuje listę żądań z własnymi nagłówkami.

  mqtt 5.16.1 i socket.io-client 4.8.4 są już w repozytorium.
- **Telemetria:**
  - API zbiera ją w buforze i zapisuje partią co `TELEMETRY_FLUSH_MS` (domyślnie 1000 ms) albo po zapełnieniu bufora;
  - wysyła `fleet.updates` z jednego okna ([kontrakt Socket.IO](../kontrakty/asyncapi-realtime.yaml));
  - odczyt niesie czas urządzenia `ts`, więc opóźnienie da się liczyć po stronie klienta bez zmian w API.
- **Symulator:**
  - przyjmuje `SIM_FLEET_SIZE` do 5000;
  - otwiera osobne połączenie MQTT na hulajnogę (ADR 0034) z domyślnym keepalive mqtt.js (60 s).

  Seed tworzy flotę o wielkości `SEED_FLEET_SIZE`, a API ignoruje telemetrię hulajnóg spoza bazy.
- **Tokeny:**
  - API podpisuje tokeny HS256 kluczem `JWT_SECRET` (`apps/api/src/auth/crypto/jwt.ts`) z identyfikatorem sesji `sid`;
  - testy API tworzą token operatora bez logowania (`staffToken`).

  Logowanie przez kod SMS nie nadaje się do 50 użytkowników, bo limit to 5 kodów na godzinę na numer.
- **Logi:** API loguje każde żądanie na poziomie `info` (Fastify, pino) i nie ma zmiennej poziomu logów.
- **Raporty:** `v_report_run_list` ma `started_at`, `finished_at` i `duration_ms` zadania eksportu.

## Rozważane opcje

Narzędzia:

1. **k6.** Dojrzałe narzędzie z raportami, ale to osobny program spoza npm (Go). Do MQTT i Socket.IO potrzebuje rozszerzeń, a skrypty w jego środowisku JS nie mogą użyć pakietów z repozytorium.
2. **Artillery.** Ma wtyczki do Socket.IO, ale ciągnie dużo zależności i własny format scenariuszy. MQTT obsługuje tylko przez wtyczki zewnętrzne.
3. **Własny pakiet `tools/load`** z autocannon do HTTP, mqtt.js i socket.io-client do opóźnień oraz z symulatorem jako flotą. Scenariusze to TypeScript z typami z `packages/shared`, a te same pakiety co w aplikacji. Mniej gotowych raportów: wynik składamy sami.

Konta do obciążenia:

1. **Logowanie przez API** (kod SMS z logu, TOTP operatora). Najwierniejsze, ale limity kodów i TOTP blokują 50 użytkowników.
2. **Tokeny podpisane kluczem z `.env` z prawdziwymi wierszami sesji w bazie.** Ta sama ścieżka co `staffToken` w testach. Strażnik dostępu działa tak samo, także po ADR 0080, bo sesja istnieje.

Opóźnienia:

1. **Pomiar w API** (nowe metryki, punkt `/metrics`). Dokładny, ale to nowy kod i nowy punkt do zabezpieczenia.
2. **Pomiar z zewnątrz** (czarna skrzynka): klient liczy czas od zdarzenia, które sam wywołał albo którego czas zna (`ts` odczytu), do odpowiedzi albo zdarzenia Socket.IO. Bez zmian w API; wynik obejmuje to, co widzi użytkownik.

## Decyzja

Opcja 3 dla narzędzi, opcja 2 dla kont i opcja 2 dla opóźnień.

### Pakiet `tools/load`

- **Pakiet:** nowy katalog `tools/*` w `pnpm-workspace.yaml`, pakiet `@hulajnogi/load` (prywatny, ESM, uruchamiany przez `tsx`).
- **Zależności:** autocannon 9.0.0, mqtt i socket.io-client w wersjach z repozytorium, `@hulajnogi/db` do przygotowania danych, `@hulajnogi/shared` do typów zdarzeń. Bez zależności w aplikacjach.
- **Polecenia:**
  - `pnpm load:prepare`: baza pomiarowa;
  - `pnpm load:run <scenariusz>`: jeden scenariusz;
  - `pnpm load:report`: zestawienie wyników.
- **Blokady:**
  - polecenia odmawiają przy `NODE_ENV=production`;
  - odmawiają, gdy nazwa bazy w `DATABASE_URL` nie kończy się na `_load`;
  - konta i sesje pomiarowe powstają tylko w takiej bazie.
- **Tokeny:**
  - `load:prepare` tworzy 50 klientów z saldem (wpis przez `sp_wallet_post`) i operatora z rolą Administrator;
  - każdemu tworzy wiersz `sessions` albo `staff_sessions`;
  - podpisuje tokeny HS256 kluczem `JWT_SECRET` z `.env` w formacie `JwtCodec` (`sub`, `typ`, `sid`);
  - tokeny odświeża co 10 min, bo token dostępu żyje 15 min.

### Baza i środowisko (D2)

- **Baza `hulajnogi_load`:**
  - `pnpm db:migrate`;
  - `SEED_FLEET_SIZE=500 SEED_SAMPLE_RENTALS=0 pnpm db:seed`;
  - `pnpm db:history --days 366 --rides-per-day 400 --seed 2026`;
  - konta z `load:prepare`.

  Jedna baza służy flocie do Q5 i raportom.
- **Uruchomienie:**
  - API z buildu (`node apps/api/dist/main.js`, jak `api-local`) z MQTT i kolejką zadań, `NODE_ENV=development` (atrapy płatności i silnika dokumentów zatrzymują start w produkcji);
  - nowa zmienna `LOG_LEVEL` (domyślnie `info`, w pomiarach `warn`), bo log każdego żądania na standardowe wyjście zniekształca czasy;
  - symulator z `SIM_FLEET_SIZE=500` i keepalive z pytania 3.
- **Infrastruktura:** Docker Compose; między przebiegami bez restartu bazy (pamięć podręczna rozgrzana), z restartem API.
- **Obciążenie i pomiar na tym samym komputerze:** to ograniczenie wyników. Każdy wynik zapisuje zajętość CPU i pamięć procesów API, symulatora i generatora obciążenia (`ps` co 5 s).

### Scenariusze

Każdy scenariusz ma 30 s rozgrzewki, która nie wchodzi do wyniku, i 3 przebiegi; wynik to mediana przebiegów. Percentyle z wszystkich próbek przebiegu.

| Nr | Obciążenie | Miara | Zaliczony, gdy |
|---|---|---|---|
| Q1 | 20 klientów naraz rezerwuje tę samą hulajnogę (`POST /reservations`), 50 powtórzeń na różnych hulajnogach | liczba udanych rezerwacji na hulajnogę, kody pozostałych odpowiedzi | zawsze dokładnie 1 sukces, reszta z kodem domeny (`SCOOTER_UNAVAILABLE`); brak `5xx` |
| Q2 | ten sam webhook atrapy operatora płatności wysłany 3 razy, 50 doładowań | saldo i wpisy księgi | saldo wzrosło dokładnie o kwotę doładowań |
| Q3 | 30 przejazdów kolejno: `POST /rentals` → `rental.updated` ze stanem `ACTIVE` w pokoju klienta, przy tle Q5 | czas od wysłania żądania do zdarzenia | p95 poniżej 2 s |
| Q4 | tło Q5; klient panelu w pokoju `fleet` | `odebranie fleet.updates − ts` odczytu | p95 poniżej 2 s |
| Q5 | 500 hulajnóg co 5 s przez 30 min | jak Q4 w oknach 5-minutowych, liczba wierszy telemetrii, pamięć API | p95 ostatniego okna najwyżej 20% ponad p95 pierwszego i poniżej 2 s; najwyżej 0,1% brakujących odczytów; pamięć API bez stałego wzrostu |
| Q6 | 50 wirtualnych użytkowników przez 3 min przy tle Q5: 70% klientów i 30% panelu (mieszanka poniżej) | czas odpowiedzi (autocannon) według punktu i łącznie | p95 łącznie i każdego punktu poniżej 300 ms; brak błędów `5xx` |
| Q7 | hulajnoga pomiarowa (osobny proces z mqtt.js, keepalive z pytania 3) w dwóch wariantach: zamknięcie gniazda i zatrzymanie procesu `SIGSTOP` (zerwanie bez zamknięcia) | czas od zdarzenia do `fleet.updates` z `online: false` | poniżej 30 s w obu wariantach |
| Q8 | 30 odblokowań hulajnogi w trybie `control silent` | czas od `POST /rentals` do `UNLOCK_FAILED`, opłaty | najwyżej 12 s (cel 10 s plus odpytywanie kolejki co 1 s, arc42 §11); zero opłat |
| Q9 | 6 błędnych kodów SMS dla jednego numeru | odpowiedzi | od piątej próby blokada (`OTP_ATTEMPTS_EXCEEDED`) |

Mieszanka Q6:
- **Klient:**
  - `GET /scooters/nearby` (30%);
  - `GET /rentals/current` (15%);
  - `GET /me/wallet` (10%);
  - `GET /zones` (10%);
  - `GET /content/mobile` z `If-None-Match` (5%).
- **Panel:**
  - `GET /admin/scooters` z filtrem i sortowaniem (10%);
  - `GET /admin/rentals` z filtrem okresu (10%);
  - `GET /admin/dashboard/summary` (5%);
  - `GET /admin/fleet/map` (5%).

Raporty i eksport (D4):
- **Podgląd:** każdy z 6 raportów za 30 i 366 dni, 10 wywołań kolejno. Zaliczony przy p95 podglądu poniżej 3 s.
- **Eksport:** PDF i XLSX każdego raportu za 366 dni. Miara: `duration_ms` z historii uruchomień i brak `REPORT_TIMEOUT`. Zaliczony, gdy migawka mieści się w 45 s.
- **Eksport list:** 4 eksporty naraz po 50 000 wierszy. Oczekiwane: 3 pliki i jedno `429 LIST_EXPORT_BUSY`; miara to czas, pamięć API i p95 Q6 w trakcie.
- **Próg D4:** jego przekroczenie przez którykolwiek raport otwiera ADR 0081 tylko dla tego raportu.

### Wyniki

- **Plik wyniku:** JSON na przebieg w `docs/obrona/pomiary/{rrrr-mm-dd}-{scenariusz}-{n}.json`, a w nim:
  - commit;
  - parametry;
  - środowisko (sprzęt, wersje Node, Dockera i obrazów);
  - próbki zagregowane (percentyle 50, 90, 95, 99, maksimum, liczba błędów);
  - zajętość procesów.
- **Zestawienie:** `pnpm load:report` składa `docs/obrona/pomiary/README.md`.
- **arc42 §10:** dostaje kolumny „Wynik”, „Metoda” i „Data” obok celu. Nieosiągnięty cel zostaje w tabeli z wynikiem i trafia do §11 z działaniem.

## Konsekwencje

Pozytywne:

- Q1–Q9 mają liczby z jednej, powtarzalnej metody i jeden format wyników; pomiar da się powtórzyć po każdej poprawce (D1, krok 6 planu).
- Brak zmian w API poza `LOG_LEVEL`. Pomiar z zewnątrz pokazuje opóźnienia widziane przez aplikację i panel, a nie tylko czas w procesie.
- Te same pakiety i typy co w aplikacji, bez programów spoza npm.

Negatywne i ryzyka:

- **Jeden komputer.** Generator obciążenia, symulator i API dzielą CPU, więc wyniki są zachowawcze i nie przenoszą się wprost na serwer (opis w pracy).
- **Tokeny poza logowaniem.** Tokeny podpisane w `load:prepare` pomijają logowanie, więc koszt logowania nie jest w pomiarze (logowanie nie jest w mieszance Q6). Blokada nazwy bazy chroni przed użyciem poza bazą pomiarową.
- **Czas `ts` z symulatora.** Opóźnienia Q4 i Q5 opierają się na zegarze symulatora; na jednym komputerze zegar jest wspólny, a przy prawdziwych urządzeniach trzeba by synchronizacji czasu.
- **Atrapy zamiast usług.** Q2 i Q3 idą na atrapie operatora płatności; opóźnienia Stripe nie są mierzone.
- **Dług w kodzie.** `tools/load` to kod poza testami CI. Scenariusze sprawdzają tylko, czy działają na bazie pomiarowej, bez testów jednostkowych.

## Powiązane

[ADR 0033](0033-telemetria-i-status-floty.md), [ADR 0034](0034-symulator-floty.md), [ADR 0035](0035-sesje-tokeny-i-straznik-uprawnien.md), [ADR 0037](0037-pg-boss-konfiguracja-i-zadania.md), [ADR 0071](0071-modul-raportow.md), [ADR 0073](0073-eksport-list-do-xlsx-i-csv.md), [ADR 0075](0075-dane-historyczne-do-demonstracji.md), [arc42 §10](../arc42/10-wymagania-jakosciowe.md), [plan iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md) (pytania 2–3, D2–D4)

# Dziennik prac

## Etap projektowy (listopad 2026)

**Co powstało**
- Architektura systemu i wybór stosu technologicznego (ADR 0001–0020).
- Kierunek wizualny: paleta, styl produktowy, design system, rendery hulajnogi.
- Makiety: aplikacja mobilna (ok. 40 ekranów, w tym tryb ciemny i stany awaryjne), panel operatora (11 ekranów), strona promocyjna (desktop i telefon).
- Mapa przepływów użytkownika, diagram architektury, maszyna stanów przejazdu i sześć diagramów sekwencji.
- Model danych: 24 tabele, schemat SQL sprawdzony na PostgreSQL 16 z PostGIS 3.4.
- Ikona aplikacji i ekran startowy.

**Zmiany względem pierwotnego planu**
- Pierwotna propozycja zakładała Vue i Nuxt na webie oraz współdzielenie kodu między klientami. Zrezygnowano z tego na rzecz Reacta po obu stronach i niezależnych klientów ([ADR 0004](adr/0004-niezalezni-klienci-wspolny-kontrakt.md)).
- Rozważano Capacitor zamiast React Native ([ADR 0005](adr/0005-react-native-expo.md)).
- Strona promocyjna i panel w jednym projekcie Next.js zamiast dwóch ([ADR 0006](adr/0006-jedna-aplikacja-nextjs.md)).

**Otwarte kwestie**
- Nazwa marki i wartości biznesowe w nawiasach kwadratowych (ceny, limity, wiek).
- Strona promocyjna traktowana jako pierwsza iteracja projektu graficznego.

## Iteracja 0: fundament (10 listopada 2026)

**Co powstało**
- Monorepo pnpm + Turborepo: `api` (NestJS 12, Fastify), `web` (Next.js 16), `mobile` (Expo SDK 58), `simulator` (mqtt.js), pakiety `shared` i `db`.
- Migracja `0001_init.sql` z całym modelem danych, własny migrator z sumami kontrolnymi i schemat Drizzle generowany z bazy ([ADR 0021](adr/0021-migracje-sql-schemat-drizzle-z-bazy.md)).
- Dane startowe Rybnika: obszar działania, 5 stref parkowania, strefa wolnej jazdy przy Rynku, 40 hulajnóg, konto operatora.
- Endpoint `GET /zones/lookup` i `GET /health`; błędy API w formacie `{ code, message, details }`.
- CI w GitHub Actions: lint, typy, migracje na czystej bazie, testy na `postgis/postgis:16-3.4`, build.
- ADR 0021–0024, README z instrukcją uruchomienia.

**Weryfikacja**
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build` bez cache: 21 testów, w tym 12 na prawdziwej bazie PostGIS 3.4.
- Scenariusz demo: punkt na Rynku (50.095541, 18.542034) zwraca strefy `S-01`, `P-01` i obszar działania, `canPark: true`; punkt poza miastem zwraca pustą listę.
- OSRM (profil rowerowy, wycinek woj. śląskiego): trasa dworzec PKP – Rynek ma 1,16 km.
- `pnpm dev`: API i `/docs`, strona i `/admin`, symulator połączony z Mosquitto, Expo (Metro) uruchamiają się jednym poleceniem.
- SeaweedFS: żądanie bez kluczy dostaje 403; zapis, odczyt i usunięcie obiektu z kluczami działają.

**Współrzędne miejsc (`pnpm db:places`, Nominatim)**

| Kod | Miejsce | Współrzędne | Wynik OSM |
|---|---|---|---|
| P-01, S-01 | Rynek | 50.095541, 18.542034 | Rynek, Śródmieście |
| P-02 | Dworzec PKP | 50.089104, 18.547972 | stacja kolejowa Rybnik, ul. Dworcowa |
| P-03 | Kampus | 50.098812, 18.539634 | ul. Rudzka 13 |
| P-04 | Focus | 50.094315, 18.543295 | Focus Park, ul. Bolesława Chrobrego 1 |
| P-05 | Plaza | 50.096177, 18.537543 | Rybnik Plaza, ul. Raciborska 16 |

Pierwsze zapytania trafiły źle w dwóch miejscach: dla dworca nie było wyniku, a „Plaza, Rybnik” wskazała plażę miejską nad Zalewem Rybnickim. Zapytania poprawiono na „Rybnik railway station” i „Rybnik Plaza”. Autor powinien jeszcze potwierdzić położenie stref na mapie.

**Zmiany względem planu**
- NestJS 12 zamiast 11 i ESM w całym repozytorium ([ADR 0022](adr/0022-nestjs-12-esm.md)); TypeScript 6.0, bo typescript-eslint nie obsługuje jeszcze wersji 7 ([ADR 0023](adr/0023-typescript-6.md)).
- MinIO zastąpione przez SeaweedFS: obrazy `minio/minio` i `minio/mc` zniknęły z Docker Huba ([ADR 0024](adr/0024-magazyn-plikow-seaweedfs.md)).
- Obraz OSRM z GitHub Container Registry (`ghcr.io/project-osrm/osrm-backend:v26.11.0-debian`); tagu `osrm/osrm-backend:v5.27.1` nie ma na Docker Hubie, a tamto repozytorium nie jest aktualizowane od 2021 r.
- Porty PostgreSQL i OSRM konfigurowalne w `.env` (`POSTGRES_PORT`, `OSRM_PORT`), a port aplikacji webowej zmienną `WEB_PORT`: na komputerze autora porty 5432 i 3000 zajmują inne projekty, a port 5000 Odbiornik AirPlay w macOS.
- `.env` jest teraz faktycznie wczytywany przez API, symulator, polecenia bazy, testy i `pnpm infra:*`; wcześniej działały tylko wartości domyślne.

**Dług techniczny**
- `drizzle-kit pull` przypisuje klasy operatorów (`uuid_ops`, `timestamptz_ops`) w indeksach wielokolumnowych niedeterministycznie, więc zwykłe porównanie wygenerowanego schematu z repozytorium nie nadaje się do CI. Różnica dotyczy tylko metadanych indeksów, nie zapytań.
- Aplikacja mobilna używa ESLint 9 (oznaczonego jako przestarzały), bo `eslint-plugin-react` z `eslint-config-expo` nie działa z ESLint 10. Reszta repozytorium używa ESLint 10.
- Wygenerowany `schema.ts` jest wyłączony z lintu (literały `maxValue` sekwencji przekraczają precyzję `number`).


## Dostosowanie do wymagań uczelni (16 listopada 2026)

**Co powstało**
- [Wymagania uczelni](wymagania-uczelni.md): 19 punktów, analiza zgodności, siedem pytań do prowadzącego i plan dostosowania przed iteracją 1.
- Makiety, design system, tokeny, rendery i ikona przeniesione z kanwy claude.ai do [`projekt/`](projekt/README.md); repozytorium jest teraz źródłem prawdy.
- ADR 0025–0031 (zaakceptowane): osobny projekt logiki `packages/core` z portami i adapterami, podział pracy między bazą a core (widoki `v_*`, funkcje `fn_*`, procedury `sp_*`), treści merytoryczne i grafiki sterowane z panelu (etykiety interfejsu w plikach tłumaczeń), role i uprawnienia operatorów, raporty PDF i XLSX, wydruki z szablonów DOCX, wspólny wzorzec widoku tabeli w panelu z kontraktem list w API i klasami tabel (pełny CRUD, wersje, polecenia domenowe, tylko do dopisywania).

**Weryfikacja**
- Analiza zgodna z kodem: migracja 0001 tworzy 24 tabele (plus partycję `telemetry_default`); surowy `pg` poza `packages/db` jest w `ZonesService` i `HealthController`.
- Biblioteki sprawdzone w rejestrze npm 16 listopada 2026: docxtemplater 3.71.1 (MIT, moduł inspekcji szablonu w wersji darmowej), intl-messageformat 12.1.5, ExcelJS 4.4.0 (ostatnie wydanie z października 2023 r., ryzyko opisane w ADR 0029). Gotenberg publikuje obrazy 9.x; konkretny tag wybieramy przy wprowadzeniu modułu.

**Zmiany względem planu**
- Pytania 1–7 rozstrzygnięte (odpowiedzi w [wymagania-uczelni.md](wymagania-uczelni.md)): stos, wspólny backend, Drizzle, ograniczone operacje na tabelach tylko do dopisywania i symulowana flota zaakceptowane.
- Punkt 17 w zakresie treści merytorycznych (pytanie 5). Pierwsza wersja ADR 0027 zakładała wszystkie teksty interfejsu w bazie; po odpowiedzi zawężono ją przed akceptacją. Etykiety zostają w plikach tłumaczeń, jak w arc42 §8.11.
- Typ `staff_role` zostanie zastąpiony tabelami ról i uprawnień w migracji 0002.

**Otwarte kwestie**
- Punkt 14: liczą się wszystkie widoki, także stany i tryb ciemny (pytanie 7); 53 makiety już są, zapas dadzą nowe ekrany panelu.
- Materiały z wykładu Interakcja Człowiek–Komputer do punktu 16.

## Migracja 0002: moduły panelu (16 listopada 2026)

**Co powstało**
- [`0002_admin_modules.sql`](../packages/db/migrations/0002_admin_modules.sql): 22 nowe tabele (role i uprawnienia, treści i media, raporty, szablony i wygenerowane wydruki, modele hulajnóg, zadania serwisowe i części, paragony), 13 widoków `v_*`, 6 funkcji `fn_*`, 6 procedur `sp_*` i wyzwalacz licznika zmian treści. Razem 46 tabel bez partycji telemetrii.
- Typ `staff_role` zastąpiony tabelami ról: migracja przypisuje dotychczasowym operatorom role Administrator, Dyspozytor i Serwisant, istniejące hulajnogi dostają model `BASE`.
- Kolumny `version` (blokada optymistyczna) i `updated_at` w tabelach edytowalnych z migracji 0001.
- Schemat Drizzle wygenerowany na nowo; widoki są w nim jako `pgView`.
- Dokumentacja [modelu danych](model-danych/README.md): obszary, dwa diagramy relacji, reguły bazy, opis widoków, funkcji i procedur oraz macierz operacji w panelu dla każdej z 46 tabel (wymaganie 12).

**Weryfikacja**
- Migracja sprawdzona najpierw na kopii bazy deweloperskiej (40 hulajnóg, administrator), potem wykonana na bazie deweloperskiej; `pnpm db:seed` działa po zmianach.
- 10 nowych testów na PostGIS: przeniesienie ról i modelu na danych w kształcie z 0001, liczba tabel, widoków, funkcji i procedur, kolejność stref w punkcie, wyszukiwanie najbliższych hulajnóg, wygaszanie rezerwacji, rozjazd i naprawa salda, anonimizacja konta, uprawnienia z ról, partycje telemetrii z przeniesieniem wierszy i długością trasy, wersje dokumentów, otwarte zadania serwisowe.
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build` przechodzi: 31 testów (16 bazy, 6 API, 7 shared, 2 symulatora).

**Zmiany względem planu**
- 46 tabel zamiast szacowanych w ADR 0026 ok. 38: doszły części zamienne (`spare_parts`, `service_task_parts`), pozycje paragonu (`receipt_items`), bloki treści i szablony powiadomień z ADR 0027.
- `pnpm db:pull` nie czytał `.env`, więc na komputerze autora łączył się z bazą innego projektu na porcie 5432 i kończył błędem bez komunikatu. `drizzle.config.ts` wczytuje teraz `.env` jak pozostałe polecenia bazy; filtr tabel pomija partycje `telemetry_*`.
- Po `db:pull` przywrócono klasy operatorów w trzech indeksach z migracji 0001 (`rentals_user_idx`, `rentals_scooter_idx`, `payments_user_idx`), zgodnie z uwagą o niedeterminizmie drizzle-kit.

**Dług techniczny**
- ADR 0026 przewiduje test, że przejścia wykonywane przez procedury (`sp_expire_reservations`) są dozwolone w maszynie stanów z `packages/core`. Test powstanie razem z `packages/core`.
- Katalog uprawnień jest na razie tylko w migracji; po wydzieleniu `packages/core` seed będzie go synchronizował z kodem (ADR 0028).
- `ZonesService` nadal ma własne zapytanie zamiast `fn_zones_at_point`; zmiana w refaktoryzacji dostępu do danych (punkt 4 planu dostosowania).

## Projekt logiki biznesowej `packages/core` (16 listopada 2026)

**Co powstało**
- `packages/core` według [ADR 0025](adr/0025-logika-biznesowa-packages-core.md): maszyna stanów przejazdu zgodna z diagramem w arc42 §6.1, reguły stref (jazda, parkowanie, limit prędkości), katalog i polityka uprawnień (w tym reguła ostatniego operatora zarządzającego rolami), błąd domeny `DomainError` z kodem dla API, port `ZoneRepository`. Pakiet nie ma zależności i kompiluje się bez typów Node.
- `packages/db`: repozytorium `DrizzleZoneRepository` (przez `fn_zones_at_point`), `checkDatabaseHealth`, typy `Transaction` i `DbExecutor` dla jednostki pracy.
- `apps/api`: `ZonesService` składa repozytorium z reguł core, `HealthController` korzysta z `packages/db`; pula `pg` nie jest już eksportowana z modułu bazy. Filtr wyjątków zamienia `DomainError` na odpowiedź `{ code, message, details }` (403 dla `FORBIDDEN`, 409 dla pozostałych).
- Reguły lintera: `packages/core` nie importuje NestJS, Drizzle, `pg`, `@hulajnogi/db` ani `node:*`; `apps/api/src` nie importuje `pg`.

**Weryfikacja**
- 13 testów jednostkowych core bez bazy; 4 nowe testy bazy łączące ją z core: katalog uprawnień w tabeli równy katalogowi w kodzie, typ `rental_state` i indeksy jednego otwartego przejazdu zgodne z maszyną stanów, każde przejście zapisane w `rental_events` (także przez `sp_expire_reservations`) dozwolone w core, repozytorium stref.
- Reguły lintera sprawdzone na próbnych plikach (import `drizzle-orm` i `node:fs` w core, `pg` w API są zgłaszane).
- Odpowiedź `GET /zones/lookup` bez zmian (testy API).
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build` przechodzi: 48 testów (13 core, 20 bazy, 6 API, 7 shared, 2 symulatora).

**Zmiany względem planu**
- Wycena przejazdu nie weszła do core: wzór (np. naliczanie za rozpoczętą minutę, czas przy utracie łączności) to otwarta decyzja biznesowa. Powstanie w iteracji płatności.
- Katalog pól wydruków (ADR 0030) powstanie razem z modułem wydruków.
- Katalog uprawnień zmienia się migracją z opisem uprawnienia; test pilnuje zgodności z kodem, więc osobna synchronizacja w seedzie nie jest potrzebna.

**Dług techniczny (rozwiązany)**
- Test zgodności przejść w procedurach z maszyną stanów i użycie `fn_zones_at_point` w API z wpisu o migracji 0002.

## Plan iteracji po wymaganiach uczelni (16 listopada 2026)

**Co powstało**
- [Plan iteracji](iteracje/README.md) 0–9 z kolumną wymagań uczelni dla każdej iteracji, tabelą modułów przekrojowych i rozszerzoną definicją „zrobione” (reguły w `packages/core`, etykiety w plikach tłumaczeń, nowe tabele w panelu, tabela zgodności).
- Iteracja 0 obejmuje teraz dostosowanie do wymagań (lista w [planie iteracji 0](iteracje/iteracja-00-fundament.md)).

**Zmiany względem planu**
- Dziesięć iteracji zamiast dziewięciu. Dawna iteracja 7 „Domknięcie klientów” rozdzielona na 7 „Treści i wydruki” i 8 „Raporty i domknięcie panelu”; „Jakość i obrona” to teraz iteracja 9 (odwołania w arc42 §10 i `docs/README.md` poprawione).
- Moduły przekrojowe powstają, gdy są pierwszy raz potrzebne: wzorzec widoku tabeli i pliki tłumaczeń w iteracji 1, role i uprawnienia oraz wersje regulaminu w iteracji 2, silnik dokumentów w iteracji 7.
- Iteracja 6 obejmuje proces serwisowy (zadania i części), a iteracja 5 wycenę w `packages/core` i paragony.

**Otwarte kwestie**
- Makiety nowych ekranów panelu: wzorzec widoku tabeli przed iteracją 1, role i uprawnienia przed iteracją 2.

## Makieta wzorca widoku tabeli (16 listopada 2026)

**Co powstało**
- Cztery plansze 1440×900 w [`projekt/ekrany/17-panel-wzorce/`](projekt/README.md#panel-operatora-wzorzec-widoku-tabeli) (HTML i PNG) według ADR 0031, na przykładzie zadań serwisowych: lista z filtrami, sortowaniem, zaznaczeniem i operacjami grupowymi; panel filtrów; formularz edycji z błędem pola i konfliktem wersji; stany listy (ładowanie, pusta, brak wyników, błąd).
- Spis ekranów w `projekt/README.md` (57 ekranów aplikacji i panelu).

**Weryfikacja**
- PNG wyrenderowane z HTML w Chrome bez interfejsu (1440×900, skala 1) i obejrzane; poprawiono zawijanie tekstu w wyszukiwarce i kartę części wychodzącą poza planszę w formularzu.
- Wartości z `tokens.json` i plansz `13-panel` (tabela, przyciski, pola z Cennika); dane przykładowe spójne między planszami (23 wyniki przy aktywnych filtrach, zadanie S-1042 na liście i w formularzu).

**Zmiany względem planu**
- Nawigacja boczna pogrupowana i rozszerzona o Serwis, Treści, Operatorzy i role, Raporty, Wydruki. Plansze `13-panel` mają jeszcze starą listę; przy implementacji obowiązuje nowa.
- Eksport list domyślnie do XLSX, CSV w menu (makieta Flota: tylko CSV).

**Otwarte kwestie**
- Makiety ról i uprawnień przed iteracją 2; treści, mediów, raportów i szablonów wydruków przed iteracjami 7 i 8.
- Pasek boczny mieści się w wysokości 900 px z niewielkim zapasem; przy kolejnych pozycjach trzeba będzie zwijać grupy.

## Repozytorium na GitHubie i pierwszy przebieg CI (16 listopada 2026)

**Co powstało**
- Repozytorium [FifiLen/engineering-project](https://github.com/FifiLen/engineering-project). Gałąź `iteracja-0-domkniecie` zastąpiła lokalny `main` (zawierała całą jego historię, więc nic nie zostało pominięte) i została wypchnięta jako `main`.

**Weryfikacja**
- Pierwszy przebieg `.github/workflows/ci.yml` dla commitu `bea96ab` ([przebieg 43861513114](https://github.com/FifiLen/engineering-project/actions/runs/43861513114)) zakończony sukcesem: instalacja z zamrożonym lockfile, lint, typy, migracje 0001–0002 na czystej bazie PostGIS 16-3.4, testy, build. `DATABASE_URL` jest ustawiona w zadaniu, więc testy bazy i API nie są pomijane.

**Zmiany względem planu**
- Iteracja 0 zakończona, łącznie z dostosowaniem do wymagań uczelni.
- Autor obejrzał strefy na mapie i potwierdził współrzędne z `packages/db/seed/rybnik-places.json` (Rynek, dworzec PKP, kampus, Focus Park, Rybnik Plaza). Przed iteracją 1 nie zostało nic otwartego.

## Iteracja 1: symulator, telemetria i wzorzec panelu (16 listopada 2026)

Plan i scenariusz demo: [iteracja 1](iteracje/iteracja-01-symulator-telemetria.md).

**Co powstało**
- Symulator ([ADR 0034](adr/0034-symulator-floty.md)): 40 wirtualnych hulajnóg, każda z własnym połączeniem MQTT, sesją trwałą i Last Will; telemetria co 5 s z przesunięciem fazy, bufor dosyłany po odzyskaniu łączności, komendy z potwierdzeniami i idempotencją po `commandId`, przejazdy pokazowe po trasach rowerowych z OSRM (30 na godzinę), stan zapisywany do pliku. Pozycje startowe z tego samego algorytmu co dane startowe bazy, obszar z pliku sprawdzonych współrzędnych.
- `packages/core`: status floty (`deriveFleetStatus`), szacowany zasięg, reguły zmian statusu hulajnogi z panelu, wycofanie zamiast usunięcia, archiwizacja modelu, reguły komend (odblokowanie tylko w serwisie, limit 10 s na potwierdzenie), przyjmowanie telemetrii (kolejność, przebieg bez szumu i skoków GPS), blokada optymistyczna; porty repozytoriów floty, modeli, telemetrii i komend.
- Migracja `0003_fleet_lists.sql`: `fn_low_battery_threshold`, `fn_fleet_status`, widoki `v_fleet_list` i `v_scooter_models`, indeksy po ostatnim sygnale i dla komend bez potwierdzenia. Baza: 46 tabel, 15 widoków, 8 funkcji, 6 procedur.
- `packages/db`: wspólny mechanizm list `runListQuery` (filtry z białej listy, wyszukiwanie, sortowanie z pustymi na końcu i stabilnym kluczem, stronicowanie, liczniki bez filtra własnego pola), repozytoria Drizzle, naruszenie unikalności jako `ALREADY_EXISTS` z nazwą pola, strefy jako GeoJSON.
- `packages/shared`: kontrakt list (`parseListQuery`, `toSearchParams`), definicje zasobów `scooters` i `scooter-models` ze schematami formularzy, zdarzenia Socket.IO, tłumacz etykiet na `intl-messageformat` ([ADR 0032](adr/0032-etykiety-w-plikach-tlumaczen.md)).
- API: moduły MQTT, Realtime (pokój `fleet`), Flota (listy, szczegóły, tworzenie, edycja z wersją, usuwanie jako wycofanie lub archiwizacja, komendy, mapa) i Telemetria (okno 1 s, jedna kolejka z łącznością, partycje 7 dni naprzód) ([ADR 0033](adr/0033-telemetria-i-status-floty.md)); `GET /zones` (GeoJSON), CORS dla panelu, `NOT_FOUND` jako 404.
- Panel: układ z nawigacją boczną, mapa floty na żywo (MapLibre, OpenFreeMap, warstwa stref, szybkie filtry, legenda, karta hulajnogi z komendami i ostatnimi komunikatami), wspólne komponenty listy (wyszukiwarka, szybkie filtry z licznikami, panel filtrów z liczbą wyników, etykiety aktywnych filtrów, sortowanie z `aria-sort`, stronicowanie, zaznaczanie i operacja grupowa z potwierdzeniem, cztery stany listy) i formularza (walidacja schematem Zod z API, błędy przy polach, konflikt wersji z różnicami, karta operacji nieodwracalnej); lista i formularz floty oraz modeli.
- Etykiety panelu i aplikacji mobilnej w plikach tłumaczeń; reguła `no-restricted-syntax` zakazuje tekstów w JSX w obu klientach.
- Kontrakt zdarzeń Socket.IO [`asyncapi-realtime.yaml`](kontrakty/asyncapi-realtime.yaml), ADR 0032–0034, arc42 §5.2, §6.3, §6.8, §8.7, §8.11, §11.

**Weryfikacja**
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build` przechodzi: 126 testów (38 core, 18 shared, 17 symulatora, 33 bazy, 20 API), żaden pominięty. Testy bazy porównują `fn_fleet_status` z regułą z core dla wszystkich kombinacji stanu, łączności i baterii; test API łączy klienta Socket.IO z działającym serwerem Fastify i sprawdza zdarzenia `fleet.updates` i `fleet.command`.
- Na żywo (API, symulator, Mosquitto, OSRM, panel w przeglądarce 1440×900): 40/40 hulajnóg online, telemetria w partycji `telemetry_20261116`, przebieg rośnie z przejazdami pokazowymi; komenda „Dzwonek” z karty na mapie potwierdzona w 10 ms; zatrzymanie symulatora daje 0 hulajnóg online, ponowne uruchomienie 40 w tych samych miejscach; konflikt wersji w formularzu z porównaniem pól; błąd walidacji wagi przy polu.
- Aplikacja mobilna: `expo lint`, `tsc` i paczki `expo export` dla web i iOS (Hermes) z nowym tłumaczem.
- Reguły lintera sprawdzone plikami próbnymi: tekst, literał, szablon i `title`/`accessibilityLabel` z literami są zgłaszane w panelu i aplikacji; szablony w `href` i `id` nie.

**Błędy znalezione w trakcie**
- Backend łączył się z brokerem w `onModuleInit` modułu MQTT, zanim moduł Telemetria zarejestrował obsługę tematów. Przy sesji trwałej broker od razu dosyłał zaległe statusy, które przepadały: wszystkie hulajnogi zostawały „offline”. Połączenie przeniesione do `onApplicationBootstrap`.
- Identyfikator klienta MQTT z numerem procesu nie wznawiał sesji po restarcie i zostawiał w brokerze osierocone sesje z kolejką wiadomości. Teraz stały `MQTT_CLIENT_ID`, a Mosquitto usuwa porzucone sesje po dobie.
- Zapis partii telemetrii czytał stan sprzed równoległej zmiany łączności i wysyłał do panelu status „offline” hulajnogi, która właśnie się połączyła. Status i telemetria idą teraz przez jedną kolejkę (wykryte testem API).
- Repozytoria przekazywały do `INSERT` cały obiekt wejściowy, więc nadmiarowe właściwości (np. `id` ze szczegółów) trafiały do zapytania. Teraz tylko pola z listy.
- MapLibre GL 6 ładuje wątek roboczy jako osobny moduł obok swojego pliku, a Turbopack go nie kopiuje. Skrypt `apps/web/scripts/maplibre-worker.mjs` kopiuje go do `public/` przed `dev` i `build`, a mapa wskazuje go przez `setWorkerUrl`.
- Pierwszy przebieg CI po wypchnięciu ([43900425849](https://github.com/FifiLen/engineering-project/actions/runs/43900425849)) nie przeszedł na kroku Build: `apps/web/public` zawiera tylko ignorowany plik wątku, więc w czystej kopii katalogu nie ma, a skrypt go nie tworzył. Po poprawce przebieg [43900838005](https://github.com/FifiLen/engineering-project/actions/runs/43900838005) dla commitu `30261a9` jest zielony (lint, typy, migracje 0001–0003 na czystej bazie, testy, build).

**Zmiany względem planu**
- Migracja 0003 została poprawiona przed publikacją (dodana kolumna `version` w `v_fleet_list` dla operacji grupowych); w bazie deweloperskiej cofnięta ręcznie i wykonana ponownie. Nigdzie poza tym komputerem nie była wykonana.
- Status floty liczony w dwóch miejscach (core i funkcja bazy) zamiast tylko w core, bo lista filtruje i liczy statusy w SQL ([ADR 0033](adr/0033-telemetria-i-status-floty.md)). Próg niskiej baterii to minimalna bateria do wypożyczenia z cennika, a nie osobna wartość.
- Do iteracji 3 przejazdy pokazowe symulatora nie zmieniają statusu w bazie (licznik „W użyciu” jest 0).
- Kontrakt zdarzeń Socket.IO powstał jako `asyncapi-realtime.yaml`, zgodnie z planem w `kontrakty/README.md`.

**Odstępstwa od makiet** (zgodnie z zasadą z CLAUDE.md)
- Nawigacja boczna pokazuje tylko gotowe ekrany (Mapa floty, Flota, Modele hulajnóg); dolny blok operatora zastępuje „Tryb deweloperski” do czasu logowania.
- Brak przycisku eksportu na liście (iteracja 8) i karty „Historia zmian” w formularzu (iteracja 2).
- Karta hulajnogi na mapie nie ma renderu hulajnogi: zdjęcie modelu to treść z biblioteki mediów (iteracja 7, ADR 0027). „Ostatni przejazd” pokazuje numer otwartego przejazdu (iteracja 3).
- Mapa używa stylu `positron` z OpenFreeMap zamiast stylu w palecie projektu (ADR 0017); własny styl razem z mapą w aplikacji (iteracja 3).
- Filtr strefy jest w panelu filtrów, a nie osobnym przyciskiem „Strefa: wszystkie”, jak we wzorcu z `17-panel-wzorce`.
- Modele hulajnóg nie mają makiety; ekrany zbudowane z wzorca widoku tabeli.

**Dług techniczny**
- Panel i API bez uwierzytelniania i dziennika audytu do iteracji 2.
- Partycje telemetrii zakłada proces API (start i co 6 h), a nie pg-boss; przejdzie do zadania cyklicznego w iteracji 3.
- Panel filtrów pokazuje liczniki wartości z listy przed zmianą filtrów, a nie dla wersji roboczej (liczba wszystkich wyników przycisku jest aktualna).
- Formularz porównuje przy konflikcie tylko pola zmienione przez drugą osobę względem wczytanej wersji.

## Plan i makiety iteracji 2: konta i dostęp (16 listopada 2026)

Plan: [iteracja 2](iteracje/iteracja-02-konta-dostep.md).

**Co powstało**
- Plan iteracji 2: zakres (migracja 0004, reguły kont i RBAC w `packages/core`, moduły `auth` i `staff-auth`, `@RequirePermission` na wszystkich punktach panelu, dziennik audytu, ekrany panelu i aplikacji, OpenAPI), rzeczy świadomie poza zakresem i trzy decyzje potwierdzone przez autora: kod SMS ma 6 cyfr, operator dostaje zaproszenie (pierwszego administratora tworzy polecenie w terminalu), minimalny wiek klienta pochodzi z cennika.
- 12 plansz panelu w [`projekt/ekrany/18-panel-dostep/`](projekt/README.md#panel-operatora-konta-i-dostęp): kod TOTP, konfiguracja TOTP, aktywacja z zaproszenia, lista i formularz operatora, lista ról, macierz uprawnień, dziennik audytu, szczegóły i blokada klienta, wersje dokumentów prawnych i edycja wersji roboczej.
- 3 plansze aplikacji w [`projekt/ekrany/19-mobile-dostep/`](projekt/README.md#aplikacja-konta-i-dostęp): ponowna akceptacja regulaminu, konto zablokowane, wyczerpane próby kodu SMS. Liczba ekranów w spisie: 72.

**Weryfikacja**
- PNG wyrenderowane z HTML w Chrome bez interfejsu (panel 1440×900, skala 1; aplikacja 390×844, skala 2) i obejrzane. Poprawione w trakcie: pozycja aktywna w nawigacji, zbyt ciasne kolumny dziennika audytu obok panelu bocznego, kolejność wpisów w historii klienta.
- Dane na planszach są spójne między sobą (np. Dyspozytor: 17 z 35 uprawnień i 4 operatorów na liście ról, w macierzy i w formularzu operatora; 3 120 + 722 = 3 842 klientów przy dokumentach).

**Zmiany względem planu**
- Makieta `flow-kod` ma już 6 pól kodu (4 wypełnione w trakcie wpisywania), zgodnie z design systemem, więc 6-cyfrowy kod nie jest odstępstwem.
- Z makiet wynikły zmiany zakresu migracji 0004: `content_page_versions.change_summary` („Najważniejsze zmiany” przy ponownej akceptacji) i `users.blocked_reason` jako kategoria widoczna dla klienta. Publikacja wersji dokumentu działa od razu; zrezygnowano z planowania daty publikacji i z porównania wersji akapit po akapicie.
- Dziennik audytu jest zakładką w „Operatorzy i role”, a dokumenty prawne pierwszą zakładką „Treści”, bez nowych pozycji w nawigacji z `17-panel-wzorce`.

## Iteracja 2: migracja 0004 (16 listopada 2026)

**Co powstało**
- [`0004_accounts_access.sql`](../packages/db/migrations/0004_accounts_access.sql): tabele `staff_sessions` i `staff_invitations`; w `staff` hasło opcjonalne do przyjęcia zaproszenia, potwierdzenie TOTP, ostatni użyty krok TOTP, licznik nieudanych logowań i blokada czasowa; w `users` data i powód blokady (typ `block_reason`); w `sessions` rodzina tokenów, następca i ostatnie użycie; `content_page_versions.change_summary`; indeksy dziennika audytu.
- Widoki `v_roles_overview`, `v_user_consents`, `v_audit_log`, rozszerzone `v_staff_overview` i `v_user_activity` (kolumny dopisane na końcu, `CREATE OR REPLACE VIEW`); funkcja `fn_user_pending_documents`; procedury `sp_revoke_user_sessions` i `sp_revoke_staff_sessions`.
- Strażnik ostatniego operatora z `roles.manage` w bazie: odroczone wyzwalacze ograniczeń wywołują `fn_check_role_manager` przy zatwierdzeniu transakcji. Reguła z ADR 0028 zostaje w core (czytelny błąd przed zapisem), a baza chroni przed dwiema równoległymi zmianami.
- Baza: 48 tabel, 18 widoków, 10 funkcji, 8 procedur. Schemat Drizzle zregenerowany (`pnpm db:pull`).

**Weryfikacja**
- `pnpm lint && pnpm typecheck && pnpm test`: 132 testy (38 core, 18 shared, 17 symulatora, 39 bazy, 20 API). Nowe testy bazy: strażnik ostatniego zarządzającego rolami (odebranie uprawnienia roli, dezaktywacja, usunięcie przypisania, przekazanie roli w jednej transakcji), zaproszenie i status operatora, rotacja i unieważnianie sesji, spójność blokady klienta, dokumenty do ponownej akceptacji po publikacji nowej wersji, liczniki ról i autor w dzienniku audytu.
- Migracja wykonana na bazie deweloperskiej (dane z iteracji 1 przeniesione bez zmian; sekret TOTP zapisany wcześniej traktowany jako potwierdzony).

**Błędy znalezione w trakcie**
- Pierwsza wersja strażnika sprawdzała tylko aktywnych operatorów, więc pozwalała dezaktywować ostatniego aktywnego administratora (wtedy aktywnych nie było). Teraz warunek dotyczy każdej bazy z co najmniej jednym kontem operatora. Wykryte testem przed wykonaniem migracji na bazie deweloperskiej.
- Sprzątanie w teście migracji usuwało role i konta operatorów dwoma osobnymi zapytaniami; po 0004 robi to w jednej transakcji.
- `drizzle-kit pull` znowu zamienił klasy operatorów w 11 istniejących indeksach; przywrócone, a w nowych indeksach wpisane klasy zgodne z typem kolumny (np. `audit_log_entity_idx`: `text_ops`, `uuid_ops`, `timestamptz_ops`).

**Zmiany względem planu**
- Funkcja `fn_user_missing_consents` z planu nazywa się `fn_user_pending_documents` i zwraca dokumenty do akceptacji z „najważniejszymi zmianami”, bo tego potrzebuje ekran aplikacji.
- Do planu doszedł strażnik ostatniego zarządzającego rolami w bazie (zasada „spójność pilnuje baza”).

## Iteracja 2: reguły kont i dostępu w `packages/core` (16 listopada 2026)

**Co powstało**
- `accounts/otp.ts`: numer telefonu w E.164 (9 cyfr bez prefiksu to numer polski), kod 6 cyfr ważny 5 min, 5 prób, odstęp 60 s między kodami i 5 kodów na numer na godzinę (`RATE_LIMITED` z czasem oczekiwania), ocena wpisanego kodu z informacją, czy próbę trzeba zapisać.
- `accounts/sessions.ts`: token dostępowy 15 min, odświeżający 30 dni (klient) albo 12 h i 7 dni po „Zapamiętaj to urządzenie” (operator); rotacja tokenu, unieważnienie całej rodziny przy ponownym użyciu zastąpionego tokenu, 10 s tolerancji na dwa równoległe odświeżenia.
- `accounts/staff-login.ts`: ten sam błąd dla nieistniejącego, nieaktywnego i zaproszonego konta, blokada na 15 min po 5 nieudanych próbach (hasło i TOTP razem), liczba pozostałych prób tylko przy kodzie TOTP, okno TOTP ±1 krok bez ponownego użycia kroku, wymagania hasła z ekranu aktywacji, zaproszenie ważne 72 h.
- `accounts/customers.ts`: następny ekran klienta po zalogowaniu (dane, zgody, blokada, mapa), wymagane zgody (regulamin, polityka, wiek), warunki wypożyczenia na iterację 3, zakończenie rejestracji, blokada i odblokowanie, akceptacja tylko obowiązującej wersji dokumentu.
- `accounts/legal-documents.ts`: edycja tylko wersji roboczej, jedna wersja robocza na dokument, kolejna wersja dokumentu ze zgodą wymaga „najważniejszych zmian”.
- `access/roles.ts`: usuwanie ról (systemowa i przypisana nie), uprawnienia tylko z katalogu, różnica uprawnień, zakaz zmiany własnych ról i dezaktywacji siebie, liczba zarządzających rolami po planowanej zmianie.
- `audit/audit.ts`: zmienione pola (przed i po) z pominięciem wersji, wartości haseł, sekretów, tokenów i skrótów zastąpione `[REDACTED]`, format akcji `obiekt.czynność`.

**Weryfikacja**
- `pnpm lint && pnpm typecheck && pnpm test`: 165 testów (71 core, w tym 33 nowe; 18 shared, 17 symulatora, 39 bazy, 20 API). Reguła lintera potwierdza, że core nie używa `node:*`: skróty, HMAC dla TOTP i losowanie kodów zostają w adapterach API.

**Błędy znalezione w trakcie**
- `fleet.test.ts` (iteracja 1) nie miał obsługi błędów puli, więc `DROP DATABASE ... WITH (FORCE)` w `afterAll` raz zgłosił nieobsłużony błąd zamykanego połączenia, choć wszystkie testy przeszły. Dodana obsługa jak w `db.test.ts`.

**Zmiany względem planu**
- Porty repozytoriów kont powstaną razem z repozytoriami w `packages/db`, żeby ich kształt wynikał z zapytań, a nie z założeń.
- Czas sesji operatora (12 h, 7 dni po zapamiętaniu urządzenia) i tolerancja równoległych odświeżeń to decyzje do ADR o sesjach, który powstanie z modułem `staff-auth`.

## Iteracja 2: repozytoria kont i dostępu w `packages/db` (16 listopada 2026)

**Co powstało**
- Porty w `packages/core/src/accounts/ports.ts`: kody SMS, sesje, klienci, zgody, operatorzy, zaproszenia, role, dokumenty, dziennik audytu. Repozytoria przyjmują bazę albo transakcję, więc zapis i wpis audytu będą jedną jednostką pracy w API.
- Repozytoria Drizzle: `DrizzleOtpRepository`, `DrizzleCustomerSessionRepository` i `DrizzleStaffSessionRepository` (wspólna klasa bazowa), `DrizzleCustomerRepository`, `DrizzleConsentRepository`, `DrizzleStaffRepository`, `DrizzleInvitationRepository`, `DrizzleRoleRepository`, `DrizzleAuditLogRepository`, `DrizzleLegalDocumentRepository`.
- Definicje zasobów panelu w `packages/shared/src/admin/access.ts` (`staff`, `roles`, `users`, `audit-log`) ze schematami Zod zaproszenia, edycji operatora, roli, klienta i blokady. Wspólny mechanizm list obsługuje pola tablicowe (`array: true`): filtr `roleIds` wybiera operatorów z którąkolwiek z ról (`&&`).
- `tokens.ts` (token 256 bitów, w bazie skrót SHA-256) i `inviteAdministrator`: polecenie `pnpm db:staff:create --email … --name …` zakłada konto z rolą Administrator albo wysyła nowe zaproszenie i wypisuje link aktywacji (`PANEL_URL`).
- Dane startowe: operatorzy deweloperscy z rolami Dyspozytor i Serwisant (hasło z `SEED_ADMIN_PASSWORD`, TOTP przy pierwszym logowaniu) oraz regulamin, polityka prywatności i zasady jazdy w wersji 1 z plików `packages/db/seed/documents/*.md`. Regulamin i polityka to treść deweloperska oznaczona komentarzem w pliku, nie tekst prawny.

**Weryfikacja**
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`: 173 testy (71 core, 18 shared, 17 symulatora, 47 bazy, 20 API). Nowe testy w `packages/db/src/accounts.test.ts` na osobnej bazie: kody SMS, konto na numer i blokada z wersją rekordu, rotacja sesji z wyścigiem dwóch rotacji, zgody i nowa wersja dokumentu, zaproszenie administratora, filtr ról na liście operatorów, macierz uprawnień z wersją, strażnik ostatniego zarządzającego jako `DomainError`, dziennik audytu bez sekretów.
- `pnpm db:seed` na bazie deweloperskiej: 3 operatorów z rolami, 3 dokumenty w wersji 1. `pnpm db:staff:create` dla aktywnego administratora odmawia (`STAFF_ALREADY_ACTIVATED`) bez zmian w bazie.

**Błędy znalezione w trakcie**
- Drizzle wstawia kolumnę do szablonu `sql` bez nazwy tabeli, więc w podzapytaniu `"id"` wskazywało kolumnę tabeli z podzapytania: liczba akceptacji wersji dokumentu wychodziła 0, a numer obowiązującej wersji na liście dokumentów był błędny. Odwołania do zapytania zewnętrznego mają teraz jawną nazwę tabeli; w kodzie z iteracji 1 takich podzapytań nie ma.
- Rotacja sesji najpierw tworzyła następcę, a potem unieważniała poprzednika: przy dwóch równoległych odświeżeniach zostawałby osierocony token. Teraz najpierw unieważnienie (wygrywa jedno żądanie), potem następca; przegrane żądanie dostaje `null`.
- Zapis macierzy uprawnień jako „usuń wszystko i wstaw” chwilowo odbierałby `roles.manage` roli Administrator i poza transakcją kończył się błędem strażnika. Teraz zapis różnicowy.
- Błąd strażnika przychodził z bazy owinięty w błąd zapytania Drizzle; `rethrowDatabaseRule` zamienia go na `DomainError('LAST_ROLE_MANAGER')`.
- Skrypt `db:staff:create` przekazywał `--` przed argumentami, przez co `parseArgs` traktował `--email` jako tekst. Usunięte.

**Zmiany względem planu**
- Dokumenty prawne nie mają definicji zasobu ze wspólnym mechanizmem list: trzy dokumenty po kilka wersji, bez potrzeby filtrów. Pełny moduł treści z listami: iteracja 7.

## Iteracja 2: uwierzytelnianie w API (16 listopada 2026)

**Co powstało**
- [ADR 0035](adr/0035-sesje-tokeny-i-straznik-uprawnien.md): token dostępowy JWT w nagłówku dla obu klientów; token odświeżający aplikacji w `expo-secure-store`, panelu w ciasteczku `httpOnly` `SameSite=Strict`; sesja panelu 12 h albo 7 dni z „Zapamiętaj to urządzenie” (TOTP przy każdym logowaniu); token drugiego kroku `staff_mfa` zamiast tabeli stanu; strażnik odrzucający punkty bez deklaracji dostępu; Socket.IO z tokenem w `auth.token`.
- Adaptery na `node:crypto`: JWT HS256, TOTP (RFC 6238, base32, adres `otpauth://`), AES-256-GCM dla sekretów TOTP, HMAC kodów SMS z kluczem serwera; argon2id dla haseł (`@node-rs/argon2` 2.2.2). `@fastify/cookie` 11.1.5. Obie wersje sprawdzone w rejestrze npm: wydane ponad 3 dni temu.
- Moduł `AuthModule` (globalny): `CustomerAuthService` i kontroler (kod SMS, sesje, `/me`, rejestracja, akceptacja nowych wersji dokumentów, profil, `GET /legal/{slug}`), `StaffAuthService` i kontroler (hasło, TOTP i jego konfiguracja, zaproszenia, odświeżanie i wylogowanie z ciasteczkiem, `/admin/auth/me`), `StaffPermissionsService` (10 s), `LoggingSmsGateway`, `AuthGuard` jako `APP_GUARD`.
- `@RequirePermission` na 13 punktach floty i modeli z iteracji 1 (odczyt `scooters.read`, zapis `scooters.write`, komendy `scooters.command`); `/health` i `/zones` publiczne. Bramka Socket.IO rozłącza klienta bez tokenu operatora, a `fleet.subscribe` zwraca potwierdzenie z kodem błędu.
- Kontrakt `packages/shared/src/auth.ts` (żądania i odpowiedzi logowania dla API, aplikacji i panelu); konfiguracja `JWT_SECRET`, `TOTP_ENCRYPTION_KEY` (w produkcji wymagane, w środowisku deweloperskim wartości stałe) i `PANEL_URL`.

**Weryfikacja**
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`: 192 testy (71 core, 18 shared, 17 symulatora, 47 bazy, 39 API). Nowe: `crypto.test.ts` (wektory testowe z RFC 6238, podrobiony i wygasły JWT, zmieniony szyfrogram) i `auth.e2e.test.ts` na prawdziwym Fastify i osobnej bazie: punkty publiczne i 401 bez tokenu, 403 z nazwą uprawnienia dla Dyspozytora, 401 dla dezaktywowanego operatora, token klienta w panelu, Socket.IO bez tokenu; kod SMS z limitem i `Retry-After`, błędny kod z liczbą prób, konto i ekran danych, kod jednorazowy, rejestracja (wiek, nieaktualna wersja dokumentu), rezygnacja ze zgody marketingowej, rotacja i wylogowanie; zaproszenie z terminala, słabe hasło, konfiguracja TOTP, ciasteczko `httpOnly`, ponownie użyty kod TOTP, odświeżanie z ciasteczka, wpisy w dzienniku audytu, blokada po 5 pomyłkach i ten sam błąd dla nieistniejącego konta.
- Testy floty z iteracji 1 działają z tokenem operatora (pomocnik `staffToken` podpisuje token kluczem aplikacji; cały przepływ logowania sprawdza osobny test).
- API nie było uruchomione na żywo w tej sesji: w katalogu działał serwer innej sesji, a dwa API na jednym brokerze dzielą `MQTT_CLIENT_ID`.

**Błędy znalezione w trakcie**
- Pusta wartość `JWT_SECRET=` z `.env.example` byłaby pustym napisem i zatrzymywała start (za krótki sekret); pusta wartość oznacza teraz brak zmiennej.
- Zmiana nazwy zaproszonego operatora podawała wersję rekordu o jeden za wysoką (hasło już ją podniosło).
- Pierwsza wersja sprawdzania akceptowanych wersji dokumentów źle wykrywała nieaktualną wersję; teraz każdy identyfikator musi być obowiązującą wersją dokumentu ze zgodą.
- Zmiana kontraktu `fleet.subscribe` (potwierdzenie) wymagała poprawki wywołania w panelu (wykryte przez `tsc` panelu).

**Zmiany względem planu**
- **Panel do czasu ekranu logowania nie działa z API**: wszystkie punkty `/admin` odpowiadają 401. Logowanie w panelu to kolejny krok iteracji.
- Klucz skrótów kodów SMS jest wyprowadzony z `JWT_SECRET` (bez osobnej zmiennej).
- Treść SMS-a jest w kodzie API do czasu szablonów powiadomień w iteracji 6 (ADR 0027).
- Zasoby panelu dla operatorów, ról, klientów, dziennika i dokumentów oraz dziennik audytu dla zapisów floty to następny krok API.

## Iteracja 2: zasoby panelu i dziennik audytu w API (16 listopada 2026)

**Co powstało**
- `AuditedTransaction`: zapis operatora i wpis w `audit_log` w jednej transakcji, autor z tokenu; reguły bazy (strażnik `LAST_ROLE_MANAGER`, unikalność) wracają jako błędy domeny także przy zatwierdzeniu transakcji. `EntityHistory` i punkty `GET …/{id}/history` dla hulajnóg, modeli, operatorów, ról, klientów i dokumentów (uprawnienie jak do odczytu rekordu).
- Zapisy floty z iteracji 1 z dziennikiem: `scooter.created`, `scooter.updated`, `scooter.status_changed`, `scooter.retired`, `scooter.command_sent`, `scooter_model.created/updated/archived/deleted`. Komenda trafia do MQTT dopiero po zatwierdzeniu transakcji z wpisem.
- `/admin/staff`: zaproszenie z rolami i linkiem aktywacji (`PANEL_URL`), zmiana danych i ról (bez własnych ról; zmiana e-maila wylogowuje), dezaktywacja (bez siebie) z wylogowaniem, ponowne zaproszenie, reset TOTP, wylogowanie wszędzie. Reguła ostatniego zarządzającego rolami sprawdzana w core na stanie po zmianie, a w razie wyścigu w bazie.
- `/admin/roles` z macierzą uprawnień i wersją rekordu, `/admin/permissions`, usuwanie roli (systemowej i przypisanej nie). Zmiana ról i uprawnień czyści pamięć podręczną uprawnień, więc działa od następnego żądania.
- `/admin/users`: lista i karta klienta ze zgodami i sesjami, zmiana danych, blokada z powodem (notatka tylko w dzienniku, wylogowanie ze wszystkich urządzeń), odblokowanie, wylogowanie.
- `/admin/audit-log`: lista z filtrami i licznikami, szczegóły wpisu.
- `/admin/legal-documents`: lista, dokument z wersjami i liczbą akceptacji, wersja robocza z treści obowiązującej, edycja, publikacja (od razu, z „najważniejszymi zmianami” dla dokumentu ze zgodą), usunięcie wersji roboczej.

**Weryfikacja**
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`: 201 testów (71 core, 18 shared, 17 symulatora, 47 bazy, 48 API). Nowy `access.e2e.test.ts` na prawdziwym Fastify i osobnej bazie: historia hulajnogi z autorem i polami, brak wpisu przy konflikcie wersji; zaproszenie z linkiem i filtrem ról, ponowne zaproszenie, zmiana ról z nazwami w dzienniku, zakaz zmiany własnych ról i dezaktywacji siebie, dezaktywacja odcinająca dostęp od razu; macierz uprawnień z wersją i nieznanym uprawnieniem, usuwanie roli systemowej, przypisanej i wolnej; `LAST_ROLE_MANAGER` przez macierz i przez dezaktywację jedynego administratora operatorem z samym `staff.manage`; blokada klienta z wylogowaniem, ekranem blokady w `/me` i notatką w dzienniku; nowa wersja regulaminu od wersji roboczej do ponownej akceptacji w aplikacji; 403 dziennika bez `audit.read`.

**Błędy znalezione w trakcie**
- Makiety i pierwsza wersja testu oznaczały role Dyspozytor i Serwisant jako systemowe, a migracja 0002 (wykonana w iteracji 0) oznacza tak tylko rolę Administrator. Test wykazał, że rolę Serwisant da się usunąć (gdy nikt jej nie ma), zgodnie z modelem danych. Poprawione makiety `dostep-role`, `dostep-operator-formularz` i `dostep-rola-uprawnienia` („rola startowa”) oraz test (`ROLE_SYSTEM` dla Administratora, `ROLE_IN_USE` dla przypisanej roli Serwisant).
- `diffForAudit` przyjmował tylko `Record<string, unknown>`, do którego nie pasują interfejsy rekordów; teraz przyjmuje dowolny obiekt.

**Zmiany względem planu**
- Link zaproszenia operatora zwraca API (pokazany raz w panelu), bo nie ma jeszcze wysyłki e-maili; w produkcji potrzebny będzie adapter poczty.
- Wersja robocza dokumentu nie ma blokady optymistycznej (tabela `content_page_versions` nie ma kolumny `version`); edycję wersji roboczej rozstrzyga ostatni zapis. Pełny moduł treści w iteracji 7.

## Iteracja 2: logowanie w panelu (16 listopada 2026)

**Co powstało**
- Trasy panelu w dwóch grupach: `app/admin/(panel)` (nawigacja, wymagana sesja) i `app/admin/(auth)` (`/admin/logowanie`, `/admin/aktywacja`); adresy ekranów z iteracji 1 bez zmian.
- `lib/api.ts`: token dostępowy tylko w pamięci karty, ciasteczko wysyłane wyłącznie do `/admin/auth/*`, przy 401 jedno wspólne odświeżenie i ponowienie żądania. `lib/session.tsx`: odtworzenie sesji z ciasteczka po przeładowaniu, odświeżenie minutę przed wygaśnięciem, przekierowanie do logowania z adresem powrotu (tylko w obrębie `/admin`), `can(uprawnienie)` dla komponentów.
- Ekrany według makiet: hasło (`13-panel/admin-logowanie`), kod TOTP z liczbą pozostałych prób i polską odmianą (`dostep-logowanie-totp`), konfiguracja TOTP z kodem QR (`qrcode` 1.5.4, wydane ponad 3 dni temu) i kluczem do skopiowania (`dostep-totp-konfiguracja`), aktywacja z zaproszenia z listą wymagań hasła (`dostep-aktywacja`). Pole kodu to jedno pole `one-time-code` pod 6 komórkami (wklejanie i autouzupełnianie działają).
- Nawigacja ukrywa ekrany bez uprawnienia; blok operatora (inicjały, imię, role, wylogowanie) zastąpił „Tryb deweloperski”. Lista bez `…write` nie ma przycisku dodawania ani zaznaczania, formularz jest tylko do odczytu, karta hulajnogi na mapie pokazuje komendy tylko z `scooters.command`, a zmianę statusu z `scooters.write`.
- Mapa floty łączy się z Socket.IO z tokenem (funkcja `auth`, więc ponowne połączenie bierze aktualny token) i po rozłączeniu przez serwer odświeża sesję.
- Etykiety ekranów logowania i komunikaty nowych kodów błędów w `messages/pl.json`.

**Weryfikacja**
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`: 201 testów, build panelu przechodzi.
- W przeglądarce (panel `localhost:3002`, API `localhost:3001`, 1440×900): `/admin/mapa` bez sesji przekierowuje do `/admin/logowanie?next=%2Fadmin%2Fmapa`; administrator z danych startowych loguje się hasłem, konfiguruje TOTP (kod QR, klucz) i wraca na mapę, która wczytuje 40 hulajnóg i dołącza do pokoju `fleet`; przeładowanie `/admin/flota` odtwarza sesję z ciasteczka; wylogowanie usuwa sesję, a wejście na `/admin/modele` znów prowadzi do logowania; złe hasło daje „Nieprawidłowy e-mail lub hasło”; Dyspozytor nie widzi „Nowy model” ani zaznaczania, a formularz modelu ma 9 z 9 pól zablokowanych, bez zapisu i usuwania.
- Po weryfikacji TOTP kont administratora i Dyspozytora w bazie deweloperskiej zostało zresetowane, a sesje operatorów unieważnione: przy pierwszym logowaniu autor konfiguruje własną aplikację uwierzytelniającą.

**Błędy znalezione w trakcie**
- Przy szerokości 1024 px kolumna boczna (560 px) i szerokie pole konfiguracji TOTP (520 px) nie mieściły się w oknie, a strona przewijała się w poziomie; kolumna boczna ma teraz `min(560px, 39vw)`, a formularz `max-width: 100%`.
- Znak marki był biały na białym tle ekranu logowania; `BrandMark` przyjmuje kolor (na ekranie logowania `currentColor`, bo zmienna CSS w atrybucie `stroke` nie działała).
- Serwer `next dev` innej sesji na porcie 3002 nie zauważył przeniesienia tras do grup i trzymał w `.next/dev/types` stare ścieżki, przez co lokalny `next build` nie przechodził kontroli typów. Za zgodą autora serwer został zatrzymany i uruchomiony ponownie (konfiguracja `web` z `.claude/launch.json`).

**Zmiany względem planu**
- Formularz bez uprawnienia do zapisu ma nadal tytuł „Edycja …” i przycisk „Anuluj”; tytuł dla trybu tylko do odczytu do poprawki razem z ekranami Operatorów i Ról.

## Iteracja 2: ekrany kont i dostępu w panelu (16 listopada 2026)

**Co powstało**
- Operatorzy (`/admin/operatorzy`): lista z szybkimi filtrami statusu, filtrem ról i TOTP; zaproszenie z rolami i linkiem aktywacji pokazanym raz; karta operatora (dane, role z liczbą uprawnień, sesje, wylogowanie wszędzie, reset TOTP, ponowne zaproszenie, historia, dezaktywacja). Własnych ról nie da się zmienić w formularzu.
- Role (`/admin/role`): lista z paskiem liczby uprawnień; edycja roli jako macierz uprawnień według modułów (opisy uprawnień z tabeli `permissions`, czyli treść z bazy), pole „wszystkie” z trybem częściowym, niezapisane zmiany obramowane i podsumowane przy przycisku, ostrzeżenie o natychmiastowym działaniu, operatorzy z rolą, usuwanie roli własnej bez operatorów.
- Użytkownicy (`/admin/klienci`): lista z saldem, statusem i powodem blokady; karta klienta (statystyki, zgody z wersjami dokumentów i informacją o nowszej wersji, dane, sesje, historia) i okno blokady z powodem widocznym dla klienta i notatką do dziennika; odblokowanie.
- Dziennik audytu (`/admin/dziennik`): lista z licznikami rodzajów obiektów i nazwami akcji z kodem; wpis z polami przed i po, danymi wpisu i odnośnikiem do obiektu.
- Treści (`/admin/tresci`): zakładka Dokumenty prawne z wersjami i liczbą akceptacji; edytor wersji roboczej (tytuł, „najważniejsze zmiany”, Markdown z podglądem), publikacja z potwierdzeniem, usunięcie wersji roboczej.
- Wspólne: karta „Historia zmian” (`HistoryCard`) w formularzach, także hulajnóg i modeli z iteracji 1; formularz bez uprawnienia do zapisu ma tytuł z nazwą rekordu i „Wróć do listy”; zakładki pod tytułem listy; okno potwierdzenia z polami; pozycje Treści, Użytkownicy i „Operatorzy i role” w nawigacji według uprawnień.

**Weryfikacja**
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`: 201 testów, build panelu przechodzi.
- W przeglądarce (1440×900, panel 3002, API 3001): lista operatorów; zaproszenie testowego operatora (link aktywacji, karta ze statusem „Zaproszony”, wpis w historii); macierz roli Dyspozytor (dodanie uprawnienia z podświetleniem i podsumowaniem, zapis, wersja i historia, cofnięcie zmiany); lista i karta testowego klienta ze zgodami, blokada z powodem i notatką (sesje wylogowane, pasek blokady, historia), wpis blokady w dzienniku z notatką; wersja robocza regulaminu z podglądem, publikacja bez „najważniejszych zmian” odrzucona przez API, usunięcie wersji roboczej; karta historii w formularzu hulajnogi.
- Dane testowe usunięte z bazy deweloperskiej (klient, zaproszony operator), uprawnienia roli Dyspozytor przywrócone, TOTP administratora zresetowane, sesje operatorów unieważnione. Wpisy dziennika audytu z weryfikacji zostały (tabela tylko do dopisywania).

**Błędy znalezione w trakcie**
- Akcje dziennika audytu były w pliku tłumaczeń kluczami z kropką (`staff.invited`), a tłumacz traktuje kropkę jako zagnieżdżenie: historia pokazywała kod zamiast nazwy. Klucze są teraz zagnieżdżone (`audit.actions.staff.invited`).
- Moduły uprawnień w bazie (`access`, `accounts`, `documents`, `operations`, …) mają inne nazwy niż zakładane w tłumaczeniach; tłumaczenia według tabeli `permissions`, kolejność jak w nawigacji.
- Odmiana „2 operatorów” poprawiona na „2 operatorzy”; etykiety pól imienia w formularzach operatora i klienta brały nagłówek kolumny („Operator”, „Użytkownik”) zamiast „Imię i nazwisko”.

**Odstępstwa od makiet** (zgodnie z zasadą z CLAUDE.md)
- Szczegóły wpisu dziennika audytu to osobna strona, a nie panel boczny na liście (`dostep-audyt`).
- Treści mają na razie tylko zakładkę Dokumenty prawne (pozostałe w iteracji 7); domyślnie wybrany jest pierwszy dokument alfabetycznie.
- Lista ról ma ostrzeżenie w kolorze bursztynowym zamiast informacyjnego.
- Błąd publikacji bez „najważniejszych zmian” jest komunikatem nad formularzem, bez zaznaczenia pola.
- Link zaproszenia ma adres z `PANEL_URL` API; przy panelu na porcie 3002 trzeba ustawić `PANEL_URL=http://localhost:3002` w `.env`.

## Iteracja 2: konto w aplikacji mobilnej (16 listopada 2026)

**Co powstało**
- Sesja klienta (ADR 0035): token dostępowy w pamięci, token odświeżający w `expo-secure-store` (58.0.3, wydany 11 listopada, dodany przez `expo install`; w wersji web `localStorage`, jak w przewodniku Expo dla SDK 58), jedno wspólne odświeżenie przy 401, odtworzenie sesji po uruchomieniu i bramka kierująca według `nextStep` z `/me` (dane, zgody, blokada, konto). Trasy zabezpieczone `Redirect`, bo `Stack.Protected` nie jest opisany w dokumentacji SDK 58.
- Ekrany według makiet: start (`flow-start`), numer telefonu z akceptacją regulaminu i polityki oraz odnośnikami do ich treści (`flow-telefon`), logowanie (`konto-logowanie`), kod SMS z 6 komórek z odliczaniem, liczbą prób i stanem wyczerpanych prób (`flow-kod`, `konto-kod-proby`), dane z wiekiem z cennika (`konto-dane`), zasady przed pierwszą jazdą z dokumentu `zasady-jazdy` w bazie (`konto-zasady`), ponowna akceptacja z „najważniejszymi zmianami” (`konto-nowa-wersja`), konto zablokowane z powodem (`konto-zablokowane`), pełna treść dokumentu i ekran konta jako zaślepka do iteracji 3.
- Wspólne komponenty (`src/components/ui.tsx`): pasek kroków, pole 60 px, pole kodu z jednym polem `oneTimeCode`, pole wyboru, przyciski, komunikat błędu; tokeny motywu uzupełnione o kolory błędów. Etykiety w `src/i18n/pl.json`.

**Weryfikacja**
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`: 201 testów; `expo lint` i `tsc` aplikacji czyste; `expo export` dla web (12 tras) i iOS (Hermes, 1280 modułów).
- W przeglądarce (wersja web, 390×844) z własną instancją API na porcie 3005 (bez MQTT, kod SMS w logu): rejestracja numerem z akceptacją dokumentów, błędny kod („Zostały 4 próby”), poprawny kod, ekran danych z wiekiem 18 z cennika, zasady z bazy, konto; przeładowanie odtwarza sesję; blokada konta (ustawiona w bazie) pokazuje ekran blokady z powodem, „Sprawdź ponownie” po odblokowaniu wraca do konta; tymczasowo opublikowana wersja 2 regulaminu prowadzi do ekranu ponownej akceptacji z „najważniejszymi zmianami”, pełną treścią i akceptacją; wylogowanie; 5 błędnych kodów daje stan „Wykorzystano 5 prób”.
- Po weryfikacji: klient testowy, jego kody i sesje usunięte, wersja 2 regulaminu usunięta, wersja 1 znów obowiązuje; serwery podglądu zatrzymane.

**Błędy znalezione w trakcie**
- Plik typów tras Expo Router (`.expo/types/router.d.ts`) był z 10 listopada i nie znał nowych ekranów; odświeża go `expo start` (nie `expo export`).
- Na webie pole tekstowe dostawało ramkę fokusu przeglądarki obok własnego obramowania; wyłączona.
- Numer na ekranie blokady był formatowany jako „+48500 ••• 456”; teraz „+48 500 ••• 456”, a na koncie z odstępami.
- Przycisk „Wyślij nowy kod” po wyczerpaniu prób był nieaktywny bez wyjaśnienia (odstęp 60 s); pod przyciskiem jest teraz odliczanie, a potem liczba kodów, które można jeszcze wysłać (ta poprawka sprawdzona typami i lintem, bez ponownego przejścia w przeglądarce).
- Zmiana `api.ts` przy przeładowaniu na gorąco odtworzyła moduł sesji z nowym kontekstem React („useSession poza SessionProvider”); dotyczy tylko trybu deweloperskiego, pełne przeładowanie działa.

**Odstępstwa od makiet** (zgodnie z zasadą z CLAUDE.md)
- Ekran startowy bez renderu hulajnogi (zdjęcie z biblioteki mediów, iteracja 7), zasady jazdy z numerami zamiast ikon (aplikacja nie ma jeszcze biblioteki ikon), odznaka nowej wersji ze znakiem „§”.
- Brak „Użyj adresu e-mail” i „Zaloguj się adresem e-mail” (ADR 0019); dane kontaktowe pomocy na ekranie blokady jako wartości w nawiasach do czasu bloków treści (iteracja 7).
- Ekran po zalogowaniu to zaślepka z wylogowaniem; mapa w iteracji 3.

## Iteracja 2: domknięcie (16 listopada 2026)

Plan i scenariusz demo: [iteracja 2](iteracje/iteracja-02-konta-dostep.md). Przebieg prac opisują wpisy od „Plan i makiety iteracji 2” powyżej.

**Co powstało przy domknięciu**
- Kontrakt [`openapi.json`](kontrakty/openapi.json) (50 ścieżek) generowany z kontrolerów: `pnpm api:openapi` zapisuje plik w stałej kolejności kluczy, a test API porównuje go z kodem, więc zmiana punktu bez aktualizacji kontraktu jest widoczna w CI. `/docs` korzysta z tego samego dokumentu.
- arc42: §6.7 diagramy logowania klienta (kod SMS, rejestracja, rotacja tokenu) i operatora (hasło, TOTP, ciasteczko, uprawnienia, Socket.IO), §5.2 moduły Uwierzytelnianie, Konta i Dostęp, §8.1 uwierzytelnianie i autoryzacja, §11 ryzyka (brak dostawcy SMS i poczty, pamięć podręczna uprawnień w jednej instancji).
- [Wymagania uczelni](wymagania-uczelni.md): 10 i 11 spełnione, 12, 13, 14 i 17 zaktualizowane o iterację 2.
- Scenariusz demo w 9 krokach (logowanie z TOTP, zaproszenie, zmiana uprawnień na żywo, ostatni administrator, rejestracja w aplikacji, blokada, nowa wersja regulaminu, historia zmian i dziennik).

**Weryfikacja**
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`: 202 testy (71 core, 18 shared, 17 symulatora, 47 bazy, 49 API).

**Dług techniczny po iteracji 2**
- Bramka SMS i wysyłka zaproszeń tylko w wersji deweloperskiej (log API, link w panelu); dostawcy produkcyjni za adapterami.
- Treść SMS-a w kodzie API do czasu szablonów powiadomień (iteracja 6); dane kontaktowe pomocy i render na ekranie startowym do czasu modułu treści (iteracja 7).
- Uprawnienia w panelu odświeżają się z nową sesją (przeładowanie strony albo odświeżenie tokenu co 15 min); API stosuje zmianę od następnego żądania.
- Wersja robocza dokumentu bez blokady optymistycznej; szczegóły wpisu dziennika audytu na osobnej stronie zamiast panelu bocznego z makiety.
- Czyszczenie przeterminowanych kodów SMS i sesji zadaniem pg-boss: iteracja 3.
- Iteracja nie jest jeszcze wypchnięta; CI do potwierdzenia.


## Iteracja 2: niestabilne testy API w CI (16 listopada 2026)

Pierwsze dwa przebiegi CI po wypchnięciu iteracji 2 padły w kroku „Testy” (`apps/api`), choć wszystkie asercje przechodziły. Błąd dało się odtworzyć lokalnie mniej więcej w co trzecim przebiegu `pnpm test` na czystej bazie, z równoległymi testami bazy i API, czyli w warunkach CI.

**Przyczyna**
- Vitest zgłaszał nieobsłużony błąd `57P01 terminating connection due to administrator command` z `app.e2e.test.ts`.
- `pool.end()` z `pg` kończy się, zanim serwer zamknie połączenie, a sprzątanie testu od razu wykonuje `DROP DATABASE … WITH (FORCE)`. Serwer kończy wtedy ten backend i wysyła komunikat FATAL.
- Pula API nie miała nasłuchu zdarzenia `error`, a `EventEmitter` bez nasłuchu rzuca wyjątek. W produkcji to samo wywróciłoby proces API przy restarcie bazy.

**Poprawka**
- `createPool` w `packages/db` zawsze rejestruje obsługę błędów bezczynnych połączeń. API zapisuje je w logu jako ostrzeżenie (`Database`), a pula wraca do pracy z nowymi połączeniami.
- Pula pomocnicza w `fleet.e2e.test.ts` dostała ten sam nasłuch co testy uwierzytelniania i dostępu.

**Weryfikacja**
- `pnpm lint`, `pnpm typecheck` oraz 8 kolejnych przebiegów `pnpm test` na świeżo zmigrowanej bazie bez błędów.
- CI w GitHub Actions zielone dla commitu `63fb0bf` ([przebieg 43947452900](https://github.com/FifiLen/engineering-project/actions/runs/43947452900)); iteracja 2 zamknięta.

## Plan iteracji 3: wypożyczenie (16 listopada 2026)

Plan: [iteracja 3](iteracje/iteracja-03-wypozyczenie.md). Etap planowania, bez kodu i bez makiet.

**Co powstało**
- Plan iteracji 3: cel i granice z iteracjami 4 (strefy tylko do odczytu z danych startowych), 5 (portfel i obciążenie) i 6 (utrata łączności, zgłoszenia, push); zakres z migracją 0005, regułami przejazdu w `packages/core`, pg-boss, kontraktami MQTT i Socket.IO, przejazdami w panelu oraz mapą, przejazdem, profilem, historią, ustawieniami i usunięciem konta w aplikacji; kolejność kroków i scenariusz demo w 10 krokach.
- Lista 12 brakujących makiet (10 aplikacji, 2 panelu), m.in. akcja „Zarezerwuj” na karcie hulajnogi, wpisanie numeru hulajnogi, nieudane odblokowanie, kończenie przejazdu z oczekiwaniem na blokadę, szczegóły przejazdu i zdalne zakończenie w panelu.
- Lista ADR-ów do napisania: 0036 proces wypożyczenia w API, 0037 konfiguracja i zadania pg-boss, 0038 wygasanie komend MQTT, 0039 symulator w trakcie przejazdu klienta, 0040 mapa, lokalizacja i aparat w aplikacji, 0041 kod QR hulajnogi; warunkowo wycena przejazdu i zdjęcia parkowania w SeaweedFS.
- 10 pytań o wartości biznesowe (czas rezerwacji, minimalne saldo, ceny i zaokrąglanie, próg baterii, naliczanie przy utracie łączności, parkowanie poza strefą, saldo przy usunięciu konta, skutki zdalnego zakończenia, promień wyszukiwania, retencja) i 8 decyzji zakresu z rekomendacją (D1–D8).
- Dług z iteracji 2 w zakresie: czyszczenie kodów SMS i sesji zadaniem pg-boss (nowa procedura `sp_purge_expired_sessions`), profil, ustawienia i usunięcie konta w aplikacji razem z nawigacją.

**Wnioski z przeglądu kodu, migracji i makiet**
- Rejestracja nie zakłada wiersza w `wallets`, więc profil i reguła minimalnego salda nie mają portfela. Plan: portfel przy rejestracji i uzupełnienie w migracji 0005.
- Komendy MQTT nie wygasają. Przy sesji trwałej i QoS 1 komenda `unlock`, która przekroczyła 10 s (`UNLOCK_FAILED`), dotrze do hulajnogi po jej powrocie online i odblokuje ją bez przejazdu (ADR 0038, kontrakt 1.1.0).
- `sp_expire_reservations` zwraca tylko liczbę wygaszonych rezerwacji, a aplikacja i panel potrzebują identyfikatorów do zdarzeń; nie ma też procedury czyszczenia sesji.
- Makiety nie mają przycisku rezerwacji: `produkt-mapa` ma tylko „Skanuj i jedź”, a `produkt-hulajnoga` ma suwak odblokowania.
- Natywny MapLibre ([ADR 0005](adr/0005-react-native-expo.md), [ADR 0017](adr/0017-uslugi-mapowe.md)) wymaga development build zamiast Expo Go, a wersja web aplikacji potrzebuje MapLibre GL JS (ADR 0040).
- Zdjęcie parkowania (arc42 §6.4) wymagałoby pierwszego użycia SeaweedFS i aparatu, którego nie ma w symulatorze iOS ani w wersji web; rekomendacja: iteracja 6 (D2).
- Próg baterii jest niespójny między seedem (15%), makietą `admin-hulajnoga` (20%) i symulatorem (odmowa poniżej 5%); pytanie do autora.
- Symulator nie ma sposobu na rozłączenie wybranej hulajnogi, potrzebnego w demo nieudanego odblokowania; dopisane do zakresu.

**Do zrobienia przed implementacją**
- Odpowiedzi autora na pytania i decyzje z planu; makiety brakujących stanów; ADR-y 0036–0041.

## Iteracja 3: wypożyczenie (16 listopada 2026)

Plan: [iteracja 3](iteracje/iteracja-03-wypozyczenie.md). Autor przyjął rekomendacje D1–D8 i domyślne odpowiedzi na pytania 1–10 ([odpowiedzi](iteracje/iteracja-03-wypozyczenie.md#odpowiedzi-autora-16-listopada-2026)), a potem ADR 0036–0042.

**Decyzje i makiety**
- Odpowiedzi autora w planie iteracji; wycena przeszła z iteracji 5 do 3 ([plan iteracji](iteracje/README.md)).
- 16 nowych plansz: 13 w [`20-mobile-wypozyczenie`](projekt/README.md#aplikacja-wypożyczenie-iteracja-3) (w tym dodatkowa „rezerwacja anulowana”) i 3 w `21-panel-przejazdy`; ustalenia z plansz są w spisie makiet. Otwarta sprawa z plansz: zmiana numeru telefonu klienta (dziś ukryta, odesłanie do pomocy).
- ADR [0036](adr/0036-proces-wypozyczenia-w-api.md) proces wypożyczenia, [0037](adr/0037-pg-boss-konfiguracja-i-zadania.md) pg-boss, [0038](adr/0038-wygasanie-komend-mqtt.md) wygasanie komend, [0039](adr/0039-symulator-w-trakcie-przejazdu.md) symulator w przejeździe, [0040](adr/0040-mapa-lokalizacja-aparat-w-aplikacji.md) mapa, lokalizacja i aparat, [0041](adr/0041-kod-qr-hulajnogi.md) kod QR, [0042](adr/0042-wycena-przejazdu.md) wycena.

**Baza (migracja 0005)**
- Nowe zdarzenia osi czasu, termin ważności i powód odmowy komendy, indeks jednej komendy w toku na przejazd, portfel zakładany wyzwalaczem (i uzupełniony dla istniejących klientów), preferencje powiadomień, saldo różne od 0 blokujące `sp_anonymize_user`.
- Widoki `v_rental_timeline`, `v_user_rental_history`, `v_user_ride_stats`, rozszerzony `v_rental_details` (czas od odblokowania, flaga problemu, komenda w toku), funkcja `fn_rental_route`, procedura `sp_purge_expired_sessions`. Po migracji: 48 tabel, 21 widoków, 11 funkcji, 9 procedur.
- Nowe wartości typu `rental_event_type` w tej samej transakcji co widoki: widoki porównują `type::text`, bo PostgreSQL nie pozwala użyć nowej wartości wyliczenia przed zatwierdzeniem.
- Dane startowe: 12 przykładowych zakończonych przejazdów trzech klientów deweloperskich (`SEED_SAMPLE_RENTALS`), z osią czasu, komendami i kwotą z wyceny w core.

**Logika (`packages/core`)**
- Maszyna stanów: nowe akcje `CANCEL_RESERVATION`, `ABORT_END`, `ABORT_END_PAUSED`, `END_REMOTELY`.
- Reguły rezerwacji, startu (z idempotencją przez otwarty przejazd), pauzy, wznowienia, zakończenia w strefie parkowania, zdalnego zakończenia z powodem, wyniku komendy przejazdu (z kompensacyjną blokadą po spóźnionym odblokowaniu), dzwonka i usunięcia konta.
- Liczniki z osi czasu i wycena (każda rozpoczęta minuta jazdy i pauzy, co najmniej minuta jazdy, koniec naliczania przy żądaniu zakończenia).

**API**
- Moduł Wypożyczenia: mapa, hulajnoga po numerze, dzwonek, rezerwacja i anulowanie, start, pauza, wznowienie, zakończenie, bieżący przejazd, historia, profil, preferencje, `DELETE /me`; panel: lista, szczegóły z osią czasu i trasą, zdalne zakończenie z dziennikiem audytu.
- pg-boss 12.38.2 (wydany 10 listopada) w schemacie `pgboss`: zadania planowane w transakcji przez adapter `fromDrizzle` wbudowany w pg-boss (zamiast własnego adaptera z ADR 0037, który tylko powtarzałby tę funkcję), harmonogramy w UTC; liczniki `setInterval` limitu komend i partycji usunięte.
- Komendy panelu też mają `expiresAt` i zadanie limitu. Socket.IO: klient łączy się tokenem klienta i trafia do `user:{id}`, panel do pokoju `rentals`.
- Kontrakty: MQTT 1.1.0, Socket.IO 1.1.0, OpenAPI 0.3.0.

**Symulator**
- Komendy po `expiresAt` odrzucane z powodem `EXPIRED`; po odblokowaniu hulajnoga jedzie trasą z OSRM do innej strefy parkowania niż ta, w której stoi, i czeka odblokowana; przejazdy pokazowe domyślnie wyłączone; plik sterujący i polecenie `control` (`offline`, `silent`, `online`).

**Odstępstwa od ADR i planu**
- ADR 0039: „na końcu trasy kolejne `unlock` nic nie robi” doprecyzowane. Blokada po dojechaniu do celu kończy trasę, więc następne odblokowanie planuje nową trasę do innej strefy. Inaczej hulajnoga nie ruszyłaby przy drugim wypożyczeniu (symulator nie odróżnia pauzy od końca przejazdu). Pauza w trakcie trasy zachowuje resztę trasy.
- ADR 0036 i ADR 0012: pokój `rental:{id}` nie powstał. Właściciel dostaje zmiany w `user:{id}`, a panel wszystkie przejazdy w `rentals`, więc osobny pokój nic nie wnosił (kontrakt Socket.IO 1.1.0).
- Odpowiedź na pytanie 5 doprecyzowana w ADR 0036: nieudana blokada przy kończeniu z pauzy wraca do `PAUSED`, nie do `ACTIVE`.
- Wygaszanie rezerwacji przez zadanie zabezpieczające idzie przez repozytorium (z powiadomieniem klienta i panelu), a nie przez `sp_expire_reservations`, które zostaje narzędziem bazy (zmiana opisu w ADR 0037 przed zatwierdzeniem kodu).
- Błąd braku zgód ma kod `CONSENT_REQUIRED` z iteracji 2 zamiast `DOCUMENTS_NOT_ACCEPTED` z planu, a `OUTSIDE_PARKING` zwraca 422 (wcześniej w arc42 §6.4: 409).
- Krok 9 scenariusza demo: Dyspozytor ma `rentals.manage` z migracji 0002, więc brak uprawnienia pokazuje Serwisant.

**Weryfikacja (backend)**
- Testy: core 91, shared 18, db 52, api 68 (w tym 17 przypadków całego przejazdu i test kolejki pg-boss na prawdziwej bazie: zadanie limitu samo przestawia przejazd w `UNLOCK_FAILED` po około 10 s), symulator 27. Typy i lint bez błędów.
- Symulator sprawdzony z działającym Mosquitto: `offline` publikuje Last Will, komenda dostarczona po powrocie z przeterminowanym `expiresAt` dostaje `EXPIRED`, `silent` wykonuje komendę bez potwierdzenia.

**Panel**
- „Przejazdy” w nawigacji (`rentals.read`): lista na wspólnym wzorcu z szybkimi filtrami (W trakcie, Rezerwacje, Zakończone, Problemy) i licznikami, panel boczny z trasą i osią czasu, aktualizacja na żywo z pokoju `rentals`; strona szczegółów z mapą trasy, licznikami, opłatą, komendami MQTT, osią czasu, kartą klienta i hulajnogi; okno zdalnego zakończenia z powodem (`rentals.manage`).
- `ResourceList` dostał zgodne wstecz rozszerzenia: szybkie filtry z kilku pól (`presets`), otwieranie panelu bocznego zamiast przejścia (`onOpen`), listę bez zaznaczania (`selectable={false}`) i aktualizację wierszy na żywo (`subscribe`). Warstwy mapy wydzielone do `map-layers.ts` i używane przez mapę floty i mapę trasy.
- Karta hulajnogi i mapa floty linkują do bieżącego przejazdu (nowe pole `rentalId` w szczegółach hulajnogi).
- Odstępstwa od makiet: brak „Eksportuj XLSX” (iteracja 8); w otwartym przejeździe kolumny Kwota i Dystans na liście pokazują „—” (wartości bieżące są w panelu bocznym i szczegółach); mapa szczegółów bez znaczników pauzy; karta hulajnogi z ikoną zamiast renderu; wersja cennika bez odnośnika (strona cennika w iteracji 5); koszt na stronie szczegółów odświeżany co 20 s, czas co sekundę.

**Aplikacja**
- Mapa jest ekranem głównym po bramce z iteracji 2; otwarty przejazd przejmuje aplikację także po ponownym uruchomieniu. Ekrany: zgoda na lokalizację i stan bez zgody, mapa z hulajnogami i strefami, karta hulajnogi z rezerwacją, odliczanie, anulowanie i wygaśnięcie, skan, wpisanie numeru, brak aparatu, szczegóły z suwakiem, hulajnoga niedostępna, odblokowywanie i nieudane odblokowanie, jazda z pauzą i wznowieniem, poza strefą z najbliższą strefą, kończenie, nieudana blokada, podsumowanie, profil, historia, ustawienia (powiadomienia w bazie, zgoda marketingowa, motyw i strefy na urządzeniu), dane osobowe, usunięcie konta z blokadą.
- Mapa w dwóch implementacjach ze wspólnymi warstwami (ADR 0040). Nowe pakiety przez `expo install` (wszystkie starsze niż 3 dni): `expo-location` 58.0.22, `expo-camera` 58.0.14, `@maplibre/maplibre-react-native` 11.5.1, `maplibre-gl` 6.18.0, `socket.io-client` 4.8.4, `react-native-svg` 15.16.0. Wątek roboczy MapLibre kopiuje `apps/mobile/scripts/maplibre-worker.mjs` (jak w panelu); konfiguracja `mobile-web` uruchamia teraz skrypt `web`.
- Widok przejazdu dostał prędkość z ostatniego punktu telemetrii i trasę, a hulajnoga na mapie wariant (luki zgłoszone przy budowie ekranów). Aplikacja korzysta z nich zamiast szacować prędkość i zbierać trasę sama; miniatura w historii pokazuje tylko punkt końca, bo pozycja historii nie ma trasy.
- Świadomy dług: aplikacja powtarza regułę wyceny z ADR 0042 do wyświetlania bieżącego kosztu między odświeżeniami, bo nie może importować `packages/core` (ADR 0025). Źródłem kwoty jest zawsze widok z API.
- Odstępstwa od makiet: awatar zamiast „wstecz” na karcie rezerwacji; „brak hulajnóg” z promieniem i „Szukaj ponownie” zamiast odległości do najbliższej (API szuka w 2 km); oczekiwanie na pauzę jako wskaźnik na przycisku; nieudana pauza i wznowienie jako karta komunikatu w stylu `przejazd-blokada-nieudana`; „Prowadź do strefy”, „Trasa”, „Zgłoś”, „Metody płatności”, „Pomoc i zgłoszenia”, „Pobierz moje dane” ukryte; „Regulamin” i „Polityka prywatności” jako dwa wiersze; tekst usunięcia konta zgodny z anonimizacją (przejazdy zostają bez powiązania z osobą); odcień ostrzeżenia w trybie ciemnym (#3A2F1F) dobrany, bo nie ma go w `tokens.json`.

**Poprawki po budowie ekranów**
- Odpowiedź `ALREADY_IN_STATE` na `unlock` też jest sukcesem (jak przy `lock` w ADR 0036): hulajnoga zostawiona odblokowana po przejeździe pokazowym kończyła wypożyczenie jako `UNLOCK_FAILED`.
- Zdarzenie `END_REQUESTED` zapisuje strefę parkowania (`zone_id`), więc oś czasu pokazuje „w strefie P-01”.

**Weryfikacja (panel i aplikacja)**
- Panel: zrzuty 1440×900 porównane z trzema makietami na danych z API; zdalne zakończenie od kliknięcia do wpisu na osi czasu; aktualizacja listy na żywo z drugiej karty.
- Aplikacja (Expo web, 375×812, API z MQTT, symulatorem i pg-boss): rejestracja, mapa, rezerwacja z anulowaniem i prawdziwym wygaśnięciem po 10 min przez pg-boss, numer hulajnogi z baterią poniżej progu, dwa pełne przejazdy z pauzą, „Tu nie zakończysz jazdy”, zakończeniem w strefie i podsumowaniem (8,90 zł = 3,00 + 7 × 0,80 + 1 × 0,30 przy cenach deweloperskich), historia, ustawienia, edycja danych, usunięcie konta z blokadą przy rezerwacji, motyw ciemny.

**Niesprawdzone**
- Natywna mapa i aparat (bez Xcode w chwili budowy; tylko typy i lint).
- W aplikacji: ekrany nieudanej blokady, nieudanej pauzy i wznowienia (wymagają `control silent` w symulatorze), stan offline, zdalne zakończenie widziane w aplikacji, brak hulajnóg w pobliżu. W API te przypadki obejmują testy.

**Środowisko**
- Dev server panelu na 3002 zapętlił się w przeładowaniach Turbopacka po zmianach w `node_modules` (wymaga restartu). Panel sprawdzony na tymczasowej kopii.
- W bazie deweloperskiej zostały przejazdy testowe agentów (R-50012–R-50014 zakończone zdalnie oraz dwa przejazdy usuniętego konta testowego).

**Commit i CI**
- Siedem commitów iteracji 3 (`fc47661`–`3bbea14`). Pierwsze CI padło na typach: import `maplibre-gl/dist/maplibre-gl.css` w mapie web potrzebuje deklaracji `*.css` z `expo/types`, którą lokalnie dawał generowany i ignorowany `expo-env.d.ts`. Poprawka: `apps/mobile/src/types/expo.d.ts` (commit `f010476`), sprawdzona na czystej kopii repozytorium; CI zielone.
- Systemowy `git` czekał na akceptację licencji Xcode; commity zrobione `git` z Command Line Tools (`DEVELOPER_DIR=/Library/Developer/CommandLineTools`).

## Plan iteracji 4: strefy (17 listopada 2026)

Plan: [iteracja 4](iteracje/iteracja-04-strefy.md). Etap planowania, bez kodu i bez makiet.

**Co powstało**
- Plan iteracji 4. Cel: edytor stref w panelu, wykrywanie wjazdu i wyjazdu ze strefy z telemetrii, komendy limitu prędkości i zatrzymania, komunikaty stref w aplikacji, prowadzenie do strefy parkowania, trasa do hulajnogi i wyszukiwanie celu. Granice z iteracjami 5, 6 i 8, zakres z migracją 0006, kolejność kroków i scenariusz demo w 10 krokach.
- Stan wyjściowy spisany z kodu: tabela `zones`, `fn_zones_at_point`, `evaluatePosition`, zdarzenia `ZONE_ENTERED` i `ZONE_EXITED` w typie, komendy `speed_limit` i `stop_gradually` w kontrakcie i w symulatorze. Brakuje edytora, wykrywania zmian i komunikatów stref.
- Lista 11 brakujących makiet: 5 panelu i 6 aplikacji, m.in. nowa strefa, formularz według typu, błędy geometrii, dezaktywacja, strefa zakazu w trakcie jazdy, prowadzenie do strefy i wynik wyszukiwania.
- Lista ADR-ów do napisania: 0043 wykrywanie zmian stref, 0044 komendy stref dla hulajnogi, 0045 wyszukiwanie miejsc (Photon), 0046 symulator a strefy, 0047 edytor geometrii w panelu, 0048 trasy dla klienta z OSRM.
- 10 pytań o wartości biznesowe:
  - limit w wolnej strefie;
  - zakaz i wyjazd poza obszar w trakcie jazdy;
  - start w strefie zakazu;
  - pełna strefa parkowania;
  - histereza na granicy;
  - zmiana strefy w trakcie przejazdów;
  - miejsce strefy zakazu w danych startowych;
  - zasięg wyszukiwania;
  - kto edytuje strefy.

  Do tego 8 decyzji zakresu z rekomendacją (D1–D8).

**Wnioski z przeglądu kodu, migracji i makiet**
- Indeks `scooter_commands_one_pending_per_rental` dopuszcza jedną oczekującą komendę na przejazd. Komenda limitu powiązana z przejazdem zablokowałaby pauzę albo zakończenie (`RENTAL_COMMAND_PENDING`), więc ADR 0044 musi to rozstrzygnąć.
- `stop_gradually` nie ma w kontrakcie MQTT odwrotności, więc nie da się wznowić jazdy po wyjeździe ze strefy zakazu bez zmiany kontraktu albo nowej reguły.
- Symulator czyta strefy parkowania z pliku miejsc, a nie z bazy, więc nie zobaczy stref zmienionych w panelu (ADR 0046).
- OSRM ma tylko profil rowerowy, więc trasa piesza do hulajnogi wymaga decyzji D6.
- Dane startowe nie mają strefy zakazu, a strefy to okręgi z `ST_Buffer`. Miejsce strefy zakazu wybierze autor, a współrzędne pobierze `pnpm db:places`.
- Makieta `admin-strefy` pokazuje edycję stref przez Dyspozytora, a migracja 0002 daje `zones.write` tylko Administratorowi (pytanie 10).

**Do zrobienia przed implementacją**
- Odpowiedzi autora na pytania i decyzje z planu; makiety brakujących stanów; ADR-y 0043–0048.

**Odpowiedzi autora (17 listopada 2026)**
- Wszystkie rekomendacje D1–D8 i domyślne odpowiedzi na pytania 1, 4–7, 9 i 10. Strefa zakazu i wyjazd poza obszar działania: hulajnoga staje, a przejazd trwa.
- Strefa zakazu w danych startowych: Park imienia świętego Jana Sarkandra (`way/209433745`), wybrany z czterech kandydatów z OpenStreetMap, czyli parków i skwerów w promieniu 1,5 km od Rynku. Publiczne serwery Overpass były przeciążone, więc kandydatów i ich wielokąty pobrał Nominatim (wyszukiwanie i `lookup` z `polygon_geojson`). Odległości od stref parkowania i od S-01 są przybliżone (rzut płaski).

**Makiety (17 listopada 2026)**
- 14 plansz w [`22-mobile-strefy` i `23-panel-strefy`](projekt/README.md#aplikacja-strefy-iteracja-4): 7 aplikacji (zakaz i wyjazd poza obszar w trakcie jazdy, hulajnoga niedostępna `OUT_OF_AREA`, prowadzenie do strefy, trasa piesza do hulajnogi, wynik wyszukiwania, brak wyników) i 7 panelu (lista z edytorem w nowej nawigacji, nowa strefa, wolna jazda, zakaz z wariantem obszaru, błąd geometrii, dezaktywacja, zmiana w trakcie przejazdów). Spis ekranów: 102.
- Plansze przygotowało dwóch agentów równolegle, a PNG wyrenderował Chrome headless (aplikacja 2×, panel 1×). Wszystkie PNG obejrzane przed wpisem do spisu. Poprawka po przeglądzie: komunikat strefy zakazu w panelu mówi o kliencie („klient nie zakończy tu przejazdu”), a nie w drugiej osobie.
- Ustalenia z plansz są w spisie makiet. Najważniejsze dla implementacji:
  - „Zakończ” w strefie zakazu zostaje aktywny, a o odmowie decyduje API (`OUTSIDE_PARKING`);
  - „Dezaktywuj” zastępuje „Usuń strefę”;
  - pole „Granica” w karcie strefy pokazuje błędy geometrii.
- Otwarte do ADR 0043 i 0047:
  - czy blokować zmianę typu strefy użytej w przejazdach;
  - uproszczenie okręgów z danych startowych (64 punkty);
  - czas wjazdu do strefy w kolumnie „W strefie od”.

**ADR 0043–0048 (17 listopada 2026, zaakceptowane przez autora)**
- **0043 Wykrywanie zmian stref:**
  - moduł Strefy za portem, wołany przez Telemetrię po zapisie partii, tylko dla hulajnóg w przejeździe;
  - stan w `scooter_zone_presence`;
  - histereza w core: wjazd od pierwszego odczytu, wyjazd po dwóch odczytach albo poza 10 m;
  - pierwszy odczyt przejazdu bez zdarzeń; punkty z bufora dają zdarzenia, ale nie komendy.
- **0044 Komendy stref:**
  - indeks jednej oczekującej komendy ograniczony do `LOCK` i `UNLOCK`, więc komendy stref mają `rental_id` i są na osi czasu;
  - kontrakt MQTT 1.2.0 z `release_stop` (`speed_limit` bez `kmh` zdejmuje limit, `lock` kasuje limit i zatrzymanie);
  - uzgadnianie stanu docelowego zamiast komendy na każde przejście.
- **0045 Wyszukiwanie:** API pośredniczy w zapytaniach do publicznego Photon.
  - `bbox` obszaru z zapasem 1 km, `lang=default` (sprawdzone: `pl` nie jest obsługiwany, nazwy lokalne są polskie);
  - pamięć podręczna 24 h i limit 30 zapytań na minutę;
  - przy awarii `503 PLACES_UNAVAILABLE`.
- **0046 Symulator a strefy:**
  - wirtualny klient czyta `GET /zones` z punktem `anchor`, a część hulajnogi zna tylko MQTT;
  - po zatrzymaniu prowadzi hulajnogę pieszo wstecz po trasie;
  - `control goto <numer> <strefa|punkt>` do demo.
- **0047 Edytor geometrii:**
  - `terra-draw` 1.39.0 (1.40.0 z 15 listopada za nowa) i `terra-draw-maplibre-gl-adapter` 1.5.0;
  - walidacja w panelu, w core i w bazie, a rozstrzyga baza;
  - cofanie z własnego stosu;
  - typ strefy niezmienny po utworzeniu, co jest odstępstwem od makiet;
  - okręgi w danych startowych z 16 punktami.
- **0048 Trasy:**
  - drugi kontener OSRM z profilem pieszym; pomiar na wycinku śląskim: 54 s przygotowania, 796 MB, około 500 MiB pamięci (dane testowe usunięte);
  - trasy przez API;
  - przy awarii OSRM linia prosta z `approximate: true`.

## Iteracja 4: strefy (17 listopada 2026)

Plan: [iteracja 4](iteracje/iteracja-04-strefy.md), decyzje w [ADR 0043–0048](adr/README.md). Backend napisałem sam. Symulator, panel i aplikację zrobili równolegle trzej agenci, każdy w swoim katalogu. Ich raporty przejrzałem, a zgłoszone braki API poprawiłem.

**Baza (migracja 0006)**
- Reguły geometrii pilnuje wyzwalacz `zones_rules`:
  - strefa leży w jedynym aktywnym obszarze działania;
  - strefy parkowania nie mają części wspólnej;
  - typ strefy się nie zmienia;
  - obszaru działania nie można wyłączyć ani zmniejszyć tak, by odsłonił inne strefy.
- Wyzwalacz rozpoznaje „inną strefę” także po kodzie. `INSERT … ON CONFLICT (code)` w danych startowych odpala `BEFORE INSERT` z nowym `id` i bez tego warunku zgłaszał nakładanie strefy na samą siebie.
- Nowe tabele `scooter_zone_presence` i `scooter_zone_control`, komenda `RELEASE_STOP`, indeks jednej oczekującej komendy przejazdu tylko dla `LOCK` i `UNLOCK` (także w `v_rental_details`).
- Funkcje `fn_zones_near_point`, `fn_nearest_parking`, `fn_zone_change_impact` i `fn_scooter_can_ride`; ta ostatnia wyklucza hulajnogi w strefie zakazu z `fn_nearest_scooters`.
- Widoki `v_zone_list` i `v_parking_occupancy`, procedura `sp_delete_zone`.
- Okręgi w danych startowych mają 16 punktów zamiast 64 (ADR 0047). Strefa zakazu Z-01 w Parku im. św. Jana Sarkandra ma współrzędne z `pnpm db:places`: 50.099171, 18.543995, zgodne z `way/209433745`.
- Stan bazy: 50 tabel, 23 widoki, 15 funkcji, 10 procedur.

**Core i API**
- **Core:**
  - `validateZoneInput`: limit 5–15 km/h, co najmniej 3 punkty, samoprzecięcia, najmniej 100 m²;
  - `detectZoneChanges`: histereza, pierwszy odczyt bez zdarzeń;
  - `desiredZoneControl` i `zoneControlCommands`: uzgadnianie stanu docelowego hulajnogi;
  - przyczyna `OUT_OF_AREA`.
- **Moduł Strefy:**
  - `ZoneTracker` wołany przez Telemetrię po zapisie partii;
  - edytor w panelu z wersją rekordu i dziennikiem audytu, z geometrią przed i po zmianie;
  - `GET /zones` z `ETag` i punktem `anchor`, `zones.changed` przez Socket.IO;
  - po zapisie ponowna ocena hulajnóg w trwających przejazdach.
- **Moduł Wypożyczenie:** zdarzenia `ZONE_ENTERED` i `ZONE_EXITED` z czasem odczytu, komendy stref z `rental_id`. Pauza zeruje stan zastosowany, a powrót do `ACTIVE` od razu uzgadnia limit. `RentalView` dostał `zones` i `zoneControl`.
- **Moduł Geo:**
  - `RoutePlanner`: OSRM rower i pieszo, przy awarii linia prosta;
  - `PlaceSearch`: Photon z pamięcią podręczną 24 h i limitem 30 zapytań na minutę;
  - punkty `GET /zones/nearest-parking`, `GET /scooters/:id/walk`, `GET /places/search` i `GET /places/destination`.
- `infra/` dostała usługi `osrm-foot-prepare` i `osrm-foot` (port 5002; odstępstwo od ADR 0048, który podaje 5001, ale na macOS 5001 jest zastępczym portem profilu rowerowego) ze skryptem `prepare-foot.sh`. Dane z dowiązania do tego samego wycinka trafiają do `infra/osrm/foot/`.
- Kontrakty: MQTT 1.2.0, Socket.IO 1.2.0, OpenAPI 0.4.0.

**Poprawki po raportach agentów**
- **Pętla ponowień:** `ALREADY_IN_STATE` jest sukcesem także dla `STOP_GRADUALLY` i `RELEASE_STOP` (nie tylko dla `LOCK` i `UNLOCK`). Inaczej zgubione potwierdzenie `release_stop` dawałoby ponowienie przy każdym odczycie, bo symulator odpowiada „już w stanie”. Zasadę zapisałem w kontrakcie MQTT.
- **Najbliższa strefa parkowania:** `fn_nearest_parking` i `nearestParking` z iteracji 3 sortowały po `<->` na geometrii, czyli w stopniach. Ze strefy Z-01 wskazywały P-01 (382 m) zamiast P-03 (265 m). Teraz sortują po odległości na geografii.
- **Zdublowany kod strefy:** daje `409 ALREADY_EXISTS` z polem `code` zamiast 500.
- **Okno dezaktywacji:** `ZoneDetails.endedRentals` podaje liczbę przejazdów zakończonych w strefie, którą okno pokazuje jak w makiecie.
- Plik 0006 i sumę kontrolną w bazie deweloperskiej poprawiłem dwa razy (wyzwalacz, sortowanie). Migracja nie była jeszcze w commicie.

**Symulator (ADR 0046)**
- Komendy:
  - `release_stop`;
  - `stop_gradually` hamuje do 0 w około 3 s;
  - `lock` kasuje limit i zatrzymanie, także na zablokowanej hulajnodze.
- Strefy z `GET /zones` z `ETag`, odpytywane co 60 s. Przed pierwszą udaną odpowiedzią strefy są z pliku miejsc; po niej, gdy API przestanie odpowiadać, zostają ostatnie strefy z API.
- Wirtualny klient prowadzi hulajnogę pieszo wstecz po trasie (stany `walking`, `waiting` i `stuck`) i czeka na `release_stop`.
- Polecenie `control goto`. Przejazdy pokazowe dalej losują cel z pliku miejsc.

**Panel**
- Ekran „Strefy” (`/admin/strefy`):
  - lista na kontrakcie list;
  - mapa z edytorem Terra Draw 1.39.0 i adapterem 1.5.0 (sprawdzone daty publikacji): rysowanie, edycja i usuwanie punktów, przyciąganie, Cofnij i Ctrl+Z;
  - karta z błędami geometrii przy polu „Granica” i paskiem konfliktu wersji;
  - okna dezaktywacji, usunięcia i ostrzeżenia o przejazdach w trakcie;
  - odświeżanie po `zones.changed`, widok tylko do odczytu bez `zones.write`.
- Oś czasu przejazdu i dziennik komend mają etykiety stref i komend stref.
- Odstępstwa od makiet:
  - typ zablokowany w edycji (ADR 0047);
  - stronicowanie 10/25/50/100 z kontraktu;
  - uchwyty punktów są kółkami;
  - przy rysowaniu brak dymka „Zamknij tutaj” i etykiety przy kursorze;
  - błąd „poza obszarem” to czerwone obwódki punktów zamiast kreskowania;
  - brak kolumny „Skutek” w ostrzeżeniu o zmianie granicy (API jej nie daje);
  - podpowiedź „Wybierz strefę” bez zaznaczenia.
- **Dług:** kolory parkowania i wolnej jazdy w `map-layers.ts` mapy floty są odwrotne niż w makietach stref i w edytorze. Do ujednolicenia.
- **Build:** raz zakończył się komunikatem Next.js o znanej podatności z zaleceniem aktualizacji; drugi przebieg przeszedł. Aktualizacja Next.js czeka na decyzję autora.

**Aplikacja**
- Mapa:
  - pasek „Dokąd jedziesz?”, chip „Strefy” z legendą;
  - wyszukiwanie z ostatnimi miejscami na urządzeniu;
  - wynik na mapie z `/places/destination`;
  - trasa piesza po rezerwacji i po „Trasa”, z nowym pobraniem po zejściu z trasy.
- Ekran jazdy:
  - komunikaty wolnej jazdy, zakazu, „poza obszarem” i „Silnik znów działa”;
  - „Tu nie zakończysz jazdy” z podtytułem zależnym od przyczyny;
  - prowadzenie do strefy, które kończy się samo po wjeździe.
- Przyczyna `OUT_OF_AREA`.
- Odstępstwa:
  - lista wyników bez czasu dojazdu (ADR 0045 daje na liście tylko odległość);
  - pinezka celu z kół;
  - pod paskiem wyszukiwania chip „Strefy” i przycisk położenia;
  - przy rezerwacji zostaje pasek wyszukiwania;
  - dodatkowe teksty „Silnik znów działa” i „Koniec strefy wolnej jazdy”;
  - kolejność komunikatów na ekranie jazdy opisana w raporcie.

**Weryfikacja**
- Testy: core 105, shared 18, db 55, api 75 (w tym `zones.e2e.test.ts`: edytor, przejazd przez S-01, Z-01 i P-02 z komendami, pauzą, ponowieniem, punktami z bufora i zmianą limitu w trakcie), simulator 41.
- `pnpm turbo run lint typecheck test build` przechodzi dla wszystkich pakietów oprócz aplikacji mobilnej; ta przechodzi `lint` i `typecheck`.
- **Panel (1440×900):** lista, edycja z cofaniem, nowa strefa, błędy nakładania i wyjścia poza obszar, konflikt wersji w dwóch kartach, dezaktywacja i przywrócenie, usunięcie, widok Dyspozytora. Ostrzeżenie o przejazdach w trakcie i oś czasu sprawdzone na odpowiedziach podstawionych w przeglądarce.
- **Aplikacja (web, 375×812):** wszystkie plansze `22-mobile-strefy` na API 3001. Jazdę dawała tymczasowa hulajnoga #0041 sterowana skryptem MQTT, usunięta po teście. Photon na żywo (zapytanie „Rynek”), OSRM pieszy na żywo.

**Niesprawdzone**
- Natywna mapa.
- Pełny scenariusz demo z symulatorem przez strefę zakazu (symulator sprawdzony testami, aplikacja hulajnogą sterowaną ręcznie).
- Ostrzeżenie o przejazdach w trakcie w panelu na prawdziwym przejeździe.
- `429 RATE_LIMITED` w aplikacji, tryb ciemny nowych ekranów.

**Dane testowe w bazie deweloperskiej**
- Operator `strefy-test@example.test` (Administrator). Hasło i TOTP są tylko w scratchpadzie sesji.
- Wpisy audytu dla testowej strefy T-99 oraz dezaktywacji i przywrócenia P-05 (wersja 3).
- Klientka z danych startowych Karolina Mazur z uzupełnionym profilem i jedną anulowaną rezerwacją #0006.
- Port 3001 zajmuje API w trybie watch z wcześniejszej sesji. Pracuje na nowym kodzie i z działającym symulatorem.

**Commit i CI**
- Sześć commitów iteracji 4 (`ae75a3c`–`ca1f68e`); CI zielone za pierwszym razem (lint, typy, migracje na czystej bazie, testy, build).

## Plan iteracji 5: płatności (17 listopada 2026)

Plan: [iteracja 5](iteracje/iteracja-05-platnosci.md). Etap planowania, bez kodu i bez makiet.

**Co powstało**
- Plan iteracji 5. Cel:
  - karta i doładowanie portfela kartą albo BLIK-iem przez Stripe w trybie testowym;
  - rozliczenie przejazdu z portfela albo kartą, `UNPAID` ze spłatą, paragony;
  - wersje cennika, płatności, korekty salda i zwroty w panelu.

  Do tego granice z iteracjami 6–8, zakres z migracją 0007, kolejność kroków i scenariusz demo w 9 krokach.
- Stan wyjściowy spisany ze schematu: tabele płatności, księgi, paragonów i webhooków są od migracji 0001 i 0002, a stan `UNPAID` jest w typie i na diagramie, ale nie w maszynie stanów.
- Lista 10 brakujących makiet: 6 aplikacji (doładowanie w toku i wynik, metody płatności, paragon, podsumowanie po rozliczeniu, zaległość na mapie, wybór karty przed startem) i 4 panelu (cennik z wersjami, płatności i księga, korekta salda, zwrot).
- ADR-y do napisania: 0049 rozliczenie przejazdu, 0050 integracja ze Stripe, 0051 płatności w aplikacji, 0052 paragony, 0053 wersje cennika w panelu, 0054 zwroty i korekty salda.
- 12 pytań o wartości biznesowe:
  - ceny i minimalne saldo;
  - kwoty doładowań;
  - ujemne saldo;
  - płatność kartą za przejazd i `UNPAID`;
  - opłata poza strefą;
  - VAT i paragony;
  - saldo przy usunięciu konta;
  - korekty i zwroty;
  - przejazdy z iteracji 3 i 4 bez obciążenia.

  Do tego 8 decyzji zakresu z rekomendacją (D1–D8).

**Wnioski z przeglądu schematu, kodu i makiet**
- Makieta `admin-cennik` ma pole „Limit w strefie wolnej jazdy”, a od iteracji 4 limit należy do strefy. Rekomendacja D6: pole wypada z cennika.
- Opłata „poza strefą” jest w makietach opisana jako doliczana przy odholowaniu, a w planie iteracji 3 jako zakończenie poza strefą za opłatą (pytanie 7).
- Konto Stripe i klucze testowe zakłada autor; plan przewiduje atrapę operatora (D1), więc testy, CI i demo bez sieci nie zależą od Stripe.
- Dostępność BLIK w trybie testowym Stripe trzeba sprawdzić przy ADR 0050 (ryzyko z arc42 §11).
- Płatności w aplikacji wymagają tego samego podziału co mapa: Stripe.js w wersji web i natywny SDK w development build (ADR 0051).

**Do zrobienia przed implementacją**
- Odpowiedzi autora na pytania i decyzje z planu; konto Stripe w trybie testowym; makiety brakujących stanów; ADR-y 0049–0054.

**Odpowiedzi autora (17 listopada 2026)**
- Wszystkie rekomendacje D1–D8 i domyślne odpowiedzi na pytania 1–3, 5, 6 i 8–12.
- Ujemne saldo po przejeździe jest dozwolone i blokuje kolejną rezerwację i start do doładowania.
- Opłata „poza strefą” dotyczy odholowania przez serwis w iteracji 6, a zakończenie poza strefą parkowania zostaje zablokowane.
- Stawka VAT 23% jest wartością roboczą do sprawdzenia przez autora (dopisane do otwartych decyzji w `CLAUDE.md`).

**Makiety (17 listopada 2026)**
- 18 plansz w [`24-mobile-platnosci` i `25-panel-platnosci`](projekt/README.md#aplikacja-płatności-iteracja-5):
  - 11 aplikacji: kwota własna, oczekiwanie, sukces i odmowa doładowania, metody płatności, paragon, podsumowanie z portfela i kartą, start z kartą, zaległość na mapie i jej spłata;
  - 7 panelu: wersje cennika, nowa wersja, płatności, paragony, portfel klienta z księgą, korekta salda, zwrot.

  Spis ekranów: 120. Plansze przygotowało dwóch agentów równolegle, a PNG wyrenderował Chrome headless. Wszystkie PNG obejrzane.
- Poprawka po przeglądzie: odrzucona karta na planszach zaległości to karta testowa •••• 0002, a nie •••• 4242. Ta ostatnia w trybie testowym Stripe zawsze przechodzi, a scenariusz demo używa karty z odmową.
- **Luki w schemacie wykryte przy projektowaniu, dopisane do zakresu migracji 0007:**
  - zwroty częściowe i wielokrotne (brak kwoty zwróconej i tabeli zwrotów);
  - powód korekty w księdze;
  - powiązanie webhooka z płatnością i licznik powtórzeń;
  - rodzaj dokumentu i korekta paragonu;
  - stawka VAT poza `receipt_items`.
- **Sprzeczności do rozstrzygnięcia:**
  - macierz operacji pozwala usuwać metody płatności w panelu, a D5 mówi „tylko do odczytu”;
  - plansza `20-mobile-wypozyczenie/profil-dane` obiecuje potwierdzenia płatności na e-mail, a D7 wyklucza e-mail. Do poprawy przy implementacji.

**ADR 0049–0054 (17 listopada 2026, zaakceptowane przez autora)**
- **Sprawdzone przed pisaniem:**
  - wersje: `stripe` 23.1.0, `@stripe/stripe-js` 10.3.0, `@stripe/react-stripe-js` 7.1.0 (wszystkie starsze niż 3 dni), `@stripe/stripe-react-native` 0.81.0 przez `expo install` dla Expo SDK 58 (najnowsza 0.85.1);
  - dokumentacja Stripe:
    - BLIK w PLN dla konta z Polski, w trybie testowym działa każdy 6-cyfrowy kod, klient ma 60 s na potwierdzenie;
    - karty testowe: 4242 sukces, 0002 odmowa, 3220 wymaga 3-D Secure, 0341 zapis tak, obciążenie nie, 9995 brak środków;
    - SetupIntent z `off_session`, błąd 402 przy obciążeniu bez udziału klienta;
    - webhooki z surową treścią, bez gwarancji kolejności, z duplikatami.

  D2 rozstrzygnięte: BLIK przez Stripe działa w trybie testowym.
- **0049 Rozliczenie:**
  - portfel w transakcji `ENDED` przez `sp_wallet_post` z blokadą portfela;
  - karta zadaniem `payment.charge-ride` po `ENDED`;
  - zmiana maszyny stanów z ADR 0013: `DECLINE_PAYMENT` to teraz `ENDED → UNPAID` zamiast `ENDING → UNPAID`, bo przy D4 przejazd kartą kończy się przed wynikiem płatności;
  - stan rozliczenia `NONE`, `WALLET_PAID`, `CARD_PENDING`, `CARD_PAID` albo `FAILED`, liczony w widoku.
- **0050 Stripe:**
  - port `PaymentProvider` z atrapą w procesie (te same zdarzenia, podpis HMAC);
  - `payment_customers`;
  - webhook z `rawBody` i przetwarzaniem w pg-boss;
  - sprawdzanie statusu po 2 min;
  - odrzucenie klucza `sk_live_` przy starcie.
- **0051 Aplikacja:** trzy implementacje modułu płatności (web: Stripe.js, natywnie: SDK, atrapa); klucz publiczny z `GET /payments/config`.
- **0052 Paragony:**
  - potwierdzenie sprzedaży, niefiskalne;
  - VAT „w stu” od sumy brutto;
  - `tariffs.vat_rate`;
  - korekta jako osobny dokument `CORRECTION`;
  - dane sprzedawcy z konfiguracji;
  - opis wymogów fiskalnych do sprawdzenia przez autora.
- **0053 Cennik:** nowa wersja z `valid_from`, najwyżej jedna zaplanowana, usunięcie zaplanowanej bez przejazdów, bez limitu strefy.
- **0054 Zwroty i korekty:**
  - tabela `refunds` z sumą pilnowaną w bazie;
  - `wallet_ledger.reason`;
  - zwrot salda na kartę jako nowy typ księgi `PAYOUT`;
  - uprawnienia: zwrot `rentals.manage`, korekta i zwrot salda `wallet.adjust`.


## Iteracja 5: płatności (17 listopada 2026)

Plan: [iteracja 5](iteracje/iteracja-05-platnosci.md), decyzje w [ADR 0049–0054](adr/README.md). Backend napisałem sam. Panel i aplikację zrobili równolegle dwaj agenci, każdy w swoim katalogu, a trzeci zrobił niezależny przegląd backendu. Raporty przejrzałem, znaleziska przeglądu poprawiłem, a przepływy aplikacji i panelu sprawdziłem w przeglądarce na osobnej bazie podglądu.

**Baza (migracja 0007)**
- Nowe tabele `payment_customers` i `refunds`. Typ wpisu `PAYOUT`, powód korekty `ledger_reason`, rodzaj paragonu `receipt_kind`.
- Księga:
  - każdy ruch środków przez `sp_wallet_post` z blokadą portfela;
  - wyzwalacz `wallet_ledger_rules` odrzuca zmianę i usunięcie wpisu oraz wpis z saldem po operacji innym niż poprzednie plus kwota;
  - jedno uznanie za doładowanie i jeden wpis na zwrot salda (z odwróceniem).
- Zwroty: `sp_record_refund` z blokadą przejazdu albo płatności pilnuje, żeby suma zwrotów nie przekroczyła zapłaty (`REFUND_EXCEEDS_PAYMENT` z kwotą, która została).
- Paragony: `sp_issue_receipt` z pozycjami w `jsonb`, nabywcą z chwili wystawienia i korektą, która nie schodzi poniżej zera. Jeden paragon sprzedaży na przejazd. `fn_vat_from_gross` liczy VAT tą samą regułą co core.
- Cennik: `vat_rate`, zakresy w `CHECK`. Wyzwalacz `tariffs_rules` odrzuca edycję wersji i każdą nową wersję, dopóki jest zaplanowana. `sp_delete_scheduled_tariff` usuwa tylko zaplanowaną i nieużytą.
- Rozliczenie: `fn_rental_settlement` i `fn_rental_paid_amount`, karta przejazdu w `rentals.payment_method_id`, jedna płatność za przejazd w toku (`payments_one_pending_per_rental`).
- Widoki:
  - nowe: `v_payment_list`, `v_wallet_ledger`, `v_receipt_list`, `v_tariff_versions`, `v_payment_methods`, `v_payment_webhook_events`, `v_refund_list` i `v_unpaid_rentals`;
  - zmienione, z rozliczeniem albo z `UNPAID`: `v_rental_details`, `v_user_activity`, `v_daily_revenue`, `v_fleet_status` i `v_zone_usage`.
- Dane startowe: przykładowi klienci dostają doładowanie atrapą, a przykładowe przejazdy są rozliczone z portfela z paragonem. Przejazdy już istniejące w bazie deweloperskiej zostają nierozliczone (pytanie 12).
- Stan bazy: 52 tabele, 31 widoków, 18 funkcji, 14 procedur.
- Plik 0007 i sumę kontrolną w bazie deweloperskiej poprawiłem trzy razy przed commitem (karta w rozliczeniu, karta na paragonie z portfela, widoki z `UNPAID`).

**Core i API**
- **Core (`packages/core/src/payments`):**
  - reguła startu i rezerwacji `ensureCanPay`: zaległość, ujemne saldo, minimalne saldo przy portfelu, ważna karta przy karcie;
  - rozliczenie i spłata;
  - statusy płatności tylko do przodu;
  - doładowanie 10–500 zł w pełnych złotych;
  - stan karty („Wygasa” według miesiąca w Polsce);
  - VAT „w stu” na liczbach całkowitych z zaokrągleniem połowy w górę;
  - pozycje paragonu i korekty;
  - zwroty, korekty i plan zwrotu salda;
  - walidacja wersji cennika z listą pól i różnica do dziennika audytu.

  Maszyna stanów: `DECLINE_PAYMENT` to `ENDED → UNPAID` (ADR 0049).
- **Moduł Płatności:**
  - port `PaymentProvider`: atrapa w procesie (karty testowe Stripe, BLIK `000000` i `999999`, podpis w schemacie `Stripe-Signature`) i Stripe 23.1.0 z API `2026-10-28.endive`;
  - ta wersja API zmieniła nazwę `payment_method_types` na `allowed_payment_method_types` (CHANGELOG biblioteki);
  - webhook z `rawBody`: zapis zdarzenia, odpowiedź od razu, przetwarzanie w zadaniu `payments.webhook`;
  - zadania `payment.charge-ride` (obciążenie po `ENDED`), `payment.retry-ride` (jedno ponowienie po 24 h) i `payments.reconcile` (co minutę dla płatności i zwrotów starszych niż 2 min);
  - zdarzenie `wallet.updated`;
  - konfiguracja odrzuca klucze `live`, niepełną konfigurację Stripe i atrapę w produkcji.
- **Moduł Wypożyczenie:**
  - reguła płatności przy rezerwacji i starcie pod blokadą portfela; start z rezerwacji zachowuje jej źródło;
  - rozliczenie w transakcji `ENDED`;
  - przejścia `DECLINE_PAYMENT` i `SETTLE_DEBT` z wyniku płatności przez zarejestrowaną obsługę, więc moduł Płatności nie zna maszyny stanów;
  - `RentalView.settlement`;
  - usunięcie konta zablokowane przy zaległości i przy pieniądzach w toku.
- **Panel w API:**
  - listy płatności, księgi, portfeli, paragonów, kart, webhooków i zwrotów;
  - szczegóły płatności i paragonu, portfel klienta;
  - korekta i zwrot salda (`wallet.adjust`), zwrot za przejazd (`rentals.manage`);
  - wersje cennika (`tariffs.read`, `tariffs.write`).

  Każda operacja ma wpis w dzienniku audytu w tej samej transakcji.
- Kontrakty: OpenAPI, Socket.IO 1.3.0 (`wallet.updated`, rozliczenie w `rental.updated`).

**Poprawki po przeglądzie backendu**
- **Podwójna zapłata przy równoległej spłacie kartą i z portfela.** Płatność kartą powstaje teraz w tej samej transakcji z blokadą przejazdu, a odmowa nie cofa do `UNPAID` przejazdu opłaconego z portfela.
- **Sukces po odmowie albo porzuceniu.** W Stripe PaymentIntent po odmowie da się potwierdzić ponownie. Odmowę i porzucenie zapisujemy więc dopiero po anulowaniu PaymentIntent u operatora (`cancelPayment`); jeśli zdążył przejść, zapisujemy sukces. Atrapa nie pozwala potwierdzić anulowanej płatności.
- **Trwałe błędy operatora.** Odrzucone żądanie Stripe (np. zwrot po terminie) to `PAYMENT_FAILED`, a nie niedostępność. Zwrot salda dostaje wtedy wpis odwracający. Sprawdzanie statusu bierze rekordy od najdawniej sprawdzanych, więc zawieszony rekord nie blokuje kolejki.
- **Nieudane przetworzenie webhooka** zostaje do ponowienia (pg-boss albo kolejne dostarczenie od operatora), zamiast zapisu jako przetworzone.
- **Usunięcie konta** jest zablokowane przy płatnościach i zwrotach w toku.
- **Drobniejsze:**
  - kolejność blokad przy usuwaniu karty;
  - przejazd opłacony z portfela nie pokazuje odrzuconej karty;
  - `UNPAID` liczy się w statystykach floty i stref;
  - zapytania na kliencie transakcji idą po kolei.
- **Niestabilny test cennika:** wersja „od teraz” brała czas z zegara API, a widok liczy stan zegarem bazy. Teraz walidacja i zapis korzystają z czasu bazy.

**Panel**
- „Płatności” w grupie Operacje z zakładkami Płatności, Księga, Portfele, Paragony, Metody płatności, Webhooki i Zwroty: wzorzec listy, tylko do odczytu, panel boczny płatności ze zdarzeniami operatora, strona paragonu.
- „Cennik i zasady” w grupie Konfiguracja: lista wersji z podglądem, nowa wersja z porównaniem i walidacją przy polu, usunięcie zaplanowanej.
- Karta klienta z zakładką Portfel (saldo, zgodność z księgą, zaległości, karty, księga, korekta i zwrot salda tylko z `wallet.adjust`). Szczegóły przejazdu z kartą „Rozliczenie” i oknem zwrotu. Lista przejazdów z filtrem „Nieopłacone”.
- Odstępstwa od makiet:
  - pole „Stawka VAT” w nowej wersji;
  - zakładki „Przejazdy” i „Płatności” karty klienta to odnośniki do list z filtrem;
  - bez eksportu XLSX (iteracja 8);
  - nagłówek „Kwota” wyrównany do lewej;
  - „Historia zmian” cennika to dziennik audytu z filtrem;
  - zdarzenia operatora z płatności, webhooków i zwrotów, bez wiersza „Przetworzono”;
  - nowe okno „Zwrot salda na kartę”;
  - imię klienta w tytułach okien bez odmiany.
- **Build:** jak w iteracji 4, co drugi `next build` kończy się komunikatem o znanej podatności Next.js 16.4.4, a kolejny przechodzi. Aktualizacja czeka na decyzję autora.

**Aplikacja**
- Moduł `src/lib/payments` (ADR 0051):
  - Stripe.js w wersji web (`@stripe/stripe-js/pure`, więc przy atrapie przeglądarka nie łączy się ze Stripe);
  - `CardField` natywnie;
  - formularz atrapy z oknem 3-D Secure.
- Pakiety z datami publikacji: `@stripe/stripe-react-native` 0.81.0 (6 października 2026, `expo install`), `@stripe/stripe-js` 10.3.0 (12 listopada), `@stripe/react-stripe-js` 7.1.0 (13 listopada).
- Wtyczka w `app.json` z `disableSPM: true`; bez tego SDK 0.81 na iOS wymaga `expo-build-properties`. Do potwierdzenia przy development build.
- Ekrany:
  - portfel z historią, doładowanie kwotą własną, kartą albo BLIK-iem;
  - oczekiwanie, sukces i odmowa;
  - dodanie karty, metody płatności w profilu, cennik;
  - „Za mało środków” i „Płatność kartą” przy starcie i rezerwacji;
  - zaległość na mapie (także ujemne saldo) i spłata;
  - podsumowanie po rozliczeniu, paragon;
  - oznaczenie „Nieopłacony” w historii.

  Do tego `wallet.updated` przez Socket.IO.
- Poprawki po sprawdzeniu w przeglądarce: tekst „Płatność kartą Karta •••• 4242” na mapie i ucięta pigułka „Inna kwota” w portfelu.
- Odstępstwa od makiet:
  - przy Stripe podgląd karty pokazuje kropki;
  - ekran oczekiwania ma „Wróć do portfela” zamiast „Anuluj” i licznik BLIK 60 s;
  - odnośnik „Cennik” w portfelu i w profilu;
  - wpis przejazdu w historii portfela bez dystansu;
  - „Wróć do mapy” na ekranie nieudanej płatności;
  - podsumowanie bez wiersza „Razem”;
  - BLIK ukryty w development build przy Stripe (SDK 0.81 go nie obsługuje).
- Braki API zgłoszone przez agentów (do rozważenia później):
  - `RentalSettlementView.card` bez identyfikatora karty;
  - `ReceiptView` bez hulajnogi i godzin, więc paragon dociąga przejazd;
  - saldo po przejeździe nie jest w `RentalView`;
  - brak anulowania płatności w toku przez klienta.

**Weryfikacja**
- Testy: core 120, shared 18, db 60, api 96 (w tym `payments.e2e.test.ts`, 21 testów). Scenariusze testu płatności:
  - karta i 3-D Secure, doładowanie i powtórzony webhook, BLIK z odmową i ponownym potwierdzeniem;
  - brak webhooka i sprawdzenie statusu;
  - przejazd z portfela z paragonem i VAT;
  - odmowa karty, `UNPAID`, blokada startu, równoległa spłata i spłata kartą;
  - przejazd kartą;
  - zwroty z portfela i na kartę z korektą;
  - korekta salda i uprawnienia ról;
  - zwrot salda i blokada usunięcia konta;
  - wersje cennika;
  - konfiguracja kluczy.
- `pnpm turbo run lint typecheck test build`: 25 z 25 zadań.
- **Przeglądarka, osobna baza podglądu** (API 3006 z własną kolejką pg-boss, bo atrapa trzyma stan w pamięci procesu; baza usunięta po teście):
  - **Aplikacja (375×812):** rejestracja, pusty portfel, dodanie karty 4242 po webhooku, doładowanie 50 zł, odmowa BLIK, zaległość na mapie, spłata kartą, paragon z VAT 2,36 zł od 12,60 zł, podsumowanie po spłacie.
  - **Panel (1440×900):** lista płatności z licznikami, panel boczny ze zdarzeniami operatora, szczegóły przejazdu z rozliczeniem i osią czasu `ENDED → UNPAID → ENDED`, zwrot części 5 zł na kartę zakończony po webhooku.

**Niesprawdzone**
- Stripe w trybie testowym (brak kluczy w `.env`; ścieżka Stripe ma tylko typy i atrapę w tym samym formacie zdarzeń).
- Natywne płatności (development build).
- Przejazd w przeglądarce z symulatorem (podgląd był bez MQTT; przejazd z rozliczeniem sprawdzają testy API).
- Panel w rolach Dyspozytor i Serwisant (sprawdzone testami API), tryb ciemny nowych ekranów.

**Dane testowe**
- W bazie deweloperskiej nie dodałem danych płatności. Agent panelu nie zapisywał nic w panelu.
- Serwer `next dev` na 3002 z innej sesji wpadał w pętlę przeładowań, gdy agent panelu budował panel w tym samym katalogu. Nie ruszałem go.

**Commit i CI**
- Pięć commitów iteracji 5 (`0660b55`–`c623ac1`); CI zielone za pierwszym razem (lint, typy, migracje na czystej bazie, testy, build).

## Plan iteracji 6: operacje i serwis (17 listopada 2026)

Plan: [iteracja 6](iteracje/iteracja-06-operacje-serwis.md). Etap planowania, bez kodu i bez makiet.

**Co powstało**
- Plan iteracji 6. Cel: zgłoszenia klientów i automatyczne, zadania serwisowe z magazynem części i powrotem hulajnogi do floty, reguły przejazdu przy utracie łączności i niskiej baterii, zdjęcie parkowania, powiadomienia push z szablonów edytowanych w panelu, symulator sterowany z panelu, opłata za odholowanie. Granice z iteracjami 7 (wydruki, pełny moduł treści) i 8 (raporty, wykresy na pulpicie), zakres z migracją 0008, kolejność kroków i scenariusz demo w 9 krokach.
- Stan wyjściowy spisany z kodu i migracji:
  - tabele zgłoszeń, zadań, części, plików, powiadomień i szablonów istnieją od migracji 0001–0002, ale nie mają wersji rekordu, historii, statusu dostarczenia ani procedury zużycia części;
  - `BATTERY_LOW` jest w typie zdarzeń, ale nikt go nie zapisuje;
  - symulator sterujemy plikiem `control.json`;
  - `expo-notifications` nie jest zainstalowane.
- Lista 12 brakujących makiet (7 panelu, 5 aplikacji) i 6 ADR-ów do napisania (0055–0060). ADR 0056 zmienia ADR 0042 w części naliczania przy utracie łączności.
- 12 pytań o wartości biznesowe (utrata łączności, niska bateria, zgłoszenia automatyczne, pilność i wyłączenie z ruchu, powrót do floty, reklamacje, opłata za odholowanie, wymiana baterii w symulatorze, zdjęcie parkowania, scenariusze symulatora, części, uprawnienia) i 8 decyzji zakresu z rekomendacją (D1–D8).

**Wnioski z przeglądu kodu, migracji i makiet**
- Dyspozytor nie ma dziś `service.manage`, więc nie założy zadania ze zgłoszenia (pytanie 12).
- Makieta `admin-zgloszenia` to tablica kolumn sprzed wzorca listy (ADR 0031), więc D3 wybiera między listą a tablicą.
- Klient nie zakończy dziś przejazdu przy hulajnodze offline: blokada nie przyjdzie, a po 10 s przejazd wraca do jazdy (`LOCK_FAILED`). Pytanie 1 to rozstrzyga.
- Expo Push wymaga projektu EAS i urządzenia z development build, więc w środowisku deweloperskim potrzebna jest atrapa jak przy SMS (D2).
- Długi z iteracji 4 i 5 (kolory warstw mapy floty, tekst o e-mailu w `profil-dane`) są w zakresie. Aktualizacja Next.js i `disableSPM` zostają decyzjami autora.

**Do zrobienia przed implementacją**
- Odpowiedzi autora na pytania i decyzje; makiety brakujących stanów; ADR-y 0055–0060.

**Odpowiedzi autora (18 listopada 2026)**
- Wszystkie rekomendacje D1–D8 i odpowiedzi na pytania 1–12 ([tabela w planie](iteracje/iteracja-06-operacje-serwis.md#odpowiedzi-autora-18-listopada-2026)).
- Otwarta od iteracji 3 decyzja o naliczaniu przy utracie łączności jest rozstrzygnięta: naliczanie trwa, a klient kończy przejazd na podstawie ostatniej znanej pozycji (nie starszej niż 2 min) w strefie parkowania. Bez powrotu łączności w 10 min przejazd kończy się automatycznie, a bez żądania klienta naliczanie staje po 30 min. Zapisze to ADR 0056.
- Opłatę za odholowanie pobiera operator, zaznaczając ją przy zdalnym zakończeniu poza strefą. Dyspozytor dostaje `service.manage` w migracji 0008.

**Makiety (18 listopada 2026)**
- 22 plansze w [`26-mobile-operacje` i `27-panel-serwis`](projekt/README.md#aplikacja-operacje-iteracja-6):
  - 12 aplikacji: zgłoszenie z przejazdu, potwierdzenie, moje zgłoszenia, zgłoszenie z odpowiedzią, zdjęcie parkowania (podgląd, błąd wysyłki, bez aparatu), zgoda na powiadomienia, ustawienia z wyłączonymi powiadomieniami, zakończenie bez łączności w strefie i poza nią, baner powiadomienia w wersji web;
  - 10 panelu: zgłoszenia z panelem bocznym, reklamacja z odpowiedzią, zadania serwisowe, zakończenie zadania, magazyn części z przyjęciem dostawy, karta hulajnogi z „Wyślij do serwisu”, szablony powiadomień, symulator, zdalne zakończenie z opłatą za odholowanie, pulpit „Wymaga uwagi”.

  Spis ekranów: 142. Plansze przygotowało dwóch agentów równolegle, a PNG wyrenderował Chrome headless (aplikacja 2×, panel 1×). Wszystkie PNG obejrzane.
- Nowe plansze zastępują `13-panel/admin-zgloszenia`, `admin-symulator` i `admin-pulpit`, a w części opłaty także `21-panel-przejazdy/przejazd-zakoncz-zdalnie`. Formularz zgłoszenia nazywa się „Zgłoś problem”, bo obejmuje reklamację opłaty.
- **Luki w schemacie wykryte przy projektowaniu, dopisane do zakresu migracji 0008:**
  - numer zgłoszenia z sekwencji;
  - kategorie `BILLING` i „Poza strefą” oraz rodzaj zgłoszenia automatycznego jako kolumna do indeksu częściowego;
  - odpowiedź dla klienta z czasem odczytu, `refunds.ticket_id`;
  - aktor „system” w dzienniku audytu (`staff_id` jest `NOT NULL`);
  - przyczyna stanu hulajnogi, cel zadania `RELOCATION`, ruchy magazynowe, wersje szablonów;
  - usuwanie zdjęć po 30 dniach bez łamania klucza obcego;
  - tryb zakończenia bez łączności z limitem 10 min dla `ENDING`.
- **Poprawki planu:** migracja 0002 już dodała `tickets.updated_at` i `version`; „Wymaga uwagi” to D1, nie D7.
- **Do rozstrzygnięcia w ADR 0055 i 0058:** magazyn w `service.manage` (Dyspozytor dostanie też przyjęcia), uprawnienie „Wyłącz z ruchu”, reklamacje tylko u Dyspozytora (Serwisant bez `rentals.manage`), dane klienta ukryte przed Serwisantem, kod SMS jako szablon z panelu.
- **Sprzeczności ze starszymi planszami do poprawy przy implementacji:**
  - `przejazd-lacznosc` ma wyszarzony „Zakończ”;
  - `przejazd-zdjecie` nie ma „Pomiń”;
  - `powiadomienia` pokazuje Live Activity i promocje spoza zakresu;
  - `profil-usterka` ma tytuł „Zgłoś usterkę” i „Zmień” przy hulajnodze z podsumowania;
  - `przejazd-konczenie` mówi, że zdjęcia nie ma;
  - `admin-hulajnoga` ma próg baterii 20% zamiast progu z cennika.

**ADR 0055–0060 (18 listopada 2026, zaakceptowane przez autora)**
- **Sprawdzone przed pisaniem:**
  - wersje starsze niż 3 dni: `@aws-sdk/client-s3` 3.1169.0, `@fastify/multipart` 10.1.8 (Fastify 5.x), `intl-messageformat` 12.1.5 z parserem 3.5.23 (12.2.0 z 17 listopada za świeża), `expo-server-sdk` 8.0.0 (Node ≥ 22.12); z `expo install` dla SDK 58: `expo-notifications` ~58.1.8, `expo-image-picker` ~58.0.10, `expo-image-manipulator` ~58.0.16;
  - dokumentacja Expo: token push wymaga `projectId` z EAS i nie działa w przeglądarce, Expo Go na Androidzie nie obsługuje powiadomień zdalnych od SDK 53, symulator iOS (Xcode 14+) je odbiera, potwierdzenia po 15 min (usuwane po 24 h), `DeviceNotRegistered` usuwa token, 100 wiadomości w żądaniu;
  - schemat: `audit_log.staff_id` jest `NOT NULL`, broker deweloperski jest anonimowy, komenda `lock` wygasa po 10 s.
- **0055 Zgłoszenia i serwis:** numer `Z-…` z sekwencji, kategorie `BILLING` i `OUT_OF_ZONE`, `auto_kind` z indeksem częściowym, odpowiedź dla klienta z czasem odczytu, `MAINTENANCE` przy pilnym zgłoszeniu albo zadaniu (w przejeździe przy jego zakończeniu), powrót do floty regułą w core i funkcją SQL z testem zgodności, przyczyna stanu hulajnogi, ruchy magazynowe przez procedury, aktor `SYSTEM` w dzienniku audytu, Dyspozytor z `service.manage`.
- **0056 Utrata łączności i bateria:** zmienia ADR 0042 i 0036. Zakończenie bez łączności z pozycji nie starszej niż 120 s w strefie parkowania, `lock` z ważnością 10 min, `END_UNCONFIRMED` po 10 min ze zgłoszeniem, `end_mode`, odcinki bez łączności liczone najwyżej 30 min, zdarzenie `MOVED_AFTER_END` bez automatycznej korekty, progi baterii z limitem 10 km/h przez uzgadnianie komend stref.
- **0057 Pliki:** wysyłka i odczyt przez API zamiast podpisanego adresu S3 (zmienia założenie z ADR 0024 i arc42 §6.4), sygnatura pliku, SHA-256, adresy odczytu z podpisem HMAC na 10 min, retencja 30 dni bez łamania kluczy obcych.
- **0058 Powiadomienia:** port `PushGateway` (atrapa domyślnie, Expo po konfiguracji), wpis `QUEUED` i zadanie pg-boss w transakcji zdarzenia, klucz idempotencji, tabela wersji szablonów, rejestr kodów i parametrów w `packages/shared`, walidacja ICU w core, kod SMS z szablonu, baner w wersji web przez Socket.IO.
- **0059 Symulator:** osobny kontrakt `asyncapi-symulator.yaml` (`simulator/control`, `simulator/control/result`), punkt API tylko w środowisku deweloperskim z `simulator.manage` i dziennikiem audytu, ACL brokera na demo, komenda urządzenia `battery_swapped` w kontrakcie MQTT 1.3.0.
- **0060 Odholowanie:** opłata jako część rozliczenia przejazdu (`rentals.towing_fee`, wpis `TOWING_FEE`, jedna płatność kartą na sumę, pozycja paragonu). Stawka VAT opłaty do sprawdzenia przez autora, bo może to być kara umowna bez VAT.

## Iteracja 6: implementacja (18 listopada 2026)

Plan: [iteracja 6](iteracje/iteracja-06-operacje-serwis.md), decyzje w [ADR 0055–0060](adr/README.md). Pracowali agenci etapami, każdy z raportem dla następnych: baza, core i shared, API w trzech częściach (A: przejazd, pliki; B: zgłoszenia, serwis; C: powiadomienia, symulator), symulator, a na końcu równolegle panel i aplikacja, każdy w swoim katalogu. Koordynator przeglądał raporty, dopisywał poprawki między etapami i domyka weryfikację techniczną.

**Baza (migracja 0008)**
- Nowe tabele `spare_part_movements` i `notification_template_versions`. Nowe wartości typów: kategorie `BILLING` i `OUT_OF_ZONE`, zdarzenia `BILLING_STOPPED` i `MOVED_AFTER_END`, wpis `TOWING_FEE`, komenda `BATTERY_SWAPPED`. Nowe typy: aktor dziennika, rodzaj zgłoszenia automatycznego, przyczyna stanu hulajnogi, ruch i powód korekty magazynu, tryb zakończenia, stan pliku i stan powiadomienia. Sekwencja numerów zgłoszeń od 1000.
- Nowych wartości typu nie wolno użyć w transakcji, która je dodaje. Widoki, funkcje SQL, indeksy i `CHECK` porównują je więc jako tekst, a procedury i wyzwalacze używają ich dopiero przy wykonaniu.
- Najważniejsze reguły:
  - aktor `SYSTEM` z `staff_id = NULL` w dzienniku audytu;
  - jedno otwarte zgłoszenie automatyczne danego rodzaju (wstawiane przez `ON CONFLICT … DO NOTHING`), pilność z kategorii w `CHECK`, `RESOLVED` jako stan końcowy;
  - wyzwalacz `scooters_status`: koniec rezerwacji albo przejazdu przy pilnym zgłoszeniu albo zadaniu daje `MAINTENANCE` z przyczyną i wpisem systemu `scooter.sent_to_service`. Wolną hulajnogę przełącza API (`fn_scooter_service_hold`), a po zmianie stanu odczytuje wynik, żeby nie dublować wpisu;
  - przejścia zadań w wyzwalaczu; anulowanie zwraca części;
  - magazyn przez cztery procedury z blokadą części, ruchy tylko do dopisywania;
  - `fn_scooter_return_blockers` (powrót do floty), `fn_dashboard_attention` (pulpit);
  - `end_mode`, `towing_fee`, rozliczenie i limit zwrotu z `TOWING_FEE`;
  - pliki ze stanem, SHA-256 i znacznikiem usunięcia;
  - powiadomienia z kodem szablonu, kanałem, stanem, kluczem idempotencji i treścią po renderowaniu; tokeny push z sesją; wersja szablonu zapisywana wyzwalaczem;
  - Dyspozytor z `service.manage`.
- 11 widoków list panelu i oś czasu zgłoszenia `v_ticket_timeline`.
- Dane startowe:
  - 8 części ze stanem przez `sp_part_receive`;
  - 7 szablonów w wersji 1;
  - przykładowe zgłoszenia i zadania na #0037–#0040 (#0038–#0040 w serwisie).
- Stan bazy: 54 tabele, 42 widoki, 21 funkcji, 18 procedur.

**Core i shared**
- **Core:**
  - zakończenie bez łączności (`canEndOffline`, `decideOfflineEnd`), akcja `END_UNCONFIRMED`;
  - liczniki z limitem 30 min na odcinek bez łączności;
  - progi baterii (`LOW` z cennika, `CRITICAL` 5% z limitem 10 km/h przez `desiredZoneControl`);
  - ruch po zakończeniu, blokada hulajnogi bez przejazdu;
  - odholowanie (`decideTowing`, pozycja `TOWING_FEE` w paragonie);
  - zgłoszenia (walidacja, pilność, zgłoszenia automatyczne, decyzja o zmianie statusu i odpowiedzi);
  - zadania, części i magazyn, powrót do floty;
  - szablony ICU (walidacja z wierszem i znakiem, renderowanie `pl`, wybór wysyłki według preferencji i tokenów).
- **Shared:**
  - rejestr szablonów `NOTIFICATION_TEMPLATES` (kanał, parametry z typami, ścieżka w aplikacji, preferencja);
  - schematy zgłoszeń, zadań, magazynu, plików i symulatora;
  - kontrakt MQTT 1.3.0;
  - zdarzenia Socket.IO zgłoszeń, zadań, powiadomień i symulatora;
  - definicje zasobów list (`operations.ts`, `notifications.ts`).
- Biblioteki w wersjach z ADR: `intl-messageformat` 12.1.5 z parserem 3.5.23 (core).

**API**
- **A: przejazd, pliki.**
  - `POST /files` z nowym dekoratorem `@CustomerOrStaffAuth`: operator potrzebuje `tickets.manage` dla zdjęcia zgłoszenia albo `rentals.manage` dla zdjęcia parkowania;
  - `GET /files/{id}?exp&sig` (`@Public`, podpis HMAC);
  - zdjęcie parkowania, zakończenie offline z `POSITION_STALE` i `OUTSIDE_PARKING`, zdalne zakończenie z `collectTowingFee`;
  - zadania `rental.offline-end-timeout`, `rental.offline-billing-stop`, `files.cleanup` (co godzinę), `files.retention` (raz na dobę);
  - `@aws-sdk/client-s3` 3.1169.0 i `@fastify/multipart` 10.1.8.
- **B: zgłoszenia, serwis, magazyn, pulpit.**
  - moduł `operations`: klient (`POST /tickets`, `GET /me/tickets`);
  - panel: zgłoszenia, zadania z „Moje zadania”, karta serwisowa hulajnogi, „Przywróć do floty”, „Wyłącz z ruchu”, magazyn z przyjęciem i korektą, lista plików, `GET /admin/dashboard/attention`;
  - zwrot z `ticketId` (`TICKET_RENTAL_MISMATCH`);
  - zgłoszenia automatyczne z telemetrii i z zakończenia przejazdu;
  - pokoje `tickets` i `service`.
- **C: powiadomienia, symulator.**
  - tokeny push, szablony z podglądem, wersją i przywróceniem, listy wysłanych i tokenów;
  - zadania `notification.send`, `notification.receipts` (15 min), `notifications.sweep` (co 5 min) i `rental.reservation-ending` (2 min przed końcem rezerwacji);
  - kod SMS z szablonu `login_code`;
  - `POST /admin/simulator/commands` (202) i `GET /admin/simulator/status`; pokój `simulator`;
  - `expo-server-sdk` 8.0.0.

  Wpięte kody: `ticket_received`, `ticket_status_changed` (cztery miejsca), `battery_low`, `ride_ended` (portfel przy zakończeniu, karta po paragonie), `payment_failed`, `reservation_ending`.
- Kontrakty: `pnpm api:openapi`, Socket.IO 1.4.0, MQTT 1.3.0, kontrakt symulatora 1.0.0.

**Symulator**
- Kanał `simulator/control` z wynikiem na `simulator/control/result`. Wyniki są zapamiętane po `commandId`, bo QoS 1 może dostarczyć polecenie dwa razy.
- Stan na `simulator/status` co 10 s, a co 2 s, gdy trwa scenariusz z postępem.
- Scenariusze: rozłączenie i powrót z buforem trasy, milczenie, rozładowanie, jazda do strefy albo punktu, wjazd w strefę zakazu, przerwanie.
- Jeden scenariusz na hulajnogę (`SCENARIO_ACTIVE`, `NO_SCENARIO`). Plik `control.json` i MQTT trafiają do tej samej obsługi, a wygrywa ostatnie polecenie.
- Komenda `battery_swapped` ustawia baterię na 100% i przerywa rozładowanie.

**Decyzje podjęte przy implementacji**
- **Limit potwierdzenia komend** liczy się od `expires_at`, nie od `sent_at` (indeks `scooter_commands_pending_expiry_idx`). Inaczej `lock` przy zakończeniu bez łączności (10 min) dostałby `TIMEOUT` po 10 s.
- **Komendy systemu** (`lock` hulajnogi bez przejazdu, `battery_swapped`) idą przez `CommandsService.sendSystem`, bez wpisu w dzienniku audytu.
- **Adres odczytu pliku** jest względny (`/files/{id}?exp=…&sig=…`), a klienci doklejają adres API. Sekret podpisu pochodzi z `JWT_SECRET` z prefiksem `files:`.
- **Zgłoszenie `OFFLINE`:**
  - zadanie `tickets.offline-check` w kolejce `short` z kluczem singletonu na hulajnogę, planowane poza transakcją;
  - planuje je tylko zmiana online → offline, nie powtórzony status po restarcie API.

  `BATTERY_CRITICAL` i `OUT_OF_ZONE` powstają w transakcji zakończenia, przed zwolnieniem hulajnogi.
- **Powrót do floty po `BATTERY_SWAP`** liczy przeszkody z prawdziwej telemetrii (pierwsza wersja zakładała baterię 100%, niezgodnie z ADR 0059; poprawione po przeglądzie, niżej). Hulajnoga z baterią poniżej progu zostaje w serwisie z przyczyną `BATTERY_BELOW_THRESHOLD` i wraca sama po odczycie nowej baterii. Otwarte pilne zgłoszenie bez zadania blokuje powrót (przeszkoda `URGENT_TICKET`).
- **Bez `users.read`** widoki zgłoszeń i powiadomień nie mają imienia ani telefonu klienta (panel pokazuje „Klient”), a filtr i sortowanie po tych polach dają `403`.
- **Socket.IO:** `notification.created` idzie po `SENT` i po `SKIPPED` z `NO_PUSH_TOKEN`, więc wersja web bez tokenu też dostaje baner.
- **Powiadomienia:**
  - `payload` to `{ params, path }`;
  - API formatuje numery (R-51858, #0037, Z-1042) i kwoty (`formatPln`) przed renderowaniem;
  - brak szablonu daje `TEMPLATE_MISSING` (503);
  - `ride_ended` ma w rejestrze i w danych startowych parametry `towingFee` i `hasTowingFee` (ADR 0060 chce opłaty w powiadomieniu).
- **Tokeny push:** wylogowanie usuwa tokeny rodziny sesji, a rotacja tokenu odświeżającego przenosi je na nową sesję.
- **Symulator w API:**
  - przy `SIMULATOR_CONTROL_ENABLED=false` punkty zwracają 404, a subskrypcja `FORBIDDEN`;
  - brak publikacji w 5 s daje `SIMULATOR_UNAVAILABLE` (503);
  - stan podaje 10 ostatnich poleceń z dziennika audytu; wyniki są tylko w pamięci API.
- **Aplikacja:** `expo-notifications` ~58.1.9 z `expo install` (11 listopada, starsza niż 3 dni), a ADR 0058 sprawdzał ~58.1.8.

**Panel**
- **Nawigacja:**
  - Pulpit;
  - grupa Serwis: Zgłoszenia z licznikiem nowych, Zadania, Części;
  - Powiadomienia w Konfiguracji;
  - Symulator w „Analiza”, tylko z `simulator.manage` i przy włączonym sterowaniu;
  - pozycje 36 px.

  Jedno połączenie Socket.IO na kartę z pokojami (`lib/realtime.ts`).
- **Ekrany:**
  - zgłoszenia ze szczegółami i osią czasu;
  - zadania z „Moje zadania”, nowym zadaniem i zakończeniem;
  - części z przyjęciem, korektą i ruchami;
  - karta hulajnogi z zakładkami Przegląd i Serwis, „Wyślij do serwisu”, „Przywróć do floty”, „Wyłącz z ruchu”; przyczyna stanu na liście floty;
  - szablony z edytorem ICU, wysłane powiadomienia, tokeny push;
  - symulator;
  - okno zdalnego zakończenia z opłatą, karta „Zakończenie”, nowe zdarzenia na osi przejazdu, `TOWING_FEE` w księdze i paragonie;
  - `/admin` jako pulpit „Wymaga uwagi” (bez `dashboard.read` przekierowanie na mapę);
  - dziennik audytu z filtrem aktora.
- Dług z iteracji 4: kolory warstw mapy floty poprawione. `pl.json` +1051 kluczy, usunięty `rentals.end.noParkingFee`.
- **Odstępstwa od makiet:**
  - bez „Eksportuj XLSX”, Raportów i Wydruków w nawigacji (iteracje 7–8);
  - wspólna lista: „Wszystkie” zawsze pierwsze, domyślne „Otwarte” i „Do zrobienia” tylko przy pierwszej wizycie bez filtrów, nagłówków nie da się wyrównać do prawej;
  - zgłoszenia: dodatkowe pole „Notatka wewnętrzna”; karta klienta bez salda i liczby przejazdów; bez `staff.read` lista przypisania to „ja” i bieżący przypisany, bez liczby zadań;
  - karta hulajnogi: tylko zakładki Przegląd i Serwis, bez „Dzwonek” i „Zablokuj”, bez „km od ostatniego serwisu”, jeden render dla wszystkich miniatur, cel przewiezienia tylko strefa parkowania (bez punktu na mapie);
  - okno zakończenia zadania: zdanie o zgłoszeniu warunkowe (panel nie wie, czy to ostatnie zadanie);
  - szablony: bez „Porównaj”, szybkie liczby 1, 3, 5 i 22;
  - symulator: bez „tempo 1×” i numeru przejazdu w scenariuszu, punkt celu wpisywany jako szerokość i długość;
  - odholowanie: bez ulicy i odległości do strefy, bez stawki VAT w pozycji paragonu;
  - pulpit: wyszukiwarka tylko przekierowuje, odnośnik krytycznej baterii przez filtr floty, odnośnik nieudanych płatności filtruje po `createdAt`, a baza liczy po `updated_at`.
- **Build:** pierwszy `next build` kończy się kodem 1 tylko przez komunikat Next.js o znanej podatności, jak w iteracjach 4 i 5.

**Aplikacja**
- **Trasy:** `/zglos` (z podsumowania, z karty hulajnogi bez „Rozliczenie”, z Moich zgłoszeń ze „Zmień”), `/zglos/wyslane`, `/zgloszenia`, `/zgloszenie/[id]`, `/zdjecie/[id]`, `/powiadomienia`.
- **Zdjęcie parkowania:** aparat z „Pomiń”, podgląd, błąd wysyłki, bez aparatu i w wersji web wybór pliku, wariant wymagany bez „Pomiń”.
- **Zgoda na powiadomienia:** raz, przed pierwszą rezerwacją albo startem; w wersji web jej nie ma.
- **Ekran jazdy:**
  - offline z aktywnym „Zakończ”, odmowy `OUTSIDE_PARKING` i `POSITION_STALE`, zatrzymane naliczanie;
  - bateria `LOW` i `CRITICAL` z „Prowadź do strefy”;
  - zakończenie bez łączności i panel „Przejazd się kończy” na mapie.
- **Powiadomienia:**
  - token przy starcie, kanał `default`, usunięcie tokenu przy wylogowaniu;
  - dotknięcie otwiera `data.path`, także po zimnym starcie; na ekranie jazdy ukryte;
  - ustawienia z paskiem wyłączonych powiadomień;
  - baner w wersji web na 6 s z `notification.created`.

  Bez `projectId` z EAS aplikacja nie pobiera tokenu i nie zgłasza błędu.
- Odholowanie w podsumowaniu, historii, portfelu i paragonie.
- Dług z iteracji 5: usunięta obietnica e-maili w `profil/dane` i w rejestracji (`profile.lead`).
- Zależności z `expo install`: `expo-notifications` ~58.1.9, `expo-image-picker` ~58.0.10, `expo-image-manipulator` ~58.0.16, wtyczki w `app.json`. `pl.json`: 706 → 880 kluczy.
- **Odstępstwa od makiet:**
  - `zgloszenie-szczegoly`: wiersze zwrotu i korekty paragonu dodał koordynator po zmianie API (niżej);
  - baner bez zamykania gestem i bez oznaczania odczytu (brak punktu API);
  - niska bateria podaje procent zamiast kilometrów;
  - aparat bez latarki;
  - ekrany bez makiety: arkusz „Zmień”, panel na mapie przy kończeniu bez łączności, wybór aparat albo galeria;
  - „Płacisz do HH:MM” liczone z liczników;
  - bez wejścia „zgłoś w trakcie jazdy” (D5) i wariantu potwierdzenia w trakcie przejazdu;
  - kolejność komunikatów na ekranie jazdy: offline, zatrzymanie strefy, dojazd do strefy, chwilowy, bateria, wolna jazda.

**Poprawki koordynatora**
- **Zdjęcie parkowania w `ENDING`:** API przyjmuje je już w `ENDING` przy `CUSTOMER_OFFLINE`, bo klient nie czeka na blokadę (do 10 min). Aplikacja ma jeszcze obejście sprzed tej zmiany, do uproszczenia.
- **Zwrot w zgłoszeniu klienta:** widok zgłoszenia klienta (`CustomerTicketView.refund`) podaje kwotę zwrotu i paragon korygujący, a ekran zgłoszenia w aplikacji pokazuje je w karcie „Odpowiedź”. Etykieta to „Zwrócono” zamiast „Zwrot do portfela” z makiety, bo zwrot za przejazd kartą wraca na kartę.
- **„Poniżej minimum”:** core liczył `<=`, a lista magazynu (`v_spare_part_list`) `<`. Core liczy teraz `<`, jak lista. Starszy widok `v_low_stock_parts` z migracji 0002 liczy `<=` i zostaje (wykonanej migracji nie zmieniamy); ujednolicenie przy raporcie części w iteracji 8 (arc42 §11).

**Poprawki po przeglądzie**

Przegląd kodu iteracji 6 znalazł 16 błędów (A–P). Wszystkie potwierdziły się w kodzie poza M (opis niżej). Zmiany w bazie są w migracji `0009_operations_fixes.sql`, bo 0008 jest już wykonana.
- **A. Hulajnoga odblokowana bez przejazdu w serwisie:**
  - reguła `shouldLockIdleScooter` działa też w `MAINTENANCE` i `RETIRED`, bo zakończenie przejazdu może od razu założyć zadanie `RELOCATION` albo `BATTERY_SWAP`;
  - wyjątek: operator odblokował hulajnogę z panelu. Liczy się ostatnia potwierdzona komenda `lock`/`unlock` bez przejazdu, nowsza niż koniec przejazdu. Panel wysyła `unlock` tylko w `MAINTENANCE`, a komenda z panelu zapisuje teraz `issued_by_staff`;
  - po odrzuconej albo niepotwierdzonej blokadzie systemu kolejna próba najwcześniej po 5 min (`IDLE_LOCK_RETRY_MS`), bez pętli komend;
  - zdalne zakończenie hulajnogi offline wysyła `lock` ważny 10 min, jak zakończenie klienta offline (`decideRemoteEnd` z `commandTtlMs`).
- **B. Formularz floty a przyczyna stanu.** Zmiany stanu w PATCH i DELETE idą przez `fleetFormStatusChange` w core:
  - `MAINTENANCE → AVAILABLE` według reguły powrotu do floty (`RETURN_TO_FLEET_BLOCKED`);
  - `→ MAINTENANCE` z przyczyną z `fn_scooter_service_hold` albo `OTHER`;
  - `→ RETIRED` (także DELETE) jak „Wyłącz z ruchu”: nie przy otwartych zadaniach, z powodem `OTHER`, bo formularz nie pyta o powód.

  Wyzwalacz `scooters_status` (0009) dopasowuje przyczynę, gdy stan zmienia się bez jawnej przyczyny. `scooters_status_reason_matches` daje `VALIDATION_FAILED` zamiast błędu 500.
- **C. Przywrócenie do floty z otwartym pilnym zgłoszeniem:** nowa przeszkoda `URGENT_TICKET` (pierwsza) w core, w `fn_scooter_return_blockers` i w shared. Okno zakończenia zadania pomija zgłoszenie, które to zakończenie rozwiąże.
- **D. Szablon `login_code`:**
  - parametry wymagane w rejestrze (`code`, `ticketNumber`, kwota w `payment_failed`); ich brak daje `TEMPLATE_MISSING_PARAM`;
  - migracja 0009 wstawia szablony wszystkich kodów (`ON CONFLICT DO NOTHING`, wersja 1 z wyzwalacza);
  - treść SMS renderuje się przed zapisem kodu, więc błąd szablonu nie zużywa limitu kodów.
- **E. Wyścig przypięcia pliku:** stan przypięcia sprawdza osobna instrukcja po `FOR UPDATE`. Do tego unikalne indeksy `rentals_parking_photo_unique` i `ticket_photos_file_unique` (`FILE_ALREADY_ATTACHED`).
- **F. Usuwanie pliku a przypięcie:** plik dostaje `DELETED` w transakcji z blokadą i ponownym sprawdzeniem warunku (`claimForDeletion`), a obiekt znika z magazynu po zatwierdzeniu. Dotyczy panelu, `files.cleanup` i `files.retention`. Błąd magazynu zostawia najwyżej osierocony obiekt, nigdy plik przypięty bez obiektu.
- **G. Retencja:** pomija też zdjęcie parkowania przejazdu, który ma zgłoszenie (dowód w reklamacji).
- **H. Podwójny push:** `notifications.claimed_at` i przejęcie wiersza jednym `UPDATE` przed wysyłką; ponowne przejęcie po 5 min, zwolnienie po błędzie. `notifications.sweep` ma `try/catch` na każdy wiersz.
- **I. Wymiana baterii bez założenia 100%:**
  - zakończenie `BATTERY_SWAP` liczy przeszkody z telemetrii;
  - moduł Telemetria po zapisie partii z odczytem bieżącym przywraca hulajnogę z przyczyną `BATTERY_BELOW_THRESHOLD` (bez innych przeszkód) do floty z wpisem systemu `scooter.returned_to_fleet` (`reason: BATTERY_RECOVERED`);
  - okno zakończenia w panelu mówi, że hulajnoga wróci po odczycie nowej baterii.
- **J. Widoki zakończonych przejazdów:** stany końcowe (`ENDED`, `UNPAID`, `EXPIRED`, `UNLOCK_FAILED`) pokazują liczniki i kwotę z wiersza przejazdu (`rentalFigures` w core), nie przeliczone nowymi regułami.
- **K. `MOVED_AFTER_END` po przewiezieniu przez serwis:** odczyty po zakończeniu liczą się do startu zadania serwisowego albo ręcznego przejścia do `MAINTENANCE` po zakończeniu. Przejście do serwisu w transakcji zakończenia granicy nie ustawia.
- **L. Próg `LOW`:** liczy się poniżej `min_battery_pct` (start wymaga baterii co najmniej na progu), a `CRITICAL` zostaje na 5% i poniżej (pytanie 2: „przy 5% zwalnia”).
- **M. Powtórzone `photoIds`:** znalezisko się nie potwierdziło. `uniquePhotos` odrzucał duplikaty przed pętlą (`VALIDATION_FAILED`, 400). Dopisany test i mapowanie `ticket_photos_pkey` na `FILE_ALREADY_ATTACHED`.
- **N. Ręczne `RESOLVED` pilnego zgłoszenia:** ADR 0055 przewiduje automatyczny powrót tylko po ostatnim zadaniu. Hulajnoga zostaje więc w `MAINTENANCE`, ale z przyczyną z reguły powrotu (`reasonAfterUrgentTicketResolved`), a bez przeszkód z `OTHER`. Do tego wpis systemu `scooter.kept_in_service`. „Przywróć do floty” już przechodzi.
- **O. Zdjęcia w widoku klienta:** tylko zdjęcia z `uploaded_by` klienta.
- **P. Dane operatorów i płatności:**
  - `ticket.updated` w pokoju klienta bez `assigneeId` (osobny komunikat `CustomerTicketUpdated` w kontrakcie Socket.IO);
  - bez `payments.read` zgłoszenie nie ma kwoty zwrotów (`refundedAmount: null`) ani wpisów zwrotów na osi czasu, a filtr i sortowanie po kwocie dają `403`.
- **Kolizja z przejazdami pokazowymi symulatora:** przy `SIM_RIDES_PER_HOUR > 0` symulator jedzie bez przejazdu w API, więc reguła z A blokuje taką hulajnogę przy pierwszym odczycie bieżącym (tak było już dla `AVAILABLE`, teraz także w serwisie). Przejazdy pokazowe mają sens tylko bez API albo na osobnym brokerze (uwaga w `CLAUDE.md`).
- **Weryfikacja poprawek:** `pnpm lint` i `pnpm typecheck` czyste; testy core 176, shared 32, symulator 54, db 71, api 185. `pnpm db:migrate` i `pnpm db:pull` wykonane na bazie deweloperskiej.

**Potrzebne zmiany odłożone**
- **Panel (API i shared):**
  - `statusReason` w `TicketAdminDetails`, statystyki klienta w zgłoszeniu;
  - `scooter.sent_to_service` i `scooter.returned_to_fleet` w `v_ticket_timeline`;
  - przebieg i „ostatnie zadanie” w `ServiceTaskDetails`;
  - lista wykonawców bez `staff.read`;
  - sortowanie po zgłaszającym mimo braku `users.read`;
  - ulica, odległość do strefy i VAT przy odholowaniu;
  - tempo i numer przejazdu w stanie symulatora;
  - porównanie wersji szablonów;
  - zdarzenie `payment.updated`.
- **Aplikacja (API i shared):**
  - punkt odczytu powiadomienia (baner i lista);
  - chwila żądania zakończenia i zasięg w `RentalView`;
  - `parkingPhotoRequired` w `RentalHistoryItem`;
  - usunięcie obejścia zdjęcia w `ENDING`.

**Weryfikacja**
- Testy po etapach: core 172, shared 32, db 69, api 177, symulator 54. Nowe testy API:
  - `rental-rules.e2e.test.ts`, `files.e2e.test.ts`;
  - `tickets.e2e.test.ts`, `service.e2e.test.ts` (pomocnik `operations-helpers.ts`);
  - `notifications.e2e.test.ts`, `simulator.e2e.test.ts`.

  Końcowy przebieg po poprawkach z przeglądu (`pnpm lint && pnpm typecheck && pnpm test && pnpm build`): wszystko przechodzi; testy core 176, shared 32, symulator 54, db 71, api 185.
- Panel: lint, typy i build przechodzą. Aplikacja: lint, typy i `expo export --platform web` (39 tras) przechodzą.

**Niesprawdzone**
- Panel i aplikacja w przeglądarce sprawdzone tylko częściowo (koordynator, API z buildu na 3001, panel z `next start` na 3006, wersja web aplikacji na 8082; konfiguracje `api-local`, `web-start`, `mobile-web-local` w `.claude/launch.json`):
  - panel: pulpit „Wymaga uwagi”, lista zgłoszeń z panelem bocznym, „Utwórz zadanie” ze zgłoszenia, zadanie (rozpoczęcie, część z magazynu ze spadkiem stanu, okno zakończenia z przeszkodami powrotu i propozycją wymiany baterii), szablony powiadomień, lista „Wysłane” (powiadomienia `ticket_status_changed` pominięte bez tokenu);
  - aplikacja: logowanie kodem z szablonu `login_code` (log API), „Moje zgłoszenia” i szczegóły zgłoszenia; poprawka: notka „Odpowiemy w powiadomieniu.” znika przy zgłoszeniu rozwiązanym bez odpowiedzi;
  - `next dev` na 3002 z innej sesji przeładowywał się w pętli, dlatego panel z buildu.
- Niesprawdzone w przeglądarce: symulator z panelu (symulator z innej sesji był offline po restarcie Dockera), zakończenie bez łączności, zdjęcie parkowania, baner w wersji web, zdalne zakończenie z opłatą za odholowanie.
- Expo Push na urządzeniu (brak `projectId` i development build), aparat natywny.
- Integracja z SeaweedFS poza testem, który działa przy dostępnym `S3_ENDPOINT`.

**Sprawy dla autora**
- Restart API na 3001 (`nest start --watch` z innej sesji), żeby działały nowe trasy.
- `eas init` dla `projectId`, a dla prawdziwego push także development build i poświadczenia FCM i APNs.
- Aktualizacja Next.js 16.4.4 (komunikat o podatności przy buildzie).
- Konto Stripe w trybie testowym (bez zmian od iteracji 5).
- Stawka VAT opłaty za odholowanie (może to być kara umowna bez VAT, ADR 0060).
- Szablon `ride_ended` w istniejącej bazie deweloperskiej nie używa `towingFee` i `hasTowingFee`, bo dane startowe nie nadpisują szablonów. Treść do zmiany w panelu (Powiadomienia → Szablony) według `packages/db/src/seed.ts`.

**Uwagi**
- Agent panelu uruchomił `pkill -x cat` dla bieżącego użytkownika. Mogło to zamknąć procesy `cat` innych sesji; serwerów API, panelu i symulatora nikt nie restartował.

**Wypchnięcie (18 listopada 2026)**
- Siedem commitów iteracji 6 (`20d0f1f`…`44315da`) na `main`; CI zielone na `44315da`.

## Opłata za odholowanie jako kara umowna (18 listopada 2026)

**Decyzja autora:** opłata za odholowanie może być karą umowną (art. 483 Kodeksu cywilnego), więc nie podlega VAT. ADR 0060 dawał jej stawkę VAT przejazdu i zostawiał to pytanie otwarte; rozstrzyga je [ADR 0061](adr/0061-oplata-za-odholowanie-jako-kara-umowna.md) (zmienia ADR 0060 i 0052). Księga, płatność kartą na całą kwotę i limit zwrotu zostają jak w ADR 0060.

**Zmiany**
- **Baza (migracja `0010_towing_fee_outside_vat.sql`):**
  - `receipt_items.vat_rate` dopuszcza `NULL` („nie podlega VAT”, w dokumencie „np.”);
  - `v_receipt_list` (te same kolumny co w 0007): `vat_amount` to suma VAT liczonego osobno dla każdej stawki (`fn_vat_from_gross` na sumie brutto grupy, `NULL` bez VAT), `vat_rate` to stawka pozycji z VAT, gdy jest jedna;
  - `sp_issue_receipt` odrzuca korektę, po której któraś grupa stawek paragonu (sprzedaż plus wszystkie korekty) byłaby ujemna, także ze stawką spoza paragonu (`RECEIPT_CORRECTION_EXCEEDS`). Wcześniej pilnował tylko sumy dokumentu.
  - Inne widoki i funkcje nie czytają `receipt_items.vat_rate` (sprawdzone w 0007–0009 i w repozytoriach); liczby tabel, widoków, funkcji i procedur bez zmian.
- **Core:** `ReceiptItem.vatRate: number | null`; `rideReceiptItems` daje `TOWING_FEE` bez stawki; nowe `receiptVatGroups` (grupy w kolejności pierwszego wystąpienia stawki); `receiptTotals` sumuje VAT grup; `correctionItems(kwota, pozycje sprzedaży, wcześniejsze korekty)` dzieli zwrot proporcjonalnie do kwot pozostałych w grupach, zaokrąglenie połowa w górę, reszta do ostatniej grupy, jedna pozycja `REFUND` na grupę z niezerowym udziałem. Paragon z jedną stawką daje te same kwoty co wcześniej.
- **Repozytorium i API:** `saleReceipt` blokuje paragon sprzedaży (`FOR UPDATE`) i zwraca kwoty pozycji i wcześniejszych korekt, więc równoległe korekty liczą udziały od aktualnych kwot; `issueCorrection` przekazuje je do `correctionItems`. Widok paragonu (klient i panel) ma `vatGroups` (`{ vatRate, gross, vat }`, kolejność pozycji), a `ReceiptItemView.vatRate` może być `null`. `pnpm api:openapi` bez zmian (odpowiedzi paragonu nie są w kontrakcie).
- **Panel:** pozycja bez VAT ma opis „1 × 20,00 zł · VAT np.”, podsumowanie pokazuje VAT każdej stawki i wiersz „Nie podlega VAT (np.)” z kwotą brutto. Teksty: okno zdalnego zakończenia („jako karę umowną bez VAT”), podpowiedzi cennika i notka VAT w cenniku, podgląd cennika klienta.
- **Aplikacja:** paragon jak w panelu (opis pozycji z „VAT np.”, VAT grupami, wiersz poza VAT), notka paragonu i cennik bez sugestii, że opłata zawiera VAT; usunięty klucz `receipt.vatNoRate`.
- **Paragony sprzed zmiany** (odholowanie ze stawką przejazdu) zostają bez zmian; ich korekty liczą się jedną grupą 23% jak wcześniej.

**Odstępstwa od makiet:** paragon w makietach `paragony-lista` i `paragon` ma jeden wiersz VAT; przy pozycji poza VAT dochodzi wiersz „Nie podlega VAT (np.)”, a opis pozycji ma „VAT np.” zamiast stawki. Lista paragonów nie pokazuje VAT, więc bez zmian.

**Weryfikacja:** `pnpm db:migrate` i `pnpm db:pull` na bazie deweloperskiej (różnica schematu: `receipt_items.vat_rate` bez `notNull`, nowa treść `v_receipt_list`); `pnpm lint`, `pnpm typecheck`, `pnpm test` (core 181, shared 32, symulator 54, db 71, api 185) i `pnpm --filter @hulajnogi/web build` przechodzą. Nowe i zmienione testy: core (VAT grupami, korekta proporcjonalna, kolejne korekty, reszta groszowa, paragon sprzed zmiany), db (widok z grupą 23% i `NULL`, korekta tylko poza VAT, odrzucenie przekroczenia grupy i obcej stawki), api (zdalne zakończenie z opłatą z portfela i kartą: `TOWING_FEE` bez stawki, VAT tylko od przejazdu, zwrot częściowy i pełny z pozycjami korekty w dwóch grupach). Panelu i aplikacji nie oglądano w przeglądarce.

**Po iteracji 6: sprawy autora (18 listopada 2026)**
- Serwery deweloperskie zrestartowane z tej sesji: API (`nest start --watch`, 3001), symulator (strefy z API, 40 z 40 hulajnóg połączonych), panel (`next dev`, 3002). Konfiguracje `api` i `simulator` dopisane do `.claude/launch.json`.
- Aktualizacja Next.js 16.4.4 → 16.4.6 (decyzja autora). Wersje do 16.4.4 mają dwie podatności średniej wagi w `use cache` (GHSA-vc7v-qv4w-wrv8, GHSA-mfr8-8qww-v76h; poprawka od 16.4.5). 16.4.6 ma 9 dni, build panelu przechodzi bez komunikatu o podatności.
- Stawka VAT opłaty za odholowanie rozstrzygnięta: kara umowna poza VAT (ADR 0061, wpis wyżej).
- `eas init` zostaje po stronie autora (interaktywne logowanie do konta Expo); Stripe na koniec projektu.
- `eas init` (18 listopada 2026): projekt EAS `@fifi3303/hulajnogi` założony przez autora. Polecenie uruchomione w katalogu głównym utworzyło tam własny `app.json` z `projectId`; identyfikator i `owner` przeniesione do `apps/mobile/app.json`, a zbędny plik usunięty. `expo config` zwraca `projectId`, więc aplikacja może pobrać token push na development build (nadal potrzebne poświadczenia FCM i APNs).

## Plan iteracji 7: treści i wydruki (18 listopada 2026)

Plan: [iteracja 7](iteracje/iteracja-07-tresci-wydruki.md). Etap planowania, bez kodu i bez makiet.

**Co powstało**
- Plan iteracji 7. Cel: bloki treści w sekcjach strony i aplikacji, FAQ, aktualności z planowaną publikacją, biblioteka mediów i dane firmy w panelu; strona promocyjna z treści z bazy (z dokumentami, aktualnościami i `/h/{numer}`); szablony DOCX z wersjami, walidacją i aktywacją, wydruki DOCX i PDF z kart przejazdu, zadania, hulajnogi i paragonu, paragon PDF w aplikacji; Gotenberg i port `DocumentRenderer`. Granica z iteracją 8 (raporty, ExcelJS, eksport list), zakres migracji 0011, kolejność kroków i scenariusz demo w 10 krokach.
- Stan wyjściowy spisany z kodu i migracji:
  - tabele treści, mediów, szablonów i wygenerowanych dokumentów istnieją od migracji 0002, ale są puste i nie mają punktów API (poza dokumentami prawnymi z iteracji 2);
  - `fn_content_revision()` jest, ale `ETag` treści i zdarzenia `content.updated` nie ma;
  - strona promocyjna to szkielet z dwoma tekstami z `messages/pl.json`.
- 12 brakujących makiet w czterech katalogach: `28-panel-tresci`, `29-panel-wydruki`, `30-strona-tresci`, `31-mobile-tresci`.
- 8 ADR-ów do napisania (0062–0069; 0069 tylko, jeśli eksport danych zostanie w zakresie), 14 pytań do autora i 8 decyzji z rekomendacją (D1–D8), lista sprawdzeń przed ADR-ami.

**Wnioski z przeglądu kodu, migracji i makiet**
- **Kod QR na naklejce a ADR 0030.** ADR 0041 zapowiada naklejkę z kodem QR jako wydruk z szablonu, a ADR 0030 wyklucza obrazy zmienne w DOCX (moduł obrazów docxtemplater jest płatny). D5 proponuje naklejkę jako PDF z HTML przez Chromium w Gotenbergu.
- **Podpisane adresy plików a cache.** Adres odczytu z ADR 0057 jest ważny 10 min, a strona z cache i aplikacja z pamięcią treści potrzebują stałych adresów grafik. D3 proponuje publiczne adresy dla celu `MEDIA` (zmiana ADR 0057 w tej części).
- **Build w CI bez API.** `pnpm build` w CI buduje panel bez działającego API, więc strona czytająca treści z API nie może wymagać ich w czasie budowania (D2, ADR 0065).
- **Wersja Gotenberga.** ADR 0029 zakłada linię 9.x; przed ADR 0066 trzeba sprawdzić, która linia jest aktualna. Gotenberga nie ma jeszcze w `infra/`.
- **Dwa parsery Markdown** (podgląd w panelu i `components/markdown.tsx` w aplikacji) obsługują różne podzbiory składni; strona byłaby trzecim. ADR 0063 proponuje jeden parser do drzewa elementów w `packages/shared`, bez HTML, więc bez sanityzacji.
- **Eksport danych klienta** nie pasuje do `generated_documents`, bo `template_version_id` jest `NOT NULL`; pytanie 14 i migracja 0011 rozstrzygają formę.
- **Dane sprzedawcy** są w konfiguracji API (`SELLER_*`), a kontakt pomocy i marka w `pl.json` aplikacji jako wartości w nawiasach; pytanie 13 proponuje tabelę danych firmy.
- **Seed z plikami.** Media i szablony startowe wymagają zapisu w SeaweedFS przez seed (dziś seed pisze tylko do bazy); testy API czytają szablony z repozytorium do pamięci.
- **Treści w aplikacji bez sieci.** ADR 0027 zakłada pamięć treści na urządzeniu, a aplikacja nie ma modułu do jej przechowania ani modułów do pobrania i udostępnienia PDF.
- **Makiety:** zakładki Treści (Bloki treści, FAQ, Aktualności, Media) i pozycja „Wydruki” w nawigacji są na planszach od iteracji 2, ale bez ekranów. Strona `14-strona` nie ma aktualności, stron dokumentów ani `/h/{numer}`. `konto-zasady` ma ikony przy zasadach, a implementacja numery.
- **Uprawnienia:** zapis treści ma tylko Administrator (Dyspozytor ma `content.read`); pytanie 6 proponuje rolę Redaktor.
- **Drobna niespójność poza zakresem:** `eclipse-mosquitto:2` i `postgis/postgis:16-3.4` w `infra/` to tagi ruchome, choć `CLAUDE.md` mówi o przypiętych obrazach.

**Do zrobienia przed implementacją**
- Odpowiedzi autora na pytania 1–14 i decyzje D1–D8.
- Makiety brakujących stanów w czterech katalogach.
- Sprawdzenia przed ADR-ami (wersje starsze niż 3 dni): Gotenberg (tag, arm64, Inter, blokada zasobów zewnętrznych), docxtemplater (wersja, licencja, ESM, moduł inspekcji, darmowe moduły obrazów), parser Markdown, cache i odświeżanie w Next.js 16.4.6, moduły Expo z `expo install`.
- ADR 0062–0069.

**Odpowiedzi autora (18 listopada 2026)**
- Wszystkie rekomendacje: pytania 1–14 i decyzje D1–D8 ([tabela w planie](iteracje/iteracja-07-tresci-wydruki.md#odpowiedzi-autora-18-listopada-2026)).
- Cztery wydruki z szablonem startowym (paragon z korektą, potwierdzenie przejazdu, protokół serwisowy, karta hulajnogi), nowa rola „Redaktor”, „Pobierz moje dane” w tej iteracji (ADR 0069 powstaje), naklejka QR jako PDF z HTML.

**Makiety (18 listopada 2026)**
- 30 plansz w [`28-panel-tresci`, `29-panel-wydruki`, `30-strona-tresci` i `31-mobile-tresci`](projekt/README.md#panel-operatora-treści-i-wydruki-iteracja-7):
  - 9 plansz treści w panelu (bloki, edycja bloku, sekcja-lista, FAQ, aktualności, media, wysyłka, wybór grafiki, dane firmy) i 6 wydruków (szablony, wersje z walidacją i podglądem, błędy wgrania, okno „Drukuj”, wygenerowane, naklejka QR);
  - 7 plansz strony (dokument na komputerze i telefonie, aktualności, artykuł, `/h/{numer}` na komputerze i telefonie, 404) i 8 aplikacji (Pomoc, Pomoc bez sieci, paragon PDF w trzech stanach, „Pobierz moje dane” w trzech stanach).

  Spis ekranów: 172. Plansze przygotowało dwóch agentów równolegle, a PNG wyrenderował Chrome headless. Wszystkie PNG obejrzane. Poprawka po przeglądzie: pytanie FAQ na `pomoc-offline` mówiło o przycisku „Zakończ bez łączności”, którego aplikacja nie ma (przy hulajnodze offline działa zwykłe „Zakończ”).
- **Luki i decyzje do ADR-ów** (lista w planie, sekcja „Do rozstrzygnięcia w ADR 0062–0069”): ikona elementu sekcji-listy, kolejność kategorii FAQ, `generated_documents` dla naklejki i eksportu, publiczne wersje dokumentów prawnych, publiczny odczyt hulajnogi dla `/h/{numer}`, rozdzielenie uprawnień Redaktora (szablony powiadomień, dane firmy), KRS i REGON, miejsce błędu w DOCX bez numeru strony.
- **Sprzeczności ze starszymi planszami:** `18-panel-dostep/dostep-dokumenty` ma pięć zakładek Treści bez „Dane firmy”; `14-strona` ma w stopce „Zgłoś usterkę” i „Kontakt” zamiast danych pomocy oraz nawigację bez „Aktualności”; `24-mobile-platnosci/paragon` zapowiadał ikonę pobierania w nagłówku (jest przycisk u dołu); `06-mobile-profil/profil` — „Pomoc i zgłoszenia” otwiera teraz Pomoc.

**ADR 0062–0069 (18 listopada 2026, zaakceptowane przez autora)**
- **Sprawdzone przed pisaniem** (wersje starsze niż 3 dni):
  - **Gotenberg** (Docker Hub, GitHub Releases, kod wydania, dokumentacja 9.x):
    - linia 8 skończyła się na 8.40.0 (5 listopada), a 9.0.0 wyszła tego samego dnia (silnik PDF litho, LibreOffice przez LibreOfficeKit). Wydania wychodzą co 1–2 dni: 9.6.0, 9.7.0 i 9.8.0 (16–18 listopada) są za świeże;
    - wybrana **9.5.1** (14 listopada): indeks `sha256:a0f596c2…e2c8`, `amd64` i `arm64`, około 640 MB;
    - trasy `/forms/libreoffice/convert` i `/forms/chromium/convert/html`, `/health` bez uwierzytelnienia, `API_TIMEOUT` 30 s z kolejką;
    - blokada ruchu wychodzącego: `*_DENY_PRIVATE_IPS`, `*_DENY_PUBLIC_IPS`, `CHROMIUM_DISABLE_JAVASCRIPT`, `API_DISABLE_DOWNLOAD_FROM`, `WEBHOOK_DISABLE`, `PDF_DISABLE_ROUTES`;
    - limitów pamięci silników nie ma w 9.5.1 (od 9.6.0);
    - obraz bez Inter, działa jako UID 1001. Inter 4.1 (16 listopada 2024, OFL 1.1).
  - **docxtemplater 3.71.1** (15 października, MIT, CommonJS z `export =`, `@xmldom/xmldom` 0.9.12) i **pizzip 3.3.0** (21 września, MIT albo GPL-3.0, `pako` ^2.1.0). Sprawdzone w kodzie pakietów, bez uruchamiania (tryb automatyczny odmówił wykonania pobranego kodu, więc zachowanie potwierdzi test w kroku 6):
    - `InspectModule` jest w darmowym pakiecie (`docxtemplater/js/inspect-module.js`);
    - błędy to `TemplateError` z `multi_error` i polami `id`, `explanation`, `xtag`, `offset` (w tekście części) i `file`;
    - znaczniki rozbite przez Worda w akapicie łączy lekser;
    - parser domyślny nie zna kropki, a `expressions.js` wymaga `angular-expressions` (wykonuje wyrażenia);
    - pizzip nie limituje rozmiaru po rozpakowaniu;
    - moduły obrazów, QR i położenia błędów są płatne, a `docxtemplater-image-module-free` 1.1.1 jest z 2019 r. i zależy od `xmldom` 0.1.27.
  - **Markdown:** `marked` 18.2.0 (18.2.1 z 16 listopada za świeża), `mdast-util-from-markdown` 2.1.0 z `micromark` 4.0.3, `markdown-it` 15.0.3. Sanityzacja byłaby potrzebna tylko przy HTML (`dompurify` 3.4.18, `sanitize-html` 2.18.2 z Node ≥ 22.12).
  - **Next.js 16.4.6** (dokumentacja w `node_modules/next/dist/docs`):
    - `revalidateTag(tag, profile)`: forma z jednym argumentem jest przestarzała, z Route Handlera `{ expire: 0 }`, a `updateTag` tylko w Server Actions;
    - `cacheTag` wymaga `cacheComponents: true` dla całej aplikacji (z `<Activity>` i zasadami prerenderu także w panelu);
    - w modelu bez Cache Components `fetch` z dodatnim `revalidate` zostaje w Data Cache przy renderowaniu dynamicznym;
    - `next/image` z API na `localhost` wymaga `dangerouslyAllowLocalIP` (ostrzeżenie SSRF); `sharp` 0.35.5 jest zainstalowany.
  - **Expo SDK 58** (`bundledNativeModules.json`, Expo 58.0.23): `expo-file-system` ~58.0.13, `expo-sharing` ~58.0.22, `expo-sqlite` ~58.0.15 (w wersji web wymaga WASM i nagłówków COOP/COEP), `@react-native-async-storage/async-storage` 2.2.0. `minimumReleaseAge: 4320` w `pnpm-workspace.yaml` pilnuje wieku wersji w zakresach `~`.
  - **Pozostałe:** `image-size` 2.1.0 (6 listopada) jako alternatywa własnego odczytu wymiarów; `qrcode` 1.5.4 jest już w panelu.
- **0062 Moduł treści:**
  - rejestr sekcji w `packages/shared` z rodzajem, limitami, profilem Markdown, minimalną szerokością grafiki i sekcjami wymaganymi;
  - `content_blocks.key` jako klucz sekcji z `position` (unikalność odroczona) i ikoną z zamkniętej listy (`CHECK`);
  - tabela `faq_categories` z kolejnością i przełączniki strona i aplikacja; `news.lead` wymagany, a stan aktualności liczy widok;
  - historia z dziennika audytu z pełnym stanem przed zmianą i po niej i „Przywróć” jako nowa wersja; blokada optymistyczna także w wersji roboczej dokumentu;
  - `company_profile` zamiast `SELLER_*`, z KRS, REGON, sądem i kapitałem jako polami opcjonalnymi w stopce (paragon bez zmian);
  - nowe `company.write` tylko dla Administratora; szablony powiadomień zostają przy `content.write`, bo `login_code` chroni parametr wymagany;
  - rola Redaktor, a jej pulpit ma grupę „Treści”;
  - `GET /content/{client}` z `ETag` i `content.updated`; pamięć w aplikacji w Async Storage;
  - przy pierwszym uruchomieniu bez sieci ekran „Brak internetu”, bez kopii kontaktu w paczce.
- **0063 Markdown:**
  - własny parser podzbioru w `packages/shared` do drzewa, bez zależności i bez HTML (więc bez sanityzacji);
  - profile `inline`, `faq` i `document`; błędy z wierszem i kolumną, a błędny wiersz pominięty w podglądzie;
  - odnośniki tylko `https:`, `mailto:`, `tel:`, `/…` i `#…`;
  - kotwice bez znaków diakrytycznych (NFKD i `ł → l`); renderery osobne dla React DOM i React Native.
- **0064 Media:**
  - `POST /files` z `MEDIA` do 5 MB i `content.write`; typ po sygnaturze i wymiary z nagłówka w core (bez `image-size`), limit 8000 px;
  - klucze systemowe `scooter.*` z flagą `is_system`; usunięcie tylko nieużytej grafiki;
  - „Zastąp plik” zachowuje identyfikator; minimalna szerokość według sekcji;
  - publiczny `GET /media/{id}/{sha256}.{ext}` z `immutable` i `308` dla starszej sumy (zmienia ADR 0057 dla `MEDIA`);
  - rendery z kopią w paczce tylko na pierwsze uruchomienie bez sieci.
- **0065 Strona:**
  - Data Cache `fetch` z tagami (`content`, `tariff`, `scooters`) i `connection()` zamiast Cache Components, bo te zmieniałyby panel;
  - `POST /api/revalidate` z sekretem i `revalidateTag(tag, { expire: 0 })`, zadanie API `site.revalidate` po zatwierdzeniu, czas zapasowy 5 min; build bez API;
  - publiczne wersje dokumentów `/{slug}/wersja/{n}`, bez osobnej daty wejścia w życie;
  - `/h/{numer}` z publicznym `GET /public/scooters/{number}` (tylko numer i model);
  - „Mam aplikację” jako `hulajnogi://hulajnoga/{numer}` (`APP_SCOOTER_LINK`);
  - zwykłe `<img>` z wymiarami, `sitemap.ts`, `robots.ts`, `web.meta`; bez ciasteczek.
- **0066 Gotenberg:**
  - własny `Dockerfile` na bazie 9.5.1 z Inter 4.1, port tylko na pętli zwrotnej (`GOTENBERG_PORT`, domyślnie 3010), `mem_limit`;
  - port `DocumentRenderer` (`fillDocx`, `docxToPdf`, `htmlToPdf`) z adapterem Gotenberga i atrapą;
  - kody `RENDER_TIMEOUT`, `RENDERER_UNAVAILABLE`, `RENDER_FAILED`;
  - zadanie `document.generate` (DOCX zawsze, przy błędzie PDF zostaje DOCX), `document.ready` z pokojem `staff:{id}`;
  - retencja `documents.retention` po 30 dniach.
- **0067 Szablony DOCX:**
  - własny parser ścieżek z kropką bez wyrażeń; `{@raw}` zabronione;
  - formatowanie w katalogu w core; katalog pól dla panelu z API (bez kopii w `packages/shared`);
  - ochrona przed bombą ZIP: katalog centralny w core i `inflateRawSync` z `maxOutputLength` w API; odrzucenie `.docm`;
  - miejsce błędu jako część, tabela, wiersz, kolumna albo akapit, **bez numeru strony** (odstępstwo od planszy `wydruki-wgranie-bledy`);
  - stany `PENDING`, `ACTIVE`, `ARCHIVED`, aktywacja i przywrócenie procedurą bez kopiowania pliku;
  - podgląd PDF synchroniczny z pamięcią wyniku; lista pól DOCX z systemowego szablonu.
- **0068 Wydruki:**
  - siedem rodzajów z widokami `v_doc_*`, w tym `SCOOTER_LABEL`;
  - „Drukuj” wymaga `documents.generate` i uprawnienia odczytu rodzaju, a bez `users.read` klient to „Klient”;
  - stopka `{document.footer}`; adres przejazdu z Photon `/reverse` z zapasem;
  - paragon PDF klienta używany ponownie dzięki indeksowi częściowemu; aplikacja zapisuje przez `expo-file-system` i udostępnia przez `expo-sharing`, wersja web otwiera kartę;
  - naklejka z HTML z SVG z `qrcode`, z tekstem z sekcji `admin.scooter-label`;
  - `template_version_id` puste tylko dla naklejki (`CHECK` na tekście rodzaju, bo nowej wartości typu nie wolno użyć w tej samej transakcji);
  - „Wydruki” widoczne z `templates.read` albo `documents.generate`.
- **0069 Eksport danych:**
  - osobna tabela `data_exports` i cel pliku `DATA_EXPORT`;
  - limit 24 h w procedurze z blokadą i w core (test zgodności); jedno zlecenie w toku;
  - `429 DATA_EXPORT_LIMIT` z `nextAllowedAt`;
  - porty eksportu modułów i JSON ze schematem w `packages/shared`;
  - zdjęcia tylko jako metadane;
  - powiadomienie `data_export_ready` i zdarzenie `data-export.ready`; plik ważny 7 dni, usuwany zadaniem `data-exports.purge` i przy usunięciu konta.
- **Odstępstwa od planu i makiet do akceptacji:**
  - sekcja `web.meta` ponad 10 sekcji z planszy;
  - bez osobnego `GET /faq` (FAQ jest w `GET /content/{client}`);
  - katalog pól wydruków z API zamiast kopii w `packages/shared`;
  - bez numeru strony w błędach szablonu;
  - pola rejestrowe w danych firmy spoza planszy `tresci-dane-firmy`.

## Iteracja 7: implementacja (19 listopada 2026)

Plan: [iteracja 7](iteracje/iteracja-07-tresci-wydruki.md), decyzje w [ADR 0062–0070](adr/README.md). Pracowali agenci etapami, każdy z raportem dla następnych: baza, core i shared, API w dwóch częściach (treści; silnik dokumentów, szablony, wydruki i eksport danych), a na końcu równolegle panel i strona (treści), panel (wydruki) i aplikacja (treści; paragon PDF i eksport), każdy w swoim katalogu. Potem przegląd kodu w dwóch częściach (treści i strona; wydruki i eksport) i etap poprawek (niżej). Koordynator przeglądał raporty, dopisywał poprawki między etapami i domyka weryfikację.

**Baza (migracja 0011)**
- Nowe wartości typów: `document_type` `SCOOTER_LABEL`, `file_purpose` `DATA_EXPORT`; nowy typ `document_format` (`DOCX`, `PDF`). Nowych wartości nie wolno użyć w transakcji, która je dodaje, więc `CHECK` i widoki porównują je jako tekst (jak w 0008).
- Uprawnienie `company.write` (tylko Administrator) i rola Redaktor (`content.read`, `content.write`, `templates.read`, `dashboard.read`).
- Nowe tabele `faq_categories`, `company_profile` (jeden wiersz z wartościami w nawiasach) i `data_exports`.
- Zmiany tabel z 0002:
  - `content_blocks`: klucz sekcji z pozycją (unikalność odroczona), ikona z 12 wartości, prefiks klucza według klienta, schemat adresu przycisku;
  - `faq_items` z kategorią i widocznością na stronie i w aplikacji; `news` z wymaganą zajawką i czasem pierwszej publikacji;
  - `media_assets` z nazwą, flagą grafiki systemowej i limitami tekstów, `files.width` i `height`, klucze obce grafik `RESTRICT`;
  - `content_page_versions.version` (blokada optymistyczna wersji roboczej, dług z iteracji 2);
  - `document_template_versions` z aktywacją (czas, autor), ostrzeżeniami, rozmiarami i podglądem PDF; `generated_documents` z formatem, etykietą obiektu, startem, kodem błędu, usunięciem plików i ponowieniem.
- Reguły w wyzwalaczach: niezmienny klucz i poprawny plik grafiki, grafika systemowa bez usunięcia, opublikowany wpis bez usunięcia, stały slug po pierwszej publikacji, wiersz danych firmy bez usunięcia, niezmienne wersje szablonów; licznik treści także przy kategoriach FAQ, danych firmy i modelach.
- Procedury `sp_document_template_activate`, `sp_document_template_set_default`, `sp_data_export_request`, `sp_content_bump_revision`; funkcje `fn_media_path`, `fn_news_state`, `fn_data_export_next_allowed_at`; `sp_anonymize_user` zamyka eksport w toku.
- 22 widoki: 6 publicznych (treści, FAQ, media, dane firmy, wersje dokumentów prawnych, hulajnoga dla `/h/{numer}`), 10 list panelu i 6 danych wydruków `v_doc_*` (wiersz na obiekt, listy jako `jsonb`, grosze i UTC bez formatowania).
- Dane startowe: 28 bloków (wszystkie sekcje poza `mobile.notice`), 4 kategorie i 16 pytań FAQ, 3 aktualności, 5 grafik (4 systemowe `scooter.*`), 4 szablony aktywne i domyślne, dokument „Polityka cookies”, szablon powiadomienia `data_export_ready`. Seed zapisuje pliki przez port `SeedFileStorage` (`@aws-sdk/client-s3` 3.1169.0 jako zależność deweloperska `packages/db`), więc wymaga SeaweedFS.
- Szablony startowe DOCX (`packages/db/seed/templates/`): paragon, potwierdzenie przejazdu, protokół serwisowy, karta hulajnogi i systemowa lista pól, z powtarzalnym `build.mjs` bez zależności i `manifest.json`.
- Stan bazy: 57 tabel, 64 widoki, 24 funkcje, 22 procedury (test bazy).
- **Zmiana wykonanej migracji:** agent etapu bazy poprawiał migrację 0011 już wykonaną na lokalnej bazie (jeszcze bez commita) i ręcznie zaktualizował jej sumę kontrolną w `schema_migrations` lokalnej bazy. Schemat sprawdził `pg_dump` porównany z bazą zbudowaną od zera, więc baza deweloperska odpowiada plikowi 0011. To odstępstwo od zasady „wykonanej migracji nie zmieniamy”; migracja nie trafiła do repozytorium ani na inną bazę. Dalsze poprawki (po przeglądzie) są już w nowej migracji 0012.

**Core i shared**
- **Shared:**
  - parser Markdown `parseMarkdown` (profile `inline`, `faq`, `document`) do drzewa węzłów z błędami z wierszem i kolumną, `isAllowedHref`, kotwice i spis treści; zastępuje parsery panelu i aplikacji;
  - rejestr sekcji `CONTENT_SECTIONS` (16 sekcji), ikony, klucze grafik systemowych, `HERO_MIN_WIDTH`;
  - schematy treści, FAQ, aktualności, mediów i danych firmy, widoki publiczne (`PublicContent`), rodzaje i formaty dokumentów, schemat eksportu danych (`schemaVersion` 1);
  - zdarzenia `content.updated`, `document.ready`, `data-export.ready`, pokój `staff:{id}`; kod powiadomienia `data_export_ready`; definicje zasobów list (`admin/content.ts`, `admin/documents.ts`).
- **Core:**
  - treści: walidacja bloku i sekcji z rejestru, plan elementów sekcji, przejścia statusu, kolejność, stan i granice aktualności, NIP i REGON, sprzedawca z danych firmy; parser Markdown przychodzi z kontekstu, nie z importu;
  - media: typ po sygnaturze i wymiary JPEG, PNG i WebP (z orientacją EXIF), limity, reguły usunięcia, szerokości, klucza i zastąpienia, publiczny adres;
  - dokumenty: port `DocumentRenderer`, lekser znaczników i walidacja względem katalogu, inspekcja archiwum DOCX (rozmiar, rozpakowanie, makra), katalog `DOCUMENT_CATALOG` (6 rodzajów z polami, pętlami, parametrami, uprawnieniem odczytu, budową danych i danymi przykładowymi), maskowanie klienta, stopka, nazwa pliku, reguły wydruku, ponownego użycia paragonu, retencji i ponowienia, dane naklejki;
  - eksport danych: limit 24 h, stan, nazwa pliku, `buildDataExport`, port `DataExportContributor`.

**API: treści**
- Moduł `content` (sekcje, FAQ, aktualności, media, dane firmy, treści publiczne) z repozytoriami `content.repository.ts` i `media.repository.ts`:
  - panel: sekcje (`PUT /admin/content-sections/{key}` z całą sekcją i historią), FAQ i kategorie z kolejnością (`PUT …/order`), aktualności, media z „Zastąp plik”, dane firmy (`PATCH /admin/company` z `company.write`), dokumenty prawne z `version`, model hulajnogi ze zdjęciem z biblioteki;
  - publiczne (`@Public`): `GET /content/{web|mobile}` z `ETag` i `304`, `GET /media/{id}/{sha256}.{ext}` (`immutable`, `308` dla starszej sumy), `GET /news`, `GET /news/{slug}`, `GET /legal/{slug}/versions` i `…/versions/{n}`, `GET /public/scooters/{number}`;
  - `POST /files` z celem `MEDIA` (operator z `content.write`, 5 MB, do 8000 px, ostrzeżenie powyżej 2560 px).
- Zadania `site.revalidate` (`POST {SITE_REVALIDATE_URL}` z sekretem, tagi `content`, `tariff`, `scooters`, singleton na tag, 3 ponowienia) i `content.news-boundary`; `sendInTransaction` przyjmuje opcje singletonu i ponowień. `content.updated` po zatwierdzeniu.
- `SELLER_*` usunięte: paragon bierze dane sprzedawcy z `company_profile` w transakcji wystawienia (`CompanyProfileProvider`). `files.cleanup` nie usuwa plików przypiętych do grafik i wersji szablonów.
- Kontrakty: `openapi.json` odtworzony, Socket.IO 1.5.0.

**API: dokumenty i eksport danych**
- Infrastruktura: `infra/gotenberg/Dockerfile` na `gotenberg/gotenberg:9.5.1` (skrót `sha256`) z Inter 4.1 (5 krojów i `OFL.txt`), usługa w `infra/docker-compose.yml` na `127.0.0.1:${GOTENBERG_PORT:-3010}`, `mem_limit` 1536 MB, `GOMEMLIMIT` 1200 MiB, healthcheck; 16 zmiennych blokujących z ADR 0066 sprawdzonych na żywym kontenerze.
- Konfiguracja: `DOCUMENT_RENDERER=gotenberg|fake` (`fake` w produkcji zatrzymuje start), `GOTENBERG_URL`, `GOTENBERG_TIMEOUT_MS`, `GOTENBERG_PORT`.
- Moduł `documents`:
  - szablony: lista, nowy szablon, wgranie wersji z walidacją (`422 TEMPLATE_INVALID` z miejscem, `413`, `415`), aktywacja i „Przywróć”, szablon domyślny, usunięcie wersji `PENDING`, pobranie pliku, podgląd PDF zapamiętany jako plik `DOCUMENT_TEMPLATE`;
  - rodzaje dokumentów z polem `printable`, lista pól i lista pól DOCX;
  - wydruki: `POST /admin/documents` (`202`), szczegóły, ponowienie, lista Wygenerowanych (wyszukiwanie po 8 znakach identyfikatora ze stopki);
  - klient: `POST /me/receipts/{id}/pdf` (`200` ponowne użycie, `202` nowy), `GET /me/documents/{id}`;
  - adaptery `GotenbergRenderer` i atrapa, `docx-engine.ts` (docxtemplater z `paragraphLoop` i parserem ścieżek), naklejka QR z HTML.
- Moduł `data-export`: `POST /me/data-exports` (`202`, `429 DATA_EXPORT_LIMIT` z `nextAllowedAt`), `GET /me/data-exports/latest`, `GET /admin/data-exports` (`users.read`); porty eksportu w modułach Dostęp, Wypożyczenia, Płatności, Operacje i Powiadomienia (`DataExportRegistry`), zapytania w `packages/db/src/repositories/data-export-sources.ts`.
- Zadania: `document.generate` (współbieżność 2, limit 120 s, 2 ponowienia tylko dla `RENDERER_UNAVAILABLE`), `documents.retention` (03:30 UTC), `data-export.generate`, `data-exports.purge` (03:45 UTC, także po usunięciu konta).
- `GET /health` z `documents: up|down`; `GET /files/{id}` z `Content-Disposition` dla szablonów, wydruków i eksportu (eksport `private, no-store`).
- Socket.IO 1.6.0: operator dołącza do `staff:{id}` przy połączeniu; `document.ready` do `staff:{id}` albo `user:{id}`, `data-export.ready` do `user:{id}`.
- Zależności w wersjach z ADR: `docxtemplater` 3.71.1, `pizzip` 3.3.0, `qrcode` 1.5.4, `@xmldom/xmldom` 0.9.12, `@types/qrcode` 1.5.6.

**Strona promocyjna (`apps/web`)**
- `/` z sekcji `web.*` (także `web.meta` i `web.notice`), cennika i modelu; `/[slug]` i `/[slug]/wersja/[n]` dla regulaminu, polityki prywatności, zasad jazdy i polityki cookies (bieżąca wersja pod adresem wersji przekierowuje `307`); `/aktualnosci?strona=`, `/aktualnosci/[slug]`; `/h/[number]` (`/h/7` → `308` `/h/0007`, zły numer `404`); `error.tsx`, `not-found.tsx`, `sitemap.ts`, `robots.ts`; `POST /api/revalidate` (bez sekretu `401`).
- `lib/site/api.ts` tylko na serwerze: `connection()`, `fetch` z tagami `content`, `tariff`, `scooters`, `revalidate` 300 s, limit 5 s; zwykłe `<img>` z wymiarami. Trasy strony są dynamiczne, panel statyczny, a build przechodzi bez API.
- `APP_SCOOTER_LINK` i `API_INTERNAL_URL` w `.env.example`. Klucze `marketing.*` i `meta.description` usunięte z `messages/pl.json`.

**Panel**
- **Treści** (`/admin/tresci`): zakładki Dokumenty prawne (podgląd `MarkdownView` ze wspólnego parsera), Bloki treści (lista i edytor sekcji `/bloki/[key]` z podglądem i historią), FAQ, Aktualności (z `/aktualnosci/nowy`), Media, Dane firmy; okno wyboru grafiki; zdjęcie modelu z biblioteki w formularzu modelu; grupa „Treści” na pulpicie (liczby z zasobów list).
- **Wydruki** w Analizie (z `templates.read` albo `documents.generate`; bez `templates.read` od razu Wygenerowane): `/admin/wydruki` (szablony według rodzajów, „Nowy szablon”, „Instrukcja i lista pól”, „Wgraj szablon”), `/admin/wydruki/szablony/[id]` (wersje ze stanami, walidacja, podgląd PDF, „Pola (n)”, aktywacja i przywrócenie, wgranie z notatką i oknem błędów), `/admin/wydruki/wygenerowane` (domyślnie zlecający operator, „Pobierz”, „Ponów”, „Wygeneruj ponownie”, odświeżanie po `document.ready`).
- „Drukuj” (`components/admin/prints/print-dialog.tsx`) na zadaniu, przejeździe, hulajnodze, zgłoszeniu, paragonie i wpisach korekty i zwrotu w portfelu, tylko dla rodzaju z `printable`; naklejka QR (`label-dialog.tsx`); karta „Eksporty danych” na profilu klienta (`users.read`).
- `lib/api.ts` (`apiBlob`, `fileUrl`), `lib/realtime.ts` (`documentReady`), `NEXT_PUBLIC_SITE_URL` z `PUBLIC_SITE_URL`. `pl.json`: 2743 → 3850 kluczy (`site.*`, `content.*`, `prints.*`, `dashboard.content.*`, zasoby, błędy).

**Aplikacja**
- Pamięć treści `src/lib/content.tsx`: Async Storage 2.2.0 (w wersji web `localStorage`), najpierw pamięć, potem sieć z `If-None-Match`; odświeżanie przy powrocie na pierwszy plan, po `content.updated`, po ponownym połączeniu gniazda i przy wejściu na Pomoc.
- Ekrany:
  - `/witaj` z sekcji `mobile.start` (tytuł, wstęp, render); bez treści i sieci „Brak internetu” ze „Spróbuj ponownie”;
  - `/zasady` z sekcji-listy `mobile.rules` z ikonami (bez opublikowanej sekcji od razu mapa);
  - nowa `/pomoc`: Moje zgłoszenia z nową odpowiedzią, wstęp, FAQ po kategoriach, kontakt z danych firmy, tryb bez sieci z czasem pobrania; „Pomoc i zgłoszenia” w profilu otwiera Pomoc;
  - kontakt z danych firmy także na ekranie jazdy, przy zdjęciu, blokadzie konta i danych osobowych;
  - `/paragon/[id]` z „Pobierz PDF” (arkusz „PDF gotowy” z „Udostępnij” i „Otwórz”, błąd ze „Spróbuj ponownie”);
  - nowe `/profil/moje-dane` (pusty, przygotowanie, gotowy, błąd, wygasły) i wiersz „Pobierz moje dane” w ustawieniach.
- `components/markdown.tsx` na wspólnym parserze (także dokumenty prawne); rendery z grafik systemowych, kopia z paczki tylko bez treści w pamięci albo przy błędzie wczytania.
- Zależności z `expo install`: `@react-native-async-storage/async-storage` 2.2.0, `expo-file-system` ~58.0.13, `expo-sharing` ~58.0.22 (zainstalowana 58.0.23 z 11 listopada) z wtyczką w `app.json`. `pl.json`: 884 → 941 kluczy; usunięte teksty merytoryczne (`start.headline`, `start.lead`, `rules.title`, `rules.lead`, kontakt pomocy na ekranie blokady).

**Decyzje podjęte przy implementacji**
- **Grafika hero:** minimum 760 px zamiast 1200 px (decyzja autora, [ADR 0070](adr/0070-minimalna-szerokosc-grafiki-hero.md)), bo rendery w repozytorium mają 767–922 px.
- **Bez `InspectModule` docxtemplater:** moduł wymaga `lodash`, którego nie ma w zależnościach pakietu. Znaczniki czyta lekser z core, a miejsce błędu wylicza `@xmldom/xmldom`.
- **Dane wydruków:** przyczyna korekty paragonu zostaje pusta (`v_doc_receipt` nie ma powodu zwrotu), bateria i łączność na karcie hulajnogi z `v_fleet_status`, trasa w eksporcie do 300 punktów. Teksty wyliczeń na wydrukach są w `apps/api/src/documents/document-labels.ts` (kopia z `pl.json` panelu), a tekst naklejki w sekcji `admin.scooter-label`.
- **Szablony startowe** przepisane po etapie API wydruków na pola z katalogu core; usunięte elementy spoza katalogu (stawki cennika, zapłacono i zwrócono, dane modelu i statystyki na karcie, „Lp.”, opis zadania, kolumna „Kto”). Seed podmienia aktywną wersję startową, gdy suma SHA-256 pliku się zmieni (wpis `document_template.starter_updated`), a wersji operatora nie rusza.
- **`entityId` wydruku** to `uuid` albo liczba (wpis księgi portfela).
- **Strona 404 spoza tras** ma stopkę bez danych firmy: odczyt API w głównym `not-found` zrobiłby panel dynamicznym.
- **`content.updated`** dostaje tylko zalogowana aplikacja (gniazdo wymaga tokenu, ADR 0062); niezalogowana odświeża treść przy powrocie na pierwszy plan.

**Odstępstwa od makiet**
- **Panel, treści:** panel ma stały tytuł karty przeglądarki (`title.absolute`), bez szablonu tytułu strony; sekcja „Dane rejestrowe” (KRS, REGON, sąd, kapitał) spoza planszy `tresci-dane-firmy` (zgodnie z ADR 0062).
- **Panel, wydruki:**
  - stany okna „Drukuj” w miejscu formularza zamiast kart obok;
  - wyszukiwarka Wygenerowanych w pasku filtrów, domyślny filtr „Zlecający”;
  - okno wgrania z polem „Co się zmieniło”, „…” w wierszu szablonu otwiera kartę;
  - „W dokumencie” z liczbami tylko dla zadania; podgląd naklejki w panelu różni się od PDF;
  - błąd szablonu bez numeru strony (ADR 0067).
- **Strona:** sekcja stref bez grafiki (rysunek ozdobny), sekcja aplikacji bez makiety telefonu, aktualność bez grafiki na szarym tle, lista aktualności na wspólnym wzorcu, `/h/{numer}` na telefonie z renderem nad numerem i bez „Jak ruszyć”, data „do” wersji dokumentu to publikacja następnej wersji.
- **Aplikacja:**
  - ikony zasad z planszy panelu (nie z `konto-zasady`), ikona `scan` bez planszy, ikona „pobierz” dorysowana, ikony listy zawartości eksportu z zestawu aplikacji;
  - wstęp `mobile.help` między zgłoszeniami a FAQ, kolor odpowiedzi FAQ `theme.ink`;
  - `mobile.notice` niewyświetlana (brak makiety);
  - pasek przycisku paragonu jako stopka `PageScreen` bez gradientu, podtytuł arkusza 15 px;
  - karty błędu i wygaśnięcia eksportu bez plansz (teksty własne); wersja web przy zablokowanym oknie pokazuje arkusz z „Otwórz”.

**Poprawki koordynatora**
- **Grafika hero:** `HERO_MIN_WIDTH` 760 px w `packages/shared` po decyzji autora (ADR 0070); render 857 px przypięty w danych startowych do hero spełnia regułę.
- **CORS w API:** dodane `PUT` w metodach, `if-none-match` w nagłówkach żądania i `exposedHeaders: etag`. Panel zapisuje sekcje i kolejność FAQ przez `PUT`, a wersja web aplikacji czyta `ETag`.
- **Ścieżka `data_export_ready`:** `/profil/moje-dane` zamiast `/profil/dane` z ADR 0069 (to ekran „Dane osobowe”). Odstępstwo od ADR 0069.
- **Szablony startowe:** po etapie API wydruków na polach z katalogu core, a po przeglądzie (D6, D7) z notą firmy w stopce i ścieżkami pól pętli w formacie `parts[].sku`. W bazie deweloperskiej aktywne wersje startowe: paragon v3, potwierdzenie przejazdu v3, protokół serwisowy v4, karta hulajnogi v3.
- **Migracja 0011:** zmiana wykonanej lokalnie migracji z ręczną poprawką sumy kontrolnej (opis w części „Baza”).

**Poprawki po przeglądzie iteracji 7 (18 listopada 2026)**

Migracja `0012_iteration7_fixes.sql` (0011 bez zmian), `pnpm db:pull` z ręczną poprawką klas operatorów w nowych indeksach z 0011 (`content_blocks_client_idx`, `faq_items_category_idx`, `generated_documents_user_idx`, `generated_documents_receipt_reuse`), szablony startowe odtworzone i podmienione przez `pnpm db:seed`, `openapi.json` odtworzony, `asyncapi-realtime.yaml` 1.6.1 (bez zmiany ładunku).

- **D1 (dane klienta w cudzym wydruku):** maskowanie jest wypalone w pliku według zlecającego, więc wiersz pamięta `customer_data_visible` (zapis przy wypełnieniu szablonu, `documentShowsCustomerData` w core). `ensureCanDownloadDocument` wymaga dla takiego wiersza `users.read` od każdego operatora (także zlecającego): szczegóły z adresami plików, pobranie i ponowienie dają 404; lista zostawia wiersz z flagą `customerDataVisible`, a panel zamiast „Pobierz”/„Ponów” pokazuje „Dane klienta” z podpowiedzią. `document.ready` bez adresów, gdy zlecający stracił `users.read`. Test e2e „Serwisant nie pobiera wydruku Dyspozytora z danymi klienta” (z `docrev/e2e/leak.test.ts`) i testy reguły w core.
- **D2 (miejsca podstawiania poza `w:t`):** inspekcja czyta listę części z docxtemplater (`templatedFiles`, po typie zawartości: także nagłówek pod inną nazwą, komentarze, ustawienia, `docProps`, diagramy) i wszystkie elementy tekstu z `tagsXmlTextArray` (`m:t`, `a:t`, `dc:title`, `vt:lpstr`…). Przy wypełnianiu moduł `templateGuardModule` przejmuje `{@…}` i kończy wydruk `TEMPLATE_RENDER_FAILED` (`raw_xml_tag`), a zmiana ograniczników jest wyłączona (`syntax.changeDelimiterPrefix: null`), więc także wersja wgrana wcześniej nie wstawi surowego XML. Testy z `docrev/raw.test.ts` i `math.test.ts` w `documents-engine.test.ts`.
- **D3 (RUNNING na zawsze po restarcie API):** ponowienie zadania przejmuje wiersz `RUNNING` starszy niż limit czasu zadania pg-boss (`DOCUMENT_JOB_EXPIRE_MS` 120 s, `DATA_EXPORT_JOB_EXPIRE_MS` 300 s, te same stałe w opcjach kolejek), a nowe zadania porządkowe `documents.sweep` i `data-exports.sweep` (co 5 min) kończą wiersze w kolejce albo w toku dłużej niż 15 min (wydruk, `RENDER_TIMEOUT` z `document.ready`) albo 30 min (eksport, `DATA_EXPORT_FAILED` z `data-export.ready`). Eksport przestaje blokować klienta (`data_exports_one_open`), paragon klienta powstaje od nowa, retencja widzi `finished_at`. Testy core i e2e.
- **D4 (retencja najwyżej 200 wierszy):** `documents.retention` i `data-exports.purge` przechodzą partie po 200 do wyczerpania kandydatów (partia bez usunięcia kończy przebieg). Test e2e z 205 wygasłymi plikami eksportu.
- **D5 (partia 5 w `data-export.generate`):** kolejki z ponowieniami mają `batchSize: 1` (`workerOptions` w `JobsService`), test w `jobs.e2e.test.ts`.
- **D6 (protokół na dwie strony):** nota firmy przeniesiona do stopki (`footer1.xml` nad `{document.footer}`, na każdej stronie) zamiast ostatniego akapitu treści po pustym akapicie; lista pól jej nie ma. Szablony odtworzone (`build.mjs`), seed podmienił aktywne wersje startowe. Sprawdzone na Gotenbergu 9.5.1 (`http://localhost:3010`): paragon, potwierdzenie przejazdu, protokół serwisowy (wcześniej 2 strony) i karta hulajnogi z danymi przykładowymi mają po 1 stronie; test w `gotenberg.integration.test.ts` liczy strony PDF.
- **D7 (zapis pól wersji startowej):** `build.mjs` zapisuje w `manifest.json` ścieżki jak inspekcja API (`parts[].sku`, warunek w pętli z zakresem pętli, posortowane), więc seed zapisuje w `document_template_versions.fields` ten sam format co wgranie przez API. Test zgodności: pola z manifestu = `usedFields` z `inspectTemplate` dla każdego pliku startowego. Starsze wersje startowe w bazie zostają w dawnym zapisie (wersje są niezmienne).
- **C1 (ETag nowszy niż dane):** `GET /content/{client}` czyta wszystko w jednej transakcji `REPEATABLE READ` tylko do odczytu, a `ETag` to `"content-{hash}"` ze skrótu SHA-256 treści (pole `hash` odpowiedzi, bez `revision`). Aplikacja zapisuje skrót, po każdym `content.updated` wysyła żądanie warunkowe bez porównywania rewizji, a ten sam skrót nie przerysowuje ekranów. Test e2e: zmiana w niezatwierdzonej transakcji podbija licznik, ale ETag i `304` zostają.
- **C2 (dublujące się `content.news-boundary`):** zadanie ma okno singletonu doby bez przesuwania do następnego okna (`singletonNextSlot: false`, `startAfter` zostaje granicą) i czas granicy w danych; obsługa pomija granicę, która już nie obowiązuje (`isNewsBoundaryCurrent`). Poprawiony komentarz w `core/content/news.ts`. Testy core, e2e i na prawdziwym pg-boss (jeden wiersz w `pgboss.job`).
- **C3 (adres przycisku):** `CHECK content_blocks_cta_url` z wzorcem `ALLOWED_HREF_PATTERN` (bez ukośnika wstecznego i znaków sterujących, do 2000 znaków); strona pokazuje przycisk hero, komunikatu i sklepu tylko przy `isAllowedHref`. Test bazy porównuje CHECK z `isAllowedHref` (m.in. `/\evil.com`).
- **C4 (EXIF w grafikach biblioteki):** `stripImageMetadata` w core usuwa z JPEG APP1 (EXIF, XMP), APP13, komentarze, inne APPn i dane po EOI (zostaje JFIF, ICC i Adobe, orientacja w minimalnym APP1), z PNG `eXIf`/`tEXt`/`iTXt`/`zTXt`/`tIME` i dane po `IEND`, z WebP `EXIF`/`XMP ` z flagami `VP8X`; suma SHA-256 i rozmiar z oczyszczonego pliku. Testy core i e2e.
- **C5 (wyścig minimalnej szerokości):** `widths()` blokuje wiersze grafik `FOR SHARE OF m`, więc „Zastąp plik” (`FOR UPDATE`) czeka na zapis sekcji. Test bazy z dwoma połączeniami.
- **C6 (grafika modelu a `/h/{numer}`):** zmiana opisu albo pliku grafiki użytej przez model planuje też `site.revalidate` z tagiem `scooters`. Test e2e.
- **C7 („Przywróć” sekcji a `CONTENT_DELETE_PUBLISHED`):** edytor dokłada elementy opublikowane dziś, których nie ma w przywracanej wersji, jako archiwalne i mówi o tym w komunikacie (`content.history.archivedOnRestore`).

**Potrzebne zmiany odłożone**
- **API i shared (dla panelu):**
  - liczba pól aktywnej wersji i wydruki z 30 dni w `v_document_templates` (dziś osobne zapytania na szablon);
  - etykiety parametrów i opis szablonu w `DocumentTypeView`;
  - punkt pulpitu dla grupy „Treści” (dziś liczby z zasobów list);
  - edycja nazwy i opisu oraz dezaktywacja szablonu wydruku (z macierzy operacji, bez punktu API);
  - przyczyna korekty paragonu w `v_doc_receipt`.
- **Aplikacja:** komunikat `mobile.notice` (makieta i ekran); godziny pomocy w danych startowych zaczynają się wielką literą („Pomoc odpowiada Codziennie …”), do poprawy w tekście albo w danych.
- **Eksport danych:** zdjęcia tylko jako metadane (ADR 0069); pełne pliki zdjęć po ocenie prawnej autora.
- Odłożone zmiany z iteracji 6 (D7) bez zmian.

**Weryfikacja**
- Testy po etapach: db 85 → 86, core 291, shared 136, api 211 (treści) → 242 (dokumenty i eksport). Nowe testy API:
  - `content.e2e.test.ts` (22), `media.e2e.test.ts` (4), pomocnik `content-helpers.ts`;
  - `documents-engine.test.ts` (10), `templates.e2e.test.ts` (7), `documents.e2e.test.ts` (8), `data-export.e2e.test.ts` (4), pomocnik `document-context.ts`;
  - `gotenberg.integration.test.ts` (2), uruchamia się tylko przy odpowiadającym `GOTENBERG_URL`, więc w CI bez Gotenberga jest pomijany.
- Po poprawkach z przeglądu (`pnpm test`, 8 zadań turbo): core 299, shared 136, symulator 54, db 87, api 257. `pnpm --filter @hulajnogi/web build` przechodzi. Panel i aplikacja po swoich etapach: lint, typy, build panelu i `expo export --platform web` przechodzą.
- Końcowy przebieg po poprawkach (koordynator, 19 listopada 2026): `pnpm lint && pnpm typecheck && pnpm test && pnpm build` przechodzi; testy core 299, shared 136, symulator 54, db 87, api 257. Zielone CI: do uzupełnienia przy wypchnięciu.
- Koordynator w przeglądarce na serwerach deweloperskich (API `nest start --watch` na 3001, symulator, `next dev` na 3002): strona główna z treści z bazy, lista bloków treści, ekran Wydruki z czterema szablonami (aktywne wersje startowe po poprawkach) i dwoma rodzajami bez szablonu; przez API zapis sekcji `web.hero` z grafiką startową 857 px przechodzi przy progu 760 px (ADR 0070).
- W przeglądarce (API z buildu na 3001 `api-local`, panel z `next start` na 3006 `web-start`, aplikacja web na 8082 `mobile-web-local`, Gotenberg na 3010):
  - strona: główna, `/regulamin` z wersjami (bieżąca `/regulamin/wersja/1` → `307`), aktualności, `/h/7` → `/h/0007`, `/h/99999` → 404, 404, `sitemap.xml`, `robots.txt`, `/api/revalidate` bez sekretu `401`; kolejne żądania strony nie wołają API (cache);
  - panel, treści: lista bloków, edytor hero z błędem Markdown, wybór grafiki (760 px), sekcja-lista `mobile.rules`, FAQ (szkic, „Przywróć”, zapis), aktualności, media, dane firmy, dokumenty prawne, model ze zdjęciem; po przebudowie API zapis sekcji (`PUT`, 200 dwa razy) i kolejność FAQ (`PUT …/order`, 200);
  - panel, wydruki (Administrator): lista szablonów, podgląd PDF w `<object>`, wgranie błędnego DOCX (422, okno „Szablon ma 2 błędy” z miejscem „Akapit 1: …”) i poprawnego (nowa wersja „Do aktywacji”), aktywacja i „Przywróć”, „Drukuj” protokołu zadania (gotowe 88 KB, stopka z identyfikatorem i wersją, `document.ready` w `staff:{id}`), naklejka QR #0001 (A4, 6 sztuk, 58 KB), Wygenerowane z wyszukiwaniem po 8 znakach, „Drukuj” na przejeździe, karta „Eksporty danych” na profilu klienta;
  - aplikacja: `/witaj`, `/zasady`, `/pomoc` z siecią i bez, pierwsze uruchomienie bez sieci, `/cennik`; `curl` z `If-None-Match` → `304`; eksport danych (`202`, przygotowanie, gotowy 16 KB, limit „Nowy plik zlecisz jutro od …”, wiersz w ustawieniach); paragon PDF (`202`, gotowy 76 KB z Gotenberga, ponowne użycie `200`, brak sieci ze „Spróbuj ponownie”, arkusz z „Otwórz” przy zablokowanym `window.open`).
- Gotenberg 9.5.1: szablony startowe z danymi przykładowymi mają po 1 stronie (po poprawce D6), polskie znaki i osadzony Inter (test integracyjny).

**Niesprawdzone**
- Aplikacja natywna: pamięć treści w Async Storage, pobranie (`File.downloadFileAsync`), `Sharing.shareAsync`, `File.preview`, odnośnik `hulajnogi://hulajnoga/{numer}` z `/h/{numer}`.
- Panel w przeglądarce: stan „Błąd” wydruku, „Ponów” i „Wygeneruj ponownie”, wydruk paragonu i korekty salda (brak danych w bazie deweloperskiej), drugi zapis kolejności FAQ, pulpit Redaktora (brak konta), `/api/revalidate` z poprawnym sekretem (odświeżenie strony na żądanie po zapisie w panelu).
- Aplikacja w przeglądarce: `content.updated` na żywo, błąd zadania PDF po stronie serwera, `429` przez interfejs, dotknięcie powiadomienia `data_export_ready`.
- Poprawki po przeglądzie (C1, C7, D1 w panelu i aplikacji) sprawdzone testami i buildem, bez zapisu o ponownym przeklikaniu w przeglądarce.

**Sprawy dla autora**
- `pnpm infra:up` (buduje obraz Gotenberga) i `pnpm db:migrate`, `pnpm db:seed` w innych środowiskach; seed wymaga SeaweedFS.
- `SITE_REVALIDATE_URL` i `SITE_REVALIDATE_SECRET` w `.env`, żeby strona odświeżała się zaraz po zapisie w panelu (bez nich po 5 min).
- Prawdziwe dane firmy w panelu (Treści → Dane firmy): w bazie deweloperskiej adres i NIP są puste.
- Konto z rolą Redaktor do demo (Operatorzy → „Zaproś operatora”).
- Decyzja, czy Redaktor może publikować dokumenty prawne (ADR 0062: dziś tak, z ponowną akceptacją u klientów), i ocena eksportu danych bez zdjęć (ADR 0069).
- Szersze rendery hero, jeśli próg ma wrócić do 1200 px (ADR 0070).
- Development build aplikacji (bez zmian od iteracji 3), konto Stripe w trybie testowym (bez zmian).

**Uwagi**
- Dane testowe w bazie deweloperskiej po sprawdzeniach w przeglądarce:
  - agent aplikacji wstawił i usunął paragon testowy `PAR/2026/000001`: sekwencja numerów paragonów jest przesunięta o 1, a plik PDF i wiersz `files` zostały;
  - klient testowy z danych startowych ma gotowy eksport danych (limit 24 h);
  - Protokół serwisowy ma archiwalną testową wersję 3, nagłówek sekcji `admin.scooter-label` ma wersję rekordu 3 (dwa zapisy z treścią wersji 1), a operator testowy 3 wydruki.

**Wypchnięcie**
- Iteracja 7 w sześciu commitach `8e63b12`–`66a9ced` na `main`; CI zielone 19 listopada 2026 (przebieg 44475249840).

## Plan iteracji 8: raporty i domknięcie panelu (19 listopada 2026)

Plan: [iteracja 8](iteracje/iteracja-08-raporty-domkniecie-panelu.md). Etap planowania, bez kodu i bez makiet.

**Co powstało**
- Plan iteracji 8. Cel: sześć raportów z ADR 0029 z parametrami, podglądem w panelu i eksportem PDF (Chromium w Gotenbergu) i XLSX (ExcelJS) zadaniem w tle, historia uruchomień i definicje raportów w panelu; pulpit z wykresami; „Eksportuj” do XLSX i CSV na każdej liście; pozostałe tabele z macierzy operacji w panelu. Granice z iteracją 7 (Gotenberg, `DocumentRenderer`, wzór zadań) i 9 (testy obciążeniowe, spis widoków), zakres migracji 0013, kolejność kroków i szkic scenariusza demo w 9 krokach.
- Tabela pokrycia tabel w panelu (wymaganie 12): co ma dziś listę, co jest tylko w szczegółach rekordu nadrzędnego, a co nie ma miejsca w panelu (`otp_codes`, `saved_places`, `telemetry`, `scooter_commands`, `scooter_zone_presence`, `scooter_zone_control`, `payment_customers`, `report_definitions`, `report_runs`).
- 9 brakujących makiet w trzech katalogach: `32-panel-raporty`, `33-panel-pulpit`, `34-panel-domkniecie`.
- 6 ADR-ów do napisania (0071–0076), 15 pytań do autora i 8 decyzji z rekomendacją (D1–D8), lista sprawdzeń przed ADR-ami.

**Wnioski z przeglądu kodu, migracji i makiet**
- **Tabele raportów czekają od migracji 0002.** `report_definitions`, `report_runs`, typ `report_format` i sześć uprawnień `reports.*` z przydziałami ról istnieją, ale są puste i nieużywane; widoki `v_daily_revenue`, `v_zone_usage`, `v_scooter_reliability` nie mają parametrów okresu, więc D1 proponuje funkcje `fn_report_*`.
- **„Przychód” liczony z przejazdów, nie z paragonów.** `v_daily_revenue` sumuje `rentals.total_amount`, a sprzedaż z VAT według stawek, korekty i opłata za odholowanie poza VAT są w paragonach (ADR 0052, 0061). Pytanie 2 proponuje raport z częścią „sprzedaż” i „wpływy”.
- **Brak historii stanów hulajnogi.** `scooters.status` i `online` mają tylko bieżącą wartość, więc raportu wykorzystania floty (czas w serwisie, bez łączności) nie da się policzyć wiarygodnie. D4 proponuje tabelę z wyzwalaczem (ADR 0074).
- **Puste dane deweloperskie.** Baza ma kilka przejazdów z przeklikania; raporty za miesiąc byłyby puste. Pytanie 12 proponuje deterministyczny generator historii przez procedury bazy (ADR 0075), przydatny też w testach obciążeniowych iteracji 9.
- **Uprawnienie do definicji raportów.** Macierz przewiduje `content.write`, przez co Redaktor zmieniałby nazwy raportów, których nie widzi; pytanie 8 proponuje `reports.manage`.
- **Wykresy bez biblioteki.** Panel nie ma biblioteki wykresów, a PDF powstaje z HTML w API. D2 proponuje wspólną geometrię w `packages/shared` i dwa renderery (React SVG, tekst SVG), żeby panel i PDF wyglądały tak samo bez `dangerouslySetInnerHTML`.
- **Eksport list a dane osobowe i formuły.** Eksport musi maskować dane jak lista, zapisać wpis w dzienniku audytu i chronić przed wstrzyknięciem formuł w XLSX i CSV (D6, ADR 0073).
- **ExcelJS** nie miał wydań od października 2023 (ADR 0029); przed ADR 0071 trzeba sprawdzić wersję, ESM pod NestJS 12 i zapis strumieniowy.

**Do zrobienia przed implementacją**
- Odpowiedzi autora na pytania 1–15 i decyzje D1–D8.
- Makiety brakujących stanów w trzech katalogach.
- Sprawdzenia przed ADR-ami (wersje starsze niż 3 dni): ExcelJS, nagłówki i stopki stron w Chromium Gotenberga, wyzwalacz historii stanów a aktualizacje `online`, czas generatora danych.
- ADR 0071–0076.

**Odpowiedzi autora (19 listopada 2026)**
- Autor przyjął wszystkie rekomendacje: pytania 1–15 i decyzje D1–D8 bez zmian (tabela w [planie](iteracje/iteracja-08-raporty-domkniecie-panelu.md#odpowiedzi-autora-19-listopada-2026)). Najważniejsze skutki: nowe uprawnienie `reports.manage`, tabela `scooter_status_history`, generator danych historycznych `pnpm db:history`, wykresy z własnej geometrii w `packages/shared`, eksport list synchronicznie strumieniem.
- Następny krok: makiety w `32-panel-raporty`, `33-panel-pulpit`, `34-panel-domkniecie`.

**Makiety (19 listopada 2026)**
- 21 plansz panelu 1440×900 w trzech katalogach ([spis makiet](projekt/README.md#panel-operatora-raporty-pulpit-i-domknięcie-iteracja-8)):
  - `32-panel-raporty` (8): katalog, przychody z podglądem, przejazdy według stref i godzin z mapą ciepła, stany podglądu, okno eksportu ze stanami, historia uruchomień, definicja, strony PDF A4 pionowo i poziomo;
  - `33-panel-pulpit` (3): Administrator, Serwisant, Redaktor;
  - `34-panel-domkniecie` (10): okno eksportu listy, telemetria, komendy, historia stanów na karcie hulajnogi, zgody, sesje, kody SMS, zaproszenia i sesje operatorów, uprawnienia z opisem, edycja i dezaktywacja szablonu wydruku.
- Spis ekranów: 193. Plansze przygotowało trzech agentów równolegle, a PNG wyrenderował Chrome headless. Wszystkie PNG obejrzane.
- Poprawki koordynatora: plansza komend miała 312 hulajnóg zamiast 240 w ruchu (243 z wycofanymi) jak pozostałe; słupki pulpitu przyciemnione z betonu do `#6B6E75`, jak w raportach (beton na białym ma kontrast poniżej 3:1).
- Luki ze schematu i rozbieżności między planszami zebrane w planie w sekcji „Do rozstrzygnięcia w ADR 0071–0076”. Najważniejsze: dwie różne definicje wykorzystania i dostępności (raport floty i karta hulajnogi), brakujące kolumny `report_runs`, źródło komendy w `scooter_commands`, `locked` i `buffered` w telemetrii, retencja telemetrii bez zadania, uprawnienia nowych list inne niż w macierzy.
- Następny krok: sprawdzenia przed ADR-ami i ADR 0071–0076.

**Sprawdzenia i ADR 0071–0076 (19 listopada 2026)**
- **ExcelJS:** najnowsze stabilne wydanie 4.4.0 (19 października 2023), potem tylko `4.4.1-prerelease.0`. Test w katalogu tymczasowym (poza repozytorium), Node 22: import domyślny w ESM działa; `WorkbookWriter` zapisał 50 000 wierszy w 0,46 s (1,06 MB, 129 MB pamięci); formaty kwot i dat, zamrożony wiersz i autofiltr wracają po odczycie. Daty idą jako UTC, więc czas polski trzeba przeliczyć przed zapisem. `npm audit`: `uuid < 11.1.1` (v3, v5, v6 z buforem), a ExcelJS używa tylko `v4`.
- **Gotenberg 9.5.1 (Chromium) na żywo:** A4 poziomo przez `@page`, tabela 120 wierszy na 5 stronach w 0,2 s, powtarzany `thead`, stopka „Strona 2 z 5” z klas `pageNumber` i `totalPages` w `footer.html`, polskie znaki i Inter; stopka ma osobny dokument i układ trzeba w niej zbudować od nowa.
- **Kod:**
  - `online` zmienia tylko wiadomość `status` (`setConnection`), a partie telemetrii nie ruszają `status` ani `online`, więc wyzwalacz historii stanów nie zadziała przy każdej partii; `setConnection` zapisuje też powtórzony stan, więc wyzwalacz porównuje starą i nową wartość;
  - `sp_wallet_post` i `sp_issue_receipt` stemplują `now()`, a księga i paragony są tylko do dopisywania, więc generator historii nie może iść przez procedury (ADR 0075);
  - seed wstawia cennik z `valid_from = now()`;
  - `sp_purge_telemetry` nie ma zadania, które by ją wołało;
  - panel pobiera pliki przez `fetch` i `saveBlob`.
- **ADR-y** (proponowane, do akceptacji autora): 0071 moduł raportów, 0072 wykresy w panelu i w PDF, 0073 eksport list do XLSX i CSV, 0074 historia stanów hulajnogi, 0075 dane historyczne do demonstracji, 0076 domknięcie macierzy operacji.
- **Zmiany planu po ADR-ach** (sekcja w planie):
  - generator bez procedur i bez selektywnego usuwania (zmiana odpowiedzi na pytanie 12);
  - raport stref bez przychodu;
  - jedna definicja wykorzystania i dostępności;
  - eksport list jako `POST` z etykietami z panelu;
  - kolumny `locked` i `buffered` oraz retencja telemetrii w zakresie.
- **Akceptacja:** autor przyjął ADR 0071–0076 i zmiany planu po ADR-ach bez uwag (19 listopada 2026). Następny krok: implementacja według kolejności kroków w planie (krok 4: migracja 0013 i generator).

## Iteracja 8: implementacja (19 listopada 2026)

Plan: [iteracja 8](iteracje/iteracja-08-raporty-domkniecie-panelu.md), decyzje w [ADR 0071–0076](adr/README.md). Pracowali agenci etapami, każdy z raportem dla następnych: baza (migracja 0013), potem równolegle generator danych historycznych oraz core i shared, potem równolegle API raportów i pulpitu oraz API list i eksportu (w osobnym drzewie roboczym), a na końcu równolegle panel raportów i pulpitu oraz panel list (w osobnym drzewie roboczym). Potem dwa przeglądy kodu i dwa równoległe etapy poprawek (niżej). Koordynator scalał gałęzie, rozwiązywał konflikty, dopisywał drobne poprawki i domyka weryfikację.

**Baza (migracja 0013)**
- Uprawnienie `reports.manage` (tylko Administrator). Opis uprawnienia z blokadą optymistyczną (`permissions.updated_at`, `updated_by`, `version`, do 160 znaków); nazwa (do 80 znaków) i opis (do 300) definicji raportu.
- `report_runs`: chwila danych `data_as_of`, `error_code`, liczba wierszy i stron, ponowienie `retry_of`, usunięcie pliku `file_deleted_at`, tylko PDF i XLSX; widoki `v_report_run_list` i `v_report_definitions`.
- Historia stanów (ADR 0074):
  - tabela `scooter_status_history` (przedziały stanu i łączności) z wyzwalaczami AFTER na `scooters`: przedział otwarty przy nowej hulajnodze, zamknięcie i nowy przedział przy zmianie stanu albo łączności, powtórzony stan łączności pominięty;
  - tylko do dopisywania (`STATUS_HISTORY_APPEND_ONLY`), jeden otwarty przedział na hulajnogę, przedziały bez nakładania (`EXCLUDE USING gist`, rozszerzenie `btree_gist`), przedział otwarty dla istniejących hulajnóg;
  - widok `v_scooter_status_history` z przyczyną i kategorią czasu.
- 34 funkcje raportowe i pomocnicze: `fn_report_*` dla sześciu raportów, `fn_report_buckets`, `fn_report_earliest_data`, `fn_scooter_time_category`, `fn_ticket_is_failure`, `fn_wallet_balances_at`, `fn_dashboard_rides_by_hour`, `fn_telemetry_readings` (kursor po czasie).
- Kolumny z ADR 0076 z uzupełnieniem starych wierszy: `consents.source` i `revoked_by_staff`; `sessions.platform` (typ `session_platform`) i `app_version`; `otp_codes.purpose`; `scooter_commands.source` (wyzwalacz uzupełnia źródło przy wstawieniu bez niego) i `zone_id`; `staff_invitations.replaced_by`; `staff_sessions.remembered`; `document_templates.deactivated_at`; `telemetry.locked` i `buffered`.
- Procedury `sp_document_template_deactivate` (`TEMPLATE_IS_DEFAULT`) i `sp_document_template_reactivate`. `v_low_stock_parts` liczy `<` jak core, `v_doc_receipt` ma przyczynę korekty, `v_document_templates` pola aktywnej wersji i wydruki z 30 dni.
- 15 widoków nowych list; indeksy pod funkcje raportowe sprawdzone `EXPLAIN` na danych generatora.
- Stan bazy: 58 tabel, 79 widoków, 58 funkcji, 24 procedury (bez funkcji `btree_gist`; test bazy).
- Odstępstwa od planu i ADR-ów:
  - pliki raportów w istniejącym od 0002 celu `REPORT_EXPORT` zamiast nowego `REPORT` (bez nowej wartości typu);
  - źródło starych komend uzupełnione także dla komend stref z przejazdem (`ZONE`);
  - historia stanów znika kaskadą z usuniętą hulajnogą;
  - raport floty bez rozkładu baterii przy końcu przejazdu (pytanie 1), bo `rentals` nie zapisuje baterii;
  - filtr strefy w raportach bez wartości „poza strefą”;
  - ponad plan: `fn_dashboard_rides_by_hour`, `fn_telemetry_readings`, `report_runs.retry_of`, `v_report_definitions`, ograniczenie wykluczające i typ `session_platform`.
- **Raporty bez JIT:** przy JIT funkcje szeregów trwały 1,3–1,6 s (sama kompilacja JIT ponad 1 s), bez niego wszystkie poniżej 0,35 s na 90 dniach. Repozytorium raportów liczy więc w transakcji `REPEATABLE READ READ ONLY` z `SET LOCAL jit = off` i `statement_timeout`.
- **Zmiana wykonanej migracji:** 0013 zmieniła się po wykonaniu na bazie deweloperskiej dwa razy: jedna funkcja przed commitem bazy (`193da37`), potem indeks `rental_events_zone_exit_idx` po pomiarach (commit generatora `be81eb6`). Suma kontrolna w `schema_migrations` lokalnej bazy poprawiona ręcznie, jak w iteracji 7. Migracja nie trafiła na `main` ani na bazę spoza komputera autora; poprawki po przeglądzie są już w nowej migracji 0014.

**Generator danych historycznych (ADR 0075)**
- `pnpm db:history [--days 90] [--rides-per-day 200] [--seed 2026]` (`packages/db/src/cli/history.ts`, `src/history/`): deterministyczny z ziarna, wstawia wiersze z jawnymi czasami i wartościami z core, jedna transakcja na dobę. Na końcu 17 kontroli spójności (`checks.ts`): salda z księgi, paragony wobec przejazdów, płatności i zwrotów, numery paragonów rosnące z datą, przedziały historii bez nakładania i luk, magazyn z ruchów, udział wjazdów do strefy zakazu.
- Działa tylko na świeżej bazie: `pnpm db:migrate`, `SEED_SAMPLE_RENTALS=0 pnpm db:seed`, `pnpm db:history`. Odmawia przy `NODE_ENV=production` i przy dowolnych przejazdach albo paragonach w bazie (także przykładowych z seeda). 90 dób w 16,8 s.
- Odstępstwa od ADR 0075:
  - wyzwalacz cennika odrzuca `UPDATE` (`TARIFF_IMMUTABLE`), więc generator usuwa nieużytą najstarszą wersję i wstawia ją ponownie z `valid_from` na początku okna;
  - hulajnogi z otwartymi zadaniami z seeda mają w oknie stan z seeda;
  - magazyn z dostawą na początku okna i inwentaryzacją do zera na końcu;
  - numery klientów `+48 100 …` (prefiks wyboru dostawcy, nie numer abonenta);
  - zgody wcześniej niż `published_at` wersji dokumentu;
  - bez usunięć kont.
- Dane z 90 dni (20.08–18.11.2026): 17 925 przejazdów, 17 413 paragonów, 44 598 przedziałów historii stanów, 187 783 zdarzeń przejazdu, 78 670 komend, 17 964 wpisów księgi, 10 514 płatności, 64 zwroty, 507 zgłoszeń, 1 828 zadań, 1 203 klientów. Baza demonstracyjna `hulajnogi_history` na lokalnym Postgresie.

**Core i shared**
- **Core (`packages/core/src/reports`):**
  - katalog `REPORT_CATALOG` (sześć raportów: kod, uprawnienie, parametry, formaty, kafelki, wykresy, tabele, kolumny z typem wartości) i limity `REPORT_LIMITS` (okres do 366 dni, podgląd 200 wierszy i 15 s, PDF 50 wierszy, zadanie 120 s, retencja pliku 30 dni);
  - parametry w Europe/Warsaw (gotowe zakresy, granulacja dobierana do długości okresu, porównanie z poprzednim okresem), port `ReportsRepository`, budowanie modelu raportu z wierszy (`build-*.ts`), reguły uruchomień (ponowienie, przejęcie, retencja);
  - czas hulajnogi według kategorii i wskaźniki floty (`scooter-time.ts`: wykorzystanie, dostępność, MTBF);
  - port `SpreadsheetWriter` i eksport list (`list-export.ts`: limit 50 000 wierszy, 17 280 dla telemetrii, partie po 1000, 3 eksporty naraz, ochrona przed formułami, CSV ze średnikiem i BOM);
  - katalog kafelków pulpitu (`dashboard.ts`: 7 kafelków, rola widzi najwyżej 5 dozwolonych, segmenty stanu floty, „Twoje zadania”).
- **Shared:**
  - geometria wykresów w `packages/shared/src/charts` (skale, podziałki, słupki, mapa ciepła, pasek udziałów jako dane kształtów bez DOM); kolory wykresów w `docs/projekt/tokens.json` (`color.chart`, w tym rezerwacja `#AEB6FB`);
  - schematy raportów i pulpitu, zdarzenie `report.ready`, schemat żądania eksportu listy (`admin/export.ts`);
  - 15 nowych zasobów list (`admin/system-lists.ts`, `admin/reports.ts`); pola `personal` (dane klienta do maskowania i ostrzeżenia w oknie eksportu) i `money` (kwota w groszach jako liczba w złotych) w `FieldDefinition`, `money` ponad ADR 0073.
- Seed `report_definitions` według D3: wstawia brakujące wiersze z nazwą i opisem z katalogu, aktualizuje parametry i formaty, nie rusza nazwy, opisu, aktywności i kolejności; wpis w dzienniku audytu `report_definition.created` albo `report_definition.synced` z `data.source = 'catalog'`.

**API: raporty i pulpit**
- Moduł `reports` (`apps/api/src/reports`):
  - `GET /admin/reports` (katalog według uprawnień), `GET /admin/reports/{code}/preview` (podgląd w jednej migawce z limitem 15 s, `REPORT_TIMEOUT`), `POST /admin/reports/{code}/runs` (`202`, wpis `report_run.requested`, pusty raport `409 REPORT_EMPTY`);
  - `GET /admin/report-runs` (historia na kontrakcie list, także cudze uruchomienia raportów z uprawnieniem), `GET /admin/report-runs/{id}`, `GET …/{id}/file` (`409 REPORT_RUN_NOT_READY`, `410 REPORT_FILE_DELETED`), `POST …/{id}/retry` (nowy wiersz z `retry_of`);
  - `GET /admin/report-definitions`, `GET` i `PATCH /admin/report-definitions/{code}`, `POST /admin/report-definitions/reorder` z `reports.manage` i blokadą optymistyczną (wpisy `report_definition.updated`, `report_definitions.reordered`).
- **PDF:** HTML raportu w API funkcjami z ucieczką znaków (`report-html.ts`), wykresy jako tekst SVG z geometrii shared (`chart-svg.ts`), A4 pionowo albo poziomo, stopka „Strona X z N” w `footer.html` przekazanym jako `assets`, `htmlToPdf` w Gotenbergu z `RenderOptions.timeoutMs` (60 s).
- **XLSX:** ExcelJS 4.4.0 za portem `SpreadsheetWriter` (wspólny adapter `apps/api/src/common/spreadsheet/exceljs-writer.ts`), arkusz na tabelę i arkusz „Parametry”, kwoty jako liczby z formatem złotych, daty jako daty Excela w czasie polskim.
- Zadania: `report.generate` (żeton przejęcia `started_at`, zapytanie do 60 s, łączny limit migawki 45 s przez `statement_timeout` na resztę limitu, `REPORT_LIMITS.jobSnapshotTotalMs`), `reports.sweep` (co 5 min, porzucone po 15 min kończą się `REPORT_TIMEOUT` z `report.ready`), `reports.retention` (03:40 UTC, pliki po 30 dniach, wiersz zostaje).
- `report.ready` w pokoju `staff:{id}` zlecającego (Socket.IO 1.7.0); panel odpytuje `GET /admin/report-runs/{id}` co 2 s jako zapas.
- Pulpit: `GET /admin/dashboard/summary` z kafelkami według uprawnień, przejazdami dziś według godzin ze średnią z czterech poprzednich tych samych dni tygodnia, stanem floty, „Twoimi zadaniami” i grupą „Treści”; pole bez uprawnienia ma `null`.
- Odstępstwa:
  - PDF bez krótkiego nagłówka na kolejnych stronach: pełny nagłówek na pierwszej, nagłówek tabeli (`thead`) i stopka na każdej;
  - czasy w PDF jako „s”, „min” albo „X,X h”;
  - dodatkowe wpisy audytu `report_run.requested` i `report_definitions.reordered`;
  - w raporcie stref kafelek „Odholowania (zakończone w okresie)”.

**API: listy i eksport**
- `POST /admin/{zasób}/export` dla każdej listy wzorca (47 punktów; `apps/api/src/common/list-export/`, dekorator `@ListExport`): te same funkcje list i to samo maskowanie co `GET`, kolumny z etykietami z panelu w treści żądania, limit 50 000 wierszy (`422 LIST_EXPORT_LIMIT` z liczbą wierszy), wpis `list.exported`, zapis strumieniem w odpowiedzi (CSV wiersz po wierszu, XLSX `WorkbookWriter`).
- Nowe listy z poleceniami z ADR 0076 (adresy w [OpenAPI](kontrakty/openapi.json)):
  - Użytkownicy: zgody (wycofanie zgody marketingowej, `consent.revoked`), sesje (unieważnienie, `session.revoked`), kody SMS (bez kodu, „Usuń wygasłe” z podglądem liczby, `otp.purged`), zapisane miejsca na karcie klienta (usunięcie, `saved_place.deleted`);
  - Operatorzy i role: sesje i zaproszenia operatorów (unieważnienie, ponowne wysłanie), uprawnienia z edycją opisu (`permission.updated`);
  - Flota: telemetria (`fn_telemetry_readings`, hulajnoga i zakres czasu wymagane, kursor bez `total`), komendy, historia stanów (`GET /admin/scooter-status-history`);
  - Przejazdy → Zdarzenia, Strefy → Obecność w strefach i Komendy stref, Płatności → Klienci operatora;
  - Wydruki: edycja nazwy i opisu (`PATCH /admin/document-templates/{id}`), dezaktywacja i ponowna aktywacja szablonu.
- Zmiany kontraktu:
  - katalog uprawnień przeniesiony z `GET /admin/permissions` na `GET /admin/permissions/catalog` (`GET /admin/permissions` to teraz lista);
  - `POST /auth/otp/verify` i `POST /auth/refresh` przyjmują opcjonalne `platform` i `appVersion`;
  - `TEMPLATE_NAME_TAKEN` także przy tworzeniu szablonu.
- Wycofanie zgody przez operatora nie wysyła zdarzenia do klienta. `zone_id` w komendach stref tylko wtedy, gdy przyczyną jest jedna strefa.
- Kontrakty: `openapi.json` odtworzony, `asyncapi-realtime.yaml` 1.7.0.

**Panel**
- **Analiza → Raporty** (`/admin/raporty`): katalog według uprawnień, strona raportu `/raporty/[kod]` z parametrami w adresie, kafelkami, wykresami z dymkami, tabelami i stanami (ładowanie, brak danych, za długi okres, błąd), okno eksportu PDF i XLSX z `report.ready`, Historia (`/raporty/historia`) z ponowieniem i eksportem listy, Definicje (`/raporty/definicje` i `/raporty/definicje/[kod]`) z zapisem i kolejnością.
- **Pulpit** z kafelkami, przejazdami według godzin, stanem floty, „Twoimi zadaniami” i grupą „Treści”, obok „Wymaga uwagi”; odświeżanie co 60 s i po zdarzeniach `fleet`.
- Wspólny komponent wykresu `apps/web/components/admin/charts/chart.tsx` (React SVG z geometrii shared, „Pokaż jako tabelę”).
- „Eksportuj” w `ResourceList` i `InlineList` (`components/admin/list-export.tsx`, `apiDownload`) z oknem formatu, liczbą wierszy, limitem i ostrzeżeniem o danych osobowych.
- Zakładki obszarów (`areas.tsx`, `area-tabs.tsx`) i nowe listy: Flota (Telemetria, Komendy), Klienci (Zgody, Sesje, Kody SMS), Operatorzy (Sesje, Zaproszenia), Uprawnienia, Przejazdy (Zdarzenia), Strefy (Obecność w strefach, Komendy stref), Płatności (Klienci operatora); historia stanów na karcie hulajnogi, zapisane miejsca na karcie klienta, edycja i dezaktywacja szablonu wydruku.
- Style w `app/admin/analytics.css` i `lists.css`. `pl.json`: 3850 → 5191 kluczy.

**Aplikacja**
- Komunikat `mobile.notice` jako baner na mapie (`components/content-notice.tsx`, nowa plansza `31-mobile-tresci/komunikat`); zamknięcie pamiętane po skrócie treści, zmiana treści w panelu pokazuje go ponownie.
- Godziny pomocy: tekst aplikacji „Godziny pomocy: {hours}” zamiast zdania „Pomoc odpowiada {hours}.”, które z danymi startowymi dawało wielką literę w środku.
- Dane urządzenia przy logowaniu i odświeżeniu sesji (`lib/device-info.ts`): platforma, wersja aplikacji i model z `expo-device`, bez nazwy nadanej przez właściciela (często imię i nazwisko). `pl.json`: 941 → 942 klucze.

**Decyzje podjęte przy implementacji**
- **Wpływy:** płatności minus zwroty na kartę; zwrot do portfela nie jest wypływem, bo pieniądze zostają u operatora.
- **Pulpit:** zawsze 24 słupki godzin, także w dobie zmiany czasu. Grupa „Treści” tylko dla roli bez kafelków operacyjnych (Redaktor), „Twoje zadania” dla `service.read` bez `rentals.read`.
- **Pole `money`** w definicji zasobu (ponad ADR 0073): eksport zapisuje kwotę jako liczbę w złotych z formatem, a nie tekst.
- **Filtr spoza raportu** daje `400 REPORT_PARAM_NOT_SUPPORTED` z `details.param` (po przeglądzie), zamiast cicho go pominąć.

**Sprostowania ADR (ADR bez zmian)**
- **ADR 0071, raport stref bez przychodu:** uzasadnienie, że Dyspozytor nie ma `payments.read`, jest nieprawdziwe (ma je od migracji 0002). Decyzja zostaje z innego powodu: kwoty przychodu należą do raportu przychodów (`reports.revenue`), którego Dyspozytor nie ma.
- **ADR 0076, retencja telemetrii:** ADR twierdzi, że `sp_purge_telemetry` nie woła żadne zadanie. W rzeczywistości woła ją zadanie `telemetry.purge` (codziennie o 3:00, ADR 0037) z 90 dniami; nowego zadania `telemetry.retention` z planu nie dodano.
- **ADR 0074, doprecyzowanie po przeglądzie:** wykorzystanie i dostępność liczą się względem czasu z historią stanów poza wyłączeniem z ruchu (`tracked_seconds − retired_seconds`), z adnotacją w opisie tabel, gdy część okresu nie ma historii. Czas przejazdów sprzed historii wchodzi tylko do MTBF.
- **ADR 0071, porównanie miesięcy:** zakres kończący się ostatnim dniem miesiąca porównuje się z całym poprzednim miesiącem (ADR opisał tylko przypadek odwrotny).
- **ADR 0073, zamaskowane dane klienta w pliku:** komórki są puste, a nie „Klient”; okno eksportu w panelu to mówi.

**Odstępstwa od makiet**
- **Raporty:**
  - kafelek katalogu bez nazwiska zlecającego ostatnie uruchomienie;
  - raport stref: „Strefy ze sterowaniem” jako tabela, mapa ciepła w parze z „Zakończeniami według trybu”;
  - sekcje raportu w prostym układzie: szerokie na całą szerokość, reszta parami;
  - przychody bez przypisu „Saldo portfeli”;
  - Historia z wyszukiwarką i panelem filtrów zamiast chipów, bez filtra „Zlecił” (jest szybki filtr „Moje”);
  - historia definicji z dziennika audytu (wymaga `audit.read`);
  - skróty dni mapy ciepła z `Intl`, tabele skracają czas do jednej jednostki.
- **Pulpit:** bez podpisu wartości nad bieżącym słupkiem, „Pokaż jako tabelę” pod wykresem.
- **Listy:**
  - komendy stref jako dwie zakładki („Obecność w strefach”, „Komendy stref”), strona stref z mapą bez pasa zakładek;
  - wycofanie zgody i opis uprawnienia w wysuwanym panelu;
  - sesje operatorów bez oznaczenia „bieżąca sesja” (API nie zwraca identyfikatora bieżącej);
  - telemetria bez pinezki „pokaż na mapie”, „Eksportuj” w nagłówku po wyborze hulajnogi;
  - szablony wydruków z kolumną „Pola” i bez panelu „Filtry”;
  - lista komend bez drugiej linii z ładunkiem;
  - nazwy plików eksportu z nazwy zasobu (`consents-…`);
  - udziały na karcie hulajnogi liczą przedziały;
  - podtytuł listy Klienci jako opis obszaru;
  - bez `users.read` kolumny klienta pokazują „Klient” i nie sortują się.
- **Aplikacja:** godziny pomocy jako „Godziny pomocy: {hours}” (odstępstwo od plansz `pomoc` i `pomoc-offline`).

**Poprawki koordynatora**
- Scalenie gałęzi etapów API i panelu z osobnych drzew roboczych (konflikty w `apps/web/app/admin/layout.tsx` i `packages/db/src/accounts.test.ts`) i drobne poprawki między etapami.
- **Migracja 0013:** zmiana wykonanej lokalnie migracji z ręczną poprawką sumy kontrolnej (opis w części „Baza”).
- **Spis makiet:** plansza `31-mobile-tresci/komunikat` dopisana do spisu w etapie poprawek, licznik ekranów poprawiony na 194 przy domknięciu dokumentacji.

**Poprawki po przeglądzie iteracji 8 (19 listopada 2026)**

Dwa przeglądy kodu (raporty, pulpit, baza i generator; listy, eksport i aplikacja) i dwa równoległe etapy poprawek (commity `b3d6b0a` i `d4dc1b3`, scalenie `692951e`).

- **Migracja `0014_iteration8_fixes.sql`** (0013 bez zmian, liczby obiektów bez zmian):
  - przyczyna w `v_scooter_status_history`: przejazd wygasły albo nieodblokowany z `ended_at = NULL` dopasowywał się do późniejszych przedziałów; teraz początek z `reserved_at` albo `created_at`, a koniec z przejścia stanu (`STATE_CHANGED`, inaczej `updated_at`);
  - `duration_ms` w `v_report_run_list` i `response_ms` w `v_scooter_command_list` jako `bigint`;
  - `fn_wallet_balances_at` bierze ostatni wpis klienta po `id`, jak wyzwalacz ciągłości księgi;
  - `fn_report_buckets` zwraca datę początku przedziału po przycięciu do okresu;
  - kategorie czasu zaokrąglane z sum narastających, więc suma kategorii równa się czasowi z historią.
- **Raporty:** żeton przejęcia `started_at` w `report.generate` (wynik spóźnionego wykonania jest odrzucany, a jego plik usuwany), łączny limit migawki zadania 45 s, `REPORT_PARAM_NOT_SUPPORTED`, wykorzystanie i dostępność względem czasu z historią (sprostowanie ADR 0074), porównanie miesięcy.
- **Pliki:** `DELETE /files/{id}` odrzuca cele spoza plików wgrywanych przez operatora, a pliki raportów, wydruków i eksportów danych są „przypięte” (luka z iteracji 7).
- **Pulpit:** `GET /admin/dashboard/attention` maskuje nazwiska klientów bez `users.read`.
- **Generator:** trasy omijają strefę zakazu poza zamierzonymi przejazdami (wjazdy spadły z ok. 12% do 1,5%), kontrola udziału poniżej 3% od 1000 przejazdów.
- **Prywatność list:** listy, eksporty i szczegóły przejazdów, płatności, księgi, portfeli, paragonów, kart, webhooków i zwrotów pokazywały imię, nazwisko i telefon klienta roli bez `users.read`. To luka od iteracji 3 i 5, nie decyzja (ADR 0055, 0068 i 0073 mówią o ukryciu klienta). Teraz dane są maskowane (`listWithCustomerData`, `withoutCustomerData`), a filtr i sortowanie po polach klienta bez `users.read` dają `403`.
- **Eksport list:**
  - wpis `list.exported` i sprawdzenie limitu przed transakcją odczytu, więc eksport trzyma jedno połączenie z puli (wcześniej przy pełnej puli eksporty mogły się zakleszczyć);
  - najwyżej 3 eksporty naraz na instancję (`429 LIST_EXPORT_BUSY` z `Retry-After`), `connectionTimeoutMillis` puli 10 s;
  - kolejne partie bez `count(*)`, XLSX czeka na `drain` odpowiedzi;
  - eksport Historii raportów (`POST /admin/report-runs/export`).
- **Wyścigi:** unieważnienie rodziny sesji równoległe z rotacją tokenu (blokady doradcze rodziny i właściciela), równoczesne „Wyślij ponownie” zaproszenia (`409 INVITATION_ALREADY_OPEN`, `INVITATION_NOT_PENDING`).
- **Listy:** stabilny klucz listy obecności w strefach i klientów operatora płatności (`ListSource.id` z kilku kolumn), kursor telemetrii ograniczony do zakresu, `Object.hasOwn` w kolumnach eksportu i parametrach listy, brakujące teksty w `pl.json`.
- **Aplikacja:** platforma, wersja i model urządzenia w sesji; komunikat `mobile.notice` na mapie.

**Potrzebne zmiany odłożone**
- **API i shared (dla panelu):**
  - identyfikator bieżącej sesji w liście sesji operatorów (oznaczenie „bieżąca sesja”);
  - ładunek komendy w `v_scooter_command_list` (druga linia na liście komend);
  - pozycja odczytu do pinezki „pokaż na mapie” w telemetrii;
  - nazwisko zlecającego w ostatnim uruchomieniu w katalogu raportów (`lastRun`);
  - historia definicji raportu bez `audit.read` (dziś z dziennika audytu);
  - filtr „Zlecił” w Historii raportów, krótki nagłówek na kolejnych stronach PDF;
  - etykiety parametrów i opis szablonu w `DocumentTypeView` (z iteracji 7).
- **Raporty:** rozkład baterii przy końcu przejazdu (wymaga zapisu baterii w `rentals`), filtr „poza strefą”, przypis „Saldo portfeli” w przychodach.
- **Eksport danych:** zdjęcia tylko jako metadane (ADR 0069, bez zmian od iteracji 7).
- Odłożone zmiany z iteracji 6 (D7) do decyzji przy iteracji 9 (pytanie 14).

**Weryfikacja**
- Testy (koordynator, 19 listopada 2026): db 125, api 304, shared 162, core 333, symulator 54 (po iteracji 7: 87, 257, 136, 299, 54). Nowe pliki testów:
  - baza: `reports.test.ts`, `reports-repository.test.ts`, `history.test.ts` (generator na 3 dobach z kontrolą spójności, to samo ziarno na drugiej bazie, odmowa w produkcji i na bazie z przejazdami);
  - core i shared: `reports/reports.test.ts`, `charts/charts.test.ts`, `reports.test.ts`, `admin/resources.test.ts`;
  - API: `reports.e2e.test.ts`, `dashboard.e2e.test.ts`, `list-export.e2e.test.ts`, `lists.e2e.test.ts`, `telemetry-admin.e2e.test.ts`, `templates-edit.e2e.test.ts`.
- `pnpm lint`, `pnpm typecheck`, `pnpm build` przechodzą; aplikacja `tsc` i `expo lint` przechodzą.
- Gotenberg 9.5.1 na żywo w teście integracyjnym: raport A4 poziomo, stopka „Strona X z N”, powtarzany `thead`.
- W przeglądarce (agenci panelu, baza `hulajnogi_history`):
  - katalog, sześć raportów za październik z dymkami i stanami (za długi okres, brak danych, błąd), eksport PDF (3 strony) i XLSX, Historia z ponowieniem, Definicje (zapis i kolejność);
  - pulpit w trzech rolach, Serwisant bez raportu przychodów, Redaktor bez Raportów;
  - zgody z eksportem XLSX (205 KB), limit eksportu przy 193 677 zdarzeniach, komendy, historia stanów, szablony, uprawnienia, kody SMS, zaproszenia, karta klienta.
- Podgląd raportów 70–300 ms, render PDF 165–225 ms.

**Niesprawdzone**
- Panel w przeglądarce: polecenia zmieniające dane (wycofanie zgody, unieważnienia, usunięcie kodów i miejsc, dezaktywacja szablonu; pokryte testami API), stany okna eksportu „W kolejce”, „Generowanie”, „Błąd” i „Plik usunięty” (testy API), konflikt wersji definicji, przeciąganie myszą, tryb ciemny.
- Telemetria na prawdziwych odczytach (baza z generatora nie ma telemetrii).
- Komunikat `mobile.notice` w działającej aplikacji i aplikacja natywna (development build).
- Ciasteczko `admin_refresh` na `localhost` jest wspólne dla portów, a CORS poza produkcją wpuszcza każdy `http://localhost:*`, więc przy dwóch panelach naraz (np. 3002 i 3007) sesje się mieszają. Dotyczy tylko środowiska deweloperskiego.

**Sprawy dla autora**
- Wypchnięcie gałęzi `iteracja-8`, zielone CI i scalenie do `main`.
- Baza demonstracyjna do obrony: nowa baza, `pnpm db:migrate`, `SEED_SAMPLE_RENTALS=0 pnpm db:seed`, `pnpm db:history` (procedura w [scenariuszu demo](iteracje/iteracja-08-raporty-domkniecie-panelu.md#scenariusz-demo)); generator nie dopisze danych do bazy z przejazdami.
- Opublikowanie komunikatu `mobile.notice` w panelu (Konfiguracja → Treści → Bloki treści, sekcja `mobile.notice`), jeśli ma być widoczny; dane startowe go nie mają.
- Rola z `payments.read` bez `users.read` (np. własna rola księgowa) widzi teraz w płatnościach „Klient” zamiast imienia i nazwiska (poprawka prywatności).
- Ocena progów mapy ciepła i limitów raportów (wartości w nawiasach na planszach: limit podglądu 15 s, renderu 60 s, 50 wierszy tabeli w PDF, telemetria do 24 h).
- Development build aplikacji (bez zmian od iteracji 3), konto Stripe w trybie testowym (bez zmian).

**Uwagi**
- Konfiguracje w `.claude/launch.json` dla bazy demonstracyjnej: `api-history` (API z buildu na 3005 na bazie `hulajnogi_history`, bez MQTT, z kolejką zadań), `web-reports` (`next dev` na 3007 z API na 3005) i `web-reports-start` (`next start` na 3009). Adres bazy w `api-history` ma port 5433 z komputera autora.
- Generator nie działa na bazie deweloperskiej z przejazdami z przeklikania (odmowa), więc raporty z danymi pokazuje tylko osobna baza `hulajnogi_history`.

**Wypchnięcie**
- Iteracja 8 w commitach `80e66a5`–`83d223f` na gałęzi `iteracja-8`, scalona do `main` przewinięciem i wypchnięta 20 listopada 2026; CI zielone 20 listopada 2026 (przebieg 44716569333, zadanie „Lint, typy, testy, build”).

## Plan iteracji 9: jakość i obrona (27 listopada 2026)

Plan: [iteracja 9](iteracje/iteracja-09-jakosc-obrona.md). Etap planowania, bez kodu i bez makiet.

**Co powstało**
- Plan iteracji 9. Cel:
  - pomiary scenariuszy jakości Q1–Q9 z arc42 §10 i raportów na bazie z 366 dni;
  - przegląd bezpieczeństwa (STRIDE na pięciu granicach zaufania, OWASP Top 10);
  - zestawienie z zasadami ICK;
  - spis widoków;
  - development build aplikacji;
  - baza demonstracyjna z jednego polecenia, scenariusz demo całego systemu i materiał do pracy w `docs/obrona/`.

  W planie są też granice, kolejność 9 kroków i szkic scenariusza demo na 15 min.
- 6 ADR-ów do napisania (0077–0082); dwa zależą od odpowiedzi autora, a ADR 0081 (widoki zmaterializowane) powstanie tylko po przekroczeniu progu z pomiarów.
- 14 pytań do autora i 8 decyzji z rekomendacją (D1–D8).
- Makiety dopiero po przeglądach (katalog `35-poprawki-jakosci`), bo dziś nie wiadomo, które ekrany trzeba poprawić.

**Wnioski z przeglądu repozytorium**
- **Widoki:** 83 trasy strony i panelu (6 strony, 2 logowania, 75 panelu) i 38 tras aplikacji, wobec 194 makiet. Brakuje spisu zaimplementowanych widoków ze stanami, więc wymaganie 14 ma stan „w toku”.
- **Scenariusze jakości:** Q1, Q2, Q8 i Q9 mają testy, a Q3–Q7 nie były nigdy mierzone.
- **Utrata łączności (Q7):** symulator ma domyślny keepalive mqtt.js (60 s). `control offline` zamyka gniazdo, więc Last Will przychodzi od razu, ale przy zerwaniu sieci broker czeka około 90 s wobec celu 30 s (pytanie 3).
- **Bezpieczeństwo:**
  - brak limitu żądań na adres (są tylko limity domeny: kody SMS na numer, blokada logowania operatora, Geo);
  - brak nagłówków bezpieczeństwa i CSP w API i w Next.js, więc panel można osadzić w ramce;
  - broker z `allow_anonymous true`, więc każdy klient sieci może podszyć się pod hulajnogę albo sterować symulatorem;
  - token dostępu operatora działa do 15 min po unieważnieniu sesji;
  - `pnpm audit`: 4 podatności średnie (`esbuild`, `uuid`, `glob`, `minimatch`), bez wysokich i krytycznych;
  - tagi ruchome `postgis/postgis:16-3.4` i `eclipse-mosquitto:2`.
- **Konfiguracja:** w produkcji start zatrzymują atrapa płatności, atrapa silnika dokumentów i magazyn plików w pamięci, ale nie atrapa powiadomień push. Pomiary idą więc z buildu przy `NODE_ENV=development` (D2).
- **Odłożone zmiany z iteracji 5–8:** około 30 pozycji. Pytanie 10 proponuje 6 do zakresu (widocznych w demo), a resztę jako dług świadomy w §11.

**Do zrobienia przed pracą**
- Odpowiedzi autora na pytania 1–14 i decyzje D1–D8.
- Materiały z wykładu ICK albo zgoda na zestaw zastępczy (Nielsen, Shneiderman, WCAG 2.2 AA).
- Sprawdzenia przy ADR-ach (wersje starsze niż 3 dni): autocannon, `@fastify/rate-limit`, axe-core, wersje obrazów PostGIS i Mosquitto, bieżąca edycja OWASP Top 10.

**Odpowiedzi autora (27 listopada 2026)**
- Autor przyjął wszystkie rekomendacje: pytania 1–14 i decyzje D1–D8 bez zmian (tabela w [planie](iteracje/iteracja-09-jakosc-obrona.md#odpowiedzi-autora-27-listopada-2026)). Najważniejsze skutki:
  - broker MQTT z kontami i ACL (ADR 0078);
  - limity żądań i CSP (ADR 0079);
  - sesja operatora sprawdzana przy każdym żądaniu (ADR 0080);
  - keepalive hulajnogi 15 s;
  - `pnpm demo:prepare` (ADR 0082);
  - 6 odłożonych zmian w zakresie.
- Materiałów z wykładu ICK na razie brak, więc zestawienie powstaje z zestawu zastępczego (Nielsen, Shneiderman, WCAG 2.2 AA).
- Formy obrony autor nie zna, więc scenariusz ma 15 min, z wersją na 5 min i planem awaryjnym.
- Nazwę marki autor poda przed spisem widoków i zrzutami (krok 7).
- Następny krok: development build aplikacji na symulatorze iOS (krok 2).

## Iteracja 9: development build aplikacji (27 listopada 2026)

Krok 2 [planu iteracji 9](iteracje/iteracja-09-jakosc-obrona.md) (pytanie 8). Pierwsze uruchomienie aplikacji natywnej od iteracji 3.

**Środowisko**
- **Narzędzia:**
  - Xcode 27.2;
  - symulator iPhone 16 Pro z iOS 18.6, język polski;
  - CocoaPods 1.17.0 z Homebrew (wydanie z 6 lipca 2026; Homebrew zaktualizowany do 7.0.16, bo 5.1 nie rozpoznawał macOS 27).
- **Kompilacja:** `expo prebuild` i `expo run:ios --no-bundler` (0 błędów, 1 ostrzeżenie Xcode), a Metro z nowej konfiguracji `mobile-metro` w `.claude/launch.json`. Katalog `ios/` generuje prebuild i jest w `.gitignore`.
- **Usługi:** API z MQTT (`api`), symulator floty (40 hulajnóg), baza deweloperska, atrapy płatności i powiadomień.
- **Położenie symulatora:** Rynek w Rybniku (środek strefy z bazy).

**Działało bez zmian**
- **Konto:**
  - ekran startowy z renderem z biblioteki mediów;
  - rejestracja kodem SMS z zasadami;
  - sesja zachowana po ponownym uruchomieniu (`expo-secure-store`);
  - linki `hulajnogi://` (portfel, hulajnoga, historia).
- **Mapa:** MapLibre z kafelkami OpenFreeMap w trybie jasnym i ciemnym, strefy (parkowanie, wolna jazda, zakaz), hulajnogi z symulatora, położenie.
- **Płatności i przejazd:**
  - doładowanie BLIK na atrapie z webhookiem;
  - odblokowanie suwakiem w około 2 s (komenda MQTT z potwierdzeniem);
  - strefa wolnej jazdy z limitem 10 km/h;
  - zakończenie w strefie parkowania;
  - podsumowanie z miniaturą zdjęcia;
  - paragon, pobranie PDF i podgląd Quick Look.
- **Ekrany awarii:** „Nie udało się odblokować” po 10 s bez potwierdzenia (`control silent`), bez opłaty.
- **Treści:** komunikat `mobile.notice` na mapie (szkic w bazie deweloperskiej tymczasowo opublikowany i przywrócony).

**Znalezione i poprawione (tylko w aplikacji natywnej)**
- **Zgody systemowe:**
  - teksty lokalizacji, mikrofonu, Face ID i czujnika ruchu były domyślne, po angielsku („Allow … to access your location”);
  - aplikacja deklarowała uprawnienia, których nie używa (lokalizacja „zawsze”, mikrofon, Face ID, ruch, dokładna lokalizacja tymczasowa, `RECORD_AUDIO` na Androidzie).

  Teraz wtyczki w `app.json` mają polski tekst lokalizacji i aparatu i wyłączają resztę, a Info.plist ma tylko zgody na aparat, zdjęcia i lokalizację w trakcie używania.
- **Język systemowych elementów:** przycisk podglądu PDF był po angielsku („Done”), bo aplikacja nie deklarowała języka. Doszło `ios.infoPlist` z `CFBundleDevelopmentRegion` i `CFBundleLocalizations` = `pl`, więc teraz jest „OK”.
- **Pasek stanu:**
  - na ekranach aparatu był ciemny na ciemnym tle;
  - poza tym szedł za trybem systemu, a nie za motywem wybranym w aplikacji.

  Przyczyna: przy `UIViewControllerBasedStatusBarAppearance` komponent `StatusBar` nie działa na iOS. Teraz styl ustawia `statusBarStyle` stosu ekranów, a ekrany aparatu mają styl jasny.
- **Zgoda na powiadomienia:** przycisk kręcił się bez końca, bo ekran czekał na token push. Build bez podpisu zespołu Apple nie ma `aps-environment`, więc rejestracja w APNs się nie kończy. Teraz ekran nie czeka na token, a pobranie tokenu ma limit 15 s.
- **Pola kodu (BLIK, SMS):** dotknięcie komórek nie ustawiało kursora, bo ukryte pole z przezroczystością 0,01 nie odbiera dotknięć na iOS. Bez automatycznego fokusu cyfry trafiały do innego pola. Teraz komórki ustawiają fokus jawnie.
- **Wysyłka zdjęcia:** wysyłka zdjęcia parkowania zawsze kończyła się komunikatem o braku sieci. Globalny `fetch` w Expo SDK 58 to `expo/fetch`, który odrzuca obiekt `{ uri, name, type }` z React Native („Unsupported FormDataPart implementation”), zanim żądanie wyjdzie. Teraz plik idzie jako `File` z `expo-file-system`.
- **Arkusze `Modal`:** arkusz (np. „PDF gotowy”) zostawał nad nowym ekranem po linku do aplikacji albo dotknięciu powiadomienia. Teraz arkusz jest widoczny tylko na ekranie z fokusem i wraca po powrocie.
- **Atrybucja mapy:** przycisk atrybucji nachodził na kartę hulajnogi. Teraz jest pod przyciskami u góry (odstępstwo od makiet, które go nie pokazują).
- Sprawdzone `tsc` i `expo lint` aplikacji.

**Niesprawdzone**
- **Wymaga telefonu albo podpisu:** skan prawdziwego kodu QR, powiadomienia push, dodanie karty przez Stripe SDK.
- **Do przeklikania później:** arkusz udostępniania i „Pobierz moje dane”, zakończenie bez łączności (`control offline`) w aplikacji natywnej.
- **Android:** bez SDK na komputerze autora.
- **Wersja web po zmianach `CodeInput`, arkuszy i wysyłki pliku:** kod dla web się nie zmienił poza opakowaniem komórek w `Pressable`; do sprawdzenia przy przeglądzie ICK.

**Uwagi drugorzędne (do przeglądu ICK)**
- Uchwyt arkusza sugeruje przeciągnięcie w dół, ale arkusz zamyka tylko dotknięcie tła.
- Pole numeru telefonu nie formatuje cyfr w trakcie wpisywania (na ekranie kodu numer jest już sformatowany).
- Zasięg „–” w szczegółach hulajnogi dla modelu z danych startowych.

## Iteracja 9: ADR 0077 (27 listopada 2026)

**Sprawdzenia**
- **autocannon:** najnowsze wydanie 9.0.0 z 6 listopada 2026, starsze niż 3 dni (`minimumReleaseAge`). mqtt 5.16.1 i socket.io-client 4.8.4 są już w repozytorium.
- **Komputer autora:** Apple M1 Pro (8 rdzeni), 32 GB, macOS 27.0.1, Node 24, Docker 28.5.1.
- **Kod:**
  - telemetria trafia do bufora i do `fleet.updates` w oknie `TELEMETRY_FLUSH_MS` (1000 ms), a odczyt niesie czas urządzenia `ts`, więc opóźnienie da się mierzyć z zewnątrz;
  - API ignoruje telemetrię hulajnóg spoza bazy, więc flota 500 wymaga `SEED_FLEET_SIZE=500`;
  - tokeny HS256 z `sid` podpisuje `JwtCodec`, a testy tworzą token operatora bez logowania;
  - API loguje każde żądanie na poziomie `info` i nie ma zmiennej poziomu logów;
  - przy zajętej hulajnodze `POST /reservations` kończy się kodem `SCOOTER_UNAVAILABLE`.

**ADR 0077 (proponowany): metoda testów wydajności**
- **Narzędzia:** własny pakiet `tools/load` (`@hulajnogi/load`) z autocannon, mqtt.js i socket.io-client, flota z symulatora; odrzucone k6 i Artillery.
- **Baza pomiarowa:** `hulajnogi_load`: 500 hulajnóg, 366 dni z generatora po 400 przejazdów na dobę, 50 klientów i operator z sesjami w bazie, tokeny podpisane kluczem z `.env`. Polecenia odmawiają poza bazą `*_load` i w produkcji.
- **Uruchomienie:** API z buildu przy `NODE_ENV=development` z nową zmienną `LOG_LEVEL=warn`; 30 s rozgrzewki, 3 przebiegi, mediana.
- **Kryteria:** dla Q1–Q9, mieszanki REST w Q6, raportów (próg D4) i równoległych eksportów list.
- **Wyniki:** JSON w `docs/obrona/pomiary/`, zestawienie `pnpm load:report`, kolumny „Wynik”, „Metoda”, „Data” w arc42 §10.
- **Akceptacja:** autor przyjął ADR 0077 bez uwag (27 listopada 2026). Następny krok: pakiet `tools/load`, `LOG_LEVEL` i pomiary. Keepalive 15 s (pytanie 3) wchodzi z poprawkami (krok 6), żeby Q7 zmierzyć przed zmianą i po niej.

## Iteracja 9: pakiet pomiarowy `tools/load` (27 listopada 2026)

Krok 3 planu, według [ADR 0077](adr/0077-metoda-testow-wydajnosci.md).

**Co powstało**
- **Pakiet `tools/load` (`@hulajnogi/load`)**, nowy katalog `tools/*` w obszarze roboczym:
  - `pnpm load:prepare` (baza `hulajnogi_load`: 501 hulajnóg, 366 dni po 400 przejazdów, 50 klientów z saldem i operator z sesjami w bazie, hulajnoga pomiarowa #501);
  - `pnpm load:run <scenariusz>`;
  - `pnpm load:report`.

  Polecenia odmawiają poza bazą `*_load` i w produkcji. Tokeny HS256 w formacie `JwtCodec`, odnawiane co 10 min.
- **Scenariusze:** q1–q9, `reports`, `exports`; każdy przebieg zapisuje JSON (commit, środowisko, próbki, oceny, zajętość CPU i pamięci API, symulatora i generatora).
- **Zależność:** autocannon 9.0.0 z własnym plikiem typów (bo `@types/autocannon` opisuje wersję 7). Czas każdego żądania w Q6 mierzony też według punktu (`setupRequest` → `onResponse`).
- **API:** zmienna `LOG_LEVEL` (`error`, `warn`, `info`, `debug`; domyślnie `info`) dla Fastify i NestJS, w `.env.example`.
- **Konfiguracje:** `api-load` (API z buildu na 3011, `LOG_LEVEL=warn`, osobny `MQTT_CLIENT_ID`) i `simulator-load` (500 hulajnóg, osobne pliki stanu i sterowania) w `.claude/launch.json`.

**Błąd generatora znaleziony przy 366 dniach**
- Kontrola „numery paragonów rosną z datą wystawienia” odrzuciła 6 paragonów na około 146 tys. Paragon dostaje czas zdarzenia, które go wystawia (np. potwierdzenia płatności kartą chwilę po końcu przejazdu), a numer dostawał według kolejności dodania.
- Poprawka: numery doby idą według `issued_at`. Po odtworzeniu bazy wszystkie 17 kontroli spójności przechodzą; test generatora (3 doby) przechodzi.

**Próba scenariuszy (skrócone przebiegi, wyniki usunięte)**
- **Działają:** wszystkie 11 scenariuszy na bazie pomiarowej z API i symulatorem 500 hulajnóg.
- **Poprawione w skrypcie:** Q2: potwierdzenie BLIK w atrapie wymaga tokenu klienta.
- **Pierwsze sygnały do pełnych pomiarów (bez wniosków, 1 przebieg):**
  - Q6: p95 około 780 ms przy celu 300 ms, najwolniejsze `/admin/dashboard/summary` i `/admin/rentals` (około 1,2 s); pamięć API rosła z 251 do 515 MB;
  - raporty: podgląd `users` za 366 dni około 7,4 s przy progu D4 równym 3 s, reszta 0,3–3 s;
  - Q3, Q4, Q5 (1 min), Q8 i Q9 w celu;
  - Q7 przy keepalive 5 s: zerwanie sieci wykryte po 5,3 s.

**Do pomiarów właściwych**
- Uruchomić na Node 24 (`.nvmrc`, CI). Próba szła na Node 22.20 z powłoki, a wynik zapisuje wersję.
- Kolejność: Q5 (3 × 30 min) z tłem symulatora, potem Q3, Q4, Q6, Q7 przy keepalive 60 s (stan obecny), Q1, Q2, Q8, Q9, raporty, eksporty; po 3 przebiegi.
- W bazie deweloperskiej zostały bazy testowe `hulajnogi_*_api_*` z wcześniejszych przebiegów testów API (do sprzątnięcia, nie wpływają na pomiary).

## Iteracja 9: pomiary według ADR 0077 (27 listopada 2026)

Krok 4 planu. Seria od 11:01 do 14:00 na Node 24.22.2, API z buildu (`api-load`) i symulator z 500 hulajnogami (`simulator-load`), baza `hulajnogi_load`, po 3 przebiegi każdego scenariusza. Wyniki w `docs/obrona/pomiary/` (33 pliki JSON i zestawienie), mediany w [arc42 §10](arc42/10-wymagania-jakosciowe.md).

**W celu**
- **Spójność:**
  - Q1: 50 z 50 rund z jedną rezerwacją;
  - Q2: 50 z 50 płatności z jednym wpisem księgi.
- **Czasy reakcji:**
  - Q3: odblokowanie p95 77 ms;
  - Q4: pozycja w panelu p95 1,1 s (w tym okno zbierania telemetrii 1 s);
  - Q8: `UNLOCK_FAILED` najdłużej po 11,2 s i bez opłat;
  - Q9: blokada przy piątej próbie.
- **Q5:** 30 min z 500 hulajnogami bez wzrostu opóźnienia (p95 ostatniego okna 1,1 s, zmiana −1%), 0,02% brakujących odczytów, pamięć API bez wzrostu.
- **Eksporty:**
  - eksport raportów najwyżej 7,7 s (limit migawki 45 s);
  - 3 równoległe eksporty list po 43 tys. wierszy w 56 s, czwarty `429 LIST_EXPORT_BUSY`;
  - lista panelu w trakcie p95 78 ms.

**Poniżej celu (do kroku poprawek, D1)**
- **Q6:** p95 443 ms przy celu 300 ms (245 żądań/s, bez błędów).
  - Najwolniejsze: `GET /admin/dashboard/summary` 681 ms, `GET /admin/rentals` 588 ms, `GET /me/wallet` 532 ms, `GET /scooters/nearby` 422 ms, `GET /zones` 404 ms.
  - Próba z 1 przebiegiem na Node 22 dała 780 ms, więc wersja Node i rozgrzewka mają znaczenie; porównanie po poprawkach na tych samych warunkach.
- **Q7:** zamknięte gniazdo wykryte po 0,1 s, ale zerwanie sieci (`SIGSTOP`) dopiero po 88 s, bo broker czeka 1,5 × keepalive (60 s). Zgodnie z ADR 0077 to pomiar przed zmianą keepalive na 15 s (pytanie 3).
- **Raporty (D4):** podgląd `users` za 366 dni 7,5 s i `fleet_usage` 3,1 s przy progu 3 s; reszta 0,3–2,7 s. Według D4 ADR 0081 obejmie tylko te dwa raporty.

**Poprawka narzędzia w trakcie**
- Q2 w serii zgłosił 2–4 błędy powtórzonych webhooków na przebieg (`400`: pusta treść). Status płatności bywa `SUCCEEDED` przed zapisem webhooka atrapy, bo API sprawdza go też u operatora, więc skrypt nie znajdował jeszcze zdarzenia.
- Skrypt czeka teraz na zapisane zdarzenie, a Q2 powtórzony po poprawce przechodzi w 3 z 3 przebiegów. Księga w serii też była poprawna (jeden wpis na płatność), więc to błąd testu, nie systemu.

**Zmiany obok pomiarów**
- `tools/load/src/procs.ts`: proces symulatora uruchomionego przez `tsx` szukany po wzorcu `preflight.cjs … src/main.ts`.
- Konfiguracje `api-load` i `simulator-load` dostały `PATH` z Node 24, bo powłoka domyślnie ma Node 22.

**Dalej**
- Przeglądy bezpieczeństwa i ICK (krok 5).
- Poprawki (krok 6) z ponownym pomiarem Q6, Q7 i raportów:
  - keepalive 15 s;
  - punkty Q6;
  - ADR 0081 dla `users` i `fleet_usage`.

## Iteracja 9: przegląd bezpieczeństwa (27 listopada 2026)

Krok 4 planu, część pierwsza: [przegląd bezpieczeństwa](obrona/bezpieczenstwo.md) na commicie `b6bdb8f`, zakres z pytania 4. Same ustalenia, bez poprawek: o poprawkach decyduje autor według D1. Dokument dodany do repozytorium 13 grudnia 2026.

**Co powstało**
- `docs/obrona/bezpieczenstwo.md`:
  - model zagrożeń STRIDE na pięciu granicach zaufania (aplikacja, panel, hulajnoga z brokerem, operator płatności, usługi wewnętrzne);
  - lista kontrolna OWASP Top 10:2025 z odwołaniem do kodu dla każdej kategorii, także tam, gdzie ustaleń nie ma;
  - 29 ustaleń z wagą, miejscem, scenariuszem i rekomendacją;
  - wynik `pnpm audit` (4 średnie, żadna nieosiągalna w działaniu systemu) i propozycja grup poprawek z numerami ADR.
- `docs/obrona/bezpieczenstwo-trasy.md`: spis 330 tras API z deklaracją dostępu, wygenerowany z drzewa składni kontrolerów; liczba zgadza się z OpenAPI.

**Wynik**
- **Krytyczne:** 0.
- **Wysokie (poprawka w tej iteracji według D1):**
  - S1: PostgreSQL, Mosquitto, SeaweedFS i OSRM na wszystkich interfejsach, hasło bazy i klucz S3 w repozytorium, API jako superużytkownik bazy;
  - S2: anonimowy broker MQTT bez ACL;
  - S3: bez `NODE_ENV` API startuje jako development ze znanymi sekretami i na `0.0.0.0`;
  - S4: konta operatorów z seedu ze wspólnym słabym hasłem i TOTP zakładanym przez pierwszą osobę;
  - S5: limity prób kodu SMS, hasła i powtórki TOTP do obejścia równoległymi żądaniami.
- **Średnie (S6–S16, decyzja autora):** limity żądań, nagłówki i clickjacking, sesja operatora i Socket.IO po unieważnieniu, położenie hulajnogi w cudzym przejeździe, dane klienta bez `users.read` w analizie strefy i w `rentals.changed`, eskalacja przez `staff.manage`, kod SMS w logu w produkcji, tokeny w logach, brak wpisów o zdarzeniach bezpieczeństwa, modyfikowalny dziennik audytu.
- **Niskie (S17–S29):** do arc42 §11, chyba że autor zdecyduje inaczej.
- **Mocne strony:** domyślna odmowa i deklaracja dostępu na każdej trasie, brak IDOR w punktach klienta, SQL tylko z parametrów i białych list, argon2id, AES-256-GCM dla TOTP, rotacja tokenów odświeżających z wykrywaniem ponownego użycia, Gotenberg bez sieci (sprawdzone próbą SSRF).

**Uwagi poboczne**
- Ciasteczko sesji panelu nazywa się `hj_staff_refresh`, a `CLAUDE.md` używał nazwy `admin_refresh` (poprawione).
- Skrypt spisu tras może stać się testem API (deklaracja dostępu sprawdzana statycznie).

**Dalej:** przegląd ICK (druga część kroku 4), potem decyzja autora o poprawkach (krok 5).

## Iteracja 9: zestawienie ICK (13 grudnia 2026)

Krok 4 planu, część druga: [zestawienie interfejsu z zasadami ICK](obrona/ick.md), zakres z pytania 1 i D7. Same ustalenia, bez poprawek (D1).

**Co powstało**
- **Pakiet `tools/a11y` (`pnpm a11y:scan`):**
  - axe-core 4.14.1 w Chrome z systemu przez playwright-core 1.65.2 (obie wersje starsze niż 3 dni; najnowsza 1.66.0 z 10 grudnia odpada);
  - trasy zbierane z plików tras Next.js i Expo Router, parametry tras dynamicznych z bazy;
  - tryb jasny i ciemny bez przeładowania;
  - próba klawiatury w panelu i na stronie (Tab, widoczność fokusu, nazwa);
  - cele dotykowe w aplikacji;
  - sesje operatora i klienta w bazie z prawdziwym tokenem odświeżającym, unieważniane po przeglądzie;
  - wynik JSON i `podsumowanie.md` w `docs/obrona/ick/axe/`.
- **Przebieg na bazie `hulajnogi_history`:** 77 tras panelu, 6 strony i 38 aplikacji web, każda w obu trybach, bez błędów.
- **Kontrast par tokenów** z `tokens.json` liczony wzorem WCAG; tabela w zestawieniu.
- **Zestawienie:** 10 heurystyk Nielsena, 8 zasad Shneidermana i wybrane kryteria WCAG 2.2 AA z dowodem dla panelu i aplikacji. Do tego 28 ustaleń z wagą i 5 zrzutów w `docs/obrona/ick/zrzuty/`.

**Wynik**
- **Wysokie:**
  - U1: kolor akcji `#2B3FF5` jako tekst w trybie ciemnym ma 2,1–2,6:1 we wszystkich klientach, wbrew zasadzie 5 design systemu. W panelu to 481 elementów na 74 z 77 tras, a w kodzie aplikacji 42 miejsca. Token `#7A88FF` istnieje, ale kod używa go tylko do linii na mapie.
  - U2: w trakcie przejazdu `RideTakeover` zabiera pomoc i zgłoszenie problemu.
  - U3: odblokowanie tylko przesunięciem, bez alternatywy jednym dotknięciem (WCAG 2.5.7).
  - U4: „Zablokuj” na mapie floty jednym kliknięciem, także w trakcie przejazdu klienta. Reguła w core ogranicza tylko `UNLOCK`.
- **Średnie (U5–U18):**
  - niezapisane zmiany bez ostrzeżenia;
  - kody błędów bez tłumaczeń;
  - tytuły stron (jeden w panelu, brak w aplikacji web, `lang="en"`);
  - zakończenie przejazdu bez potwierdzenia;
  - kontrast w trybie jasnym i obramowania pól;
  - wejście do ekranów aplikacji z adresu kończy się na `/witaj`;
  - fokus w szufladach;
  - role ARIA bez stanu;
  - cele dotykowe i duży tekst;
  - komunikaty o stanie (zadania w tle, VoiceOver);
  - stan połączenia tylko kolorem;
  - koniec sesji panelu bez ostrzeżenia;
  - ponowienie po błędzie;
  - hulajnogi tylko na mapie i brak ograniczenia ruchu w aplikacji.
- **Niskie (U19–U28):** do arc42 §11, chyba że autor zdecyduje inaczej.
- **Mocne strony:**
  - spójne komponenty i design system;
  - polski język i formaty;
  - stan list w adresie;
  - widoczny fokus;
  - bogata informacja o stanie przejazdu i płatności z naprawą błędów;
  - uwierzytelnianie bez blokady wklejania.

**Uwagi z przeglądu**
- Wersja web aplikacji odtwarza sesję dopiero po pierwszym renderze, więc skaner otwiera ekrany z sesją od `/` i nawiguje historią przeglądarki (to samo zjawisko opisuje U10).
- Próba klawiatury porównuje styl elementu, rodzica i dziadka przed fokusem i po nim. Dwa edytory Markdown to fałszywy alarm (ramka na dalszym przodku).
- Kod: przegląd panelu i aplikacji robiły dwa agenty z listą pytań; kluczowe ustalenia sprawdzone ponownie w kodzie.
- Wymaganie 16 zmienia stan na „w toku” (zestawienie jest, poprawki po decyzji autora).

**Dalej:** decyzja autora o poprawkach z obu przeglądów (krok 5), potem makiety `35-poprawki-jakosci`, ADR 0078–0082 i poprawki (krok 6).

## Iteracja 9: decyzja o poprawkach, ADR-y i makiety (13 grudnia 2026)

Krok 5 planu. Autor zdecydował (D1): **poprawiamy wszystkie ustalenia wysokie i średnie** z obu przeglądów, czyli S1–S16 z [przeglądu bezpieczeństwa](obrona/bezpieczenstwo.md) i U1–U18 z [zestawienia ICK](obrona/ick.md). Niskie trafiają do [arc42 §11](arc42/11-ryzyka-i-dlug-techniczny.md), poza tymi, które naprawia ten sam mechanizm co poprawka średnia (S17, S18, S21, S29, U23, U25, U26).

**Co powstało**
- **Plan poprawek** w [planie iteracji 9](iteracje/iteracja-09-jakosc-obrona.md#decyzja-autora-o-poprawkach-13-grudnia-2026): 16 grup z ustaleniami, ADR-em, migracją i ponownym pomiarem oraz kolejność w kroku 6 (fundament, bezpieczeństwo, wydajność, interfejs, odłożone zmiany).
- **ADR 0078–0080 i 0083–0087** (zaakceptowane, według odpowiedzi z 27 listopada i rekomendacji z przeglądów):
  - [0078](adr/0078-uwierzytelnianie-i-acl-brokera-mqtt.md): konto na każdą hulajnogę z ACL `%u`, hasła z HMAC sekretu, `use_username_as_clientid`, bez portu 9001, keepalive 15 s, wiązanie potwierdzenia z tematem i okno czasu urządzenia (S2, S21);
  - [0079](adr/0079-limity-zadan-i-naglowki.md): `@fastify/rate-limit` 11.3.0, klucz z tokenu albo adresu (żeby nie zatrzymać pomiaru Q6 i NAT-u), nagłówki API, CSP panelu i strony z `frame-ancestors 'none'`, sprawdzanie `Origin` przy odświeżeniu sesji, `/docs` tylko poza produkcją (S6, S7, S17, S18);
  - [0080](adr/0080-sesja-operatora-przy-kazdym-zadaniu.md): stan sesji z bazy z pamięcią 10 s, rozłączanie gniazd przy unieważnieniu, dezaktywacji, zmianie ról i `exp`, ostrzeżenie o końcu sesji panelu z przedłużeniem (S8, U16);
  - [0083](adr/0083-infrastruktura-lokalna-i-rola-bazy.md): porty na `127.0.0.1`, `pnpm infra:secrets` z sekretami w `.env` i plikami w `infra/.generated/`, rola `hulajnogi_app` bez superużytkownika, procedury z DDL jako `SECURITY DEFINER`, pg-boss w schemacie roli aplikacji, testy API na uprawnieniach roli, dziennik audytu tylko do dopisywania (S1, S16);
  - [0084](adr/0084-konfiguracja-domyslnie-zamknieta.md): `NODE_ENV` domyślnie `production`, wartości deweloperskie tylko przy jawnym trybie, odmowa startu przy atrapach SMS i push, `API_HOST=127.0.0.1`, operatorzy startowi przez zaproszenia (S3, S4, S13);
  - [0085](adr/0085-przydzial-rol-w-granicach-uprawnien.md): nadawane uprawnienia muszą być podzbiorem uprawnień zlecającego, także przy zmianie konta innego operatora i edycji roli (S12);
  - [0086](adr/0086-dziennik-zdarzen-bezpieczenstwa-i-logi.md): zdarzenia logowania i sesji w dzienniku audytu z kafelkiem na pulpicie, serializer logu bez adresów z zapytaniem, token zaproszenia we fragmencie adresu i w treści `POST`, błędy `pg` bez wartości, rekurencyjne maskowanie i AAD w szyfrogramie TOTP (S14, S15, S29);
  - [0087](adr/0087-dostepnosc-i-uzytecznosc-interfejsu.md): token `accentText`, `lineStrong`, test kontrastu par tokenów, `LOCK` z panelu odrzucany w trakcie przejazdu, potwierdzenia odblokowania bez suwaka i zakończenia przejazdu, pomoc w trakcie przejazdu, strażnik niezapisanych zmian, test kompletności tłumaczeń błędów, tytuły i `lang`, fokus, ARIA, cele dotykowe, duży tekst, ograniczenie ruchu, lista „W pobliżu”, komunikaty zadań w tle i stan połączenia (U1–U18, U23, U25, U26).
- **Niskie ustalenia w arc42 §11:** S19, S20, S22, S23, S25–S28 i U19–U22, U24, U27, U28, każde z działaniem. Poprawione dwa istniejące wiersze (nazwa ciasteczka `hj_staff_refresh`, unieważniona sesja z odesłaniem do ADR 0080).

**Sprawdzone przy ADR-ach**
- **Mosquitto 2.1.2** z obrazu w repozytorium. Plik haseł w formacie `$7$` (PBKDF2-SHA512, 1000 iteracji) da się odtworzyć `crypto.pbkdf2Sync`. Próba na tymczasowym brokerze:
  - własna telemetria przechodzi;
  - publikacja jako inna hulajnoga jest odrzucana bez komunikatu;
  - złe hasło i klient anonimowy dostają „not authorised”;
  - identyfikator klienta jest zastępowany nazwą konta.
- **PostgreSQL 16.4:** rola bez `CREATE` na bazie tworzy tabele w schemacie, którego jest właścicielem, ale `CREATE SCHEMA IF NOT EXISTS` kończy się błędem uprawnień. Stąd `createSchema: false` w pg-boss 12.38.2.
- **Kontrast:** `#7A88FF` ma 5,74:1 do tła i 5,15:1 do powierzchni trybu ciemnego, ale tylko 4,50:1 na tle aktywnej pozycji menu. Obramowanie `#868990` ma 3,50:1 i 3,24:1 w trybie jasnym.
- **Raport `users` ponad progiem:** jego funkcje SQL dla dat z pomiaru liczą się w około 0,3 s łącznie, przy 7,5 s podglądu w pomiarze. `fleet_usage_by_scooter` to 0,47 s przy 3,1 s. Przyczyna leży poza samymi funkcjami, więc **ADR 0081 czeka na profilowanie** w kroku 6. ADR 0082 (baza demonstracyjna) zostaje przed scenariuszem (krok 8).

**Makiety `35-poprawki-jakosci`**
- **20 plansz:** 8 panelu (1440×900) i 12 aplikacji (390×844, 2×). Przygotowało je dwóch agentów równolegle, PNG wyrenderował Chrome headless. Wszystkie PNG obejrzane. Spis i ustalenia są w [README projektu](projekt/README.md#poprawki-jakości-panel-i-aplikacja-iteracja-9). Spis ekranów: 214.
- **Zmiany ADR po planszach:**
  - **ADR 0080:** przedłużenie sesji przez `POST /admin/auth/reauth` (hasło i TOTP); po wygaśnięciu okno „Sesja wygasła” bez utraty pracy.
  - **ADR 0087:**
    - `lineStrong` `#8A8C93` i `#737781`, bo `#8E9097` z zestawienia ICK ma tylko 2,94:1 na tle strony;
    - ciemny `accentTint` `#21264A`;
    - arkusz zakończenia tylko w strefie parkowania;
    - bez drugiego potwierdzenia, gdy start przechodzi przez bramkę płatności.
- **Czego nie da się zrobić:** przycisku „Wstecz” przeglądarki App Router nie zatrzyma, więc działa tylko `beforeunload`. Opis w pracy.
- **Decyzja autora (13 grudnia 2026, pytanie z planszy zgłoszenia z przejazdu):** pilna usterka zgłoszona w trakcie jazdy (hamulce, koło, kierownica) **nie** pozwala zakończyć przejazdu poza strefą parkowania. Reguła strefy zostaje bez zmian. Zgłoszenie nie kończy przejazdu, a rada brzmi „zatrzymaj się, zejdź, poprowadź do strefy parkowania; po wypadku 112”.

**Następny krok:** krok 6, poprawki według kolejności z planu, zaczynając od grup 1–2 (ADR 0083, 0084).

## Iteracja 9: grupy 1–2 poprawek, infrastruktura, rola bazy i konfiguracja (13 grudnia 2026)

Krok 6 planu, grupy 1 i 2 ([ADR 0083](adr/0083-infrastruktura-lokalna-i-rola-bazy.md), [ADR 0084](adr/0084-konfiguracja-domyslnie-zamknieta.md)). Poprawia S1, S3, S4, S13 i S16 z [przeglądu bezpieczeństwa](obrona/bezpieczenstwo.md).

**Co powstało**
- **Porty:** każdy port w `infra/docker-compose.yml` ma adres `127.0.0.1:`, a nasłuch WebSocket brokera na 9001 zniknął (także z `mosquitto.conf`). API słucha na `API_HOST`, domyślnie `127.0.0.1`.
- **`pnpm infra:secrets`** (`infra/scripts/secrets.mjs`, bez zależności, woła je `pnpm infra:up` przed i po `docker compose up`):
  - tworzy `.env` z `.env.example`;
  - uzupełnia puste sekrety losowymi wartościami;
  - wpisuje hasło właściciela do `DATABASE_URL`;
  - zapisuje tożsamość API dla SeaweedFS bez akcji `Admin` do `infra/.generated/seaweedfs/s3.json` (akcje ograniczone do zasobnika `hulajnogi`), a `infra/seaweedfs/s3.json` zniknął z repozytorium;
  - ustawia hasła ról `hulajnogi` i `hulajnogi_app` przez `psql` w kontenerze, z wartościami na standardowym wejściu;
  - Compose wymaga `POSTGRES_PASSWORD` (`${POSTGRES_PASSWORD:?…}`).
- **Migracja 0015:**
  - rola `hulajnogi_app` z uprawnieniami z ADR 0083 i domyślnymi uprawnieniami dla kolejnych migracji, bez dostępu do `schema_migrations`;
  - `audit_log`, `wallet_ledger` i `telemetry` tylko do odczytu i dopisywania, `scooter_status_history` tylko do odczytu;
  - `SECURITY DEFINER` z przypiętym `search_path` dla dwóch procedur partycji telemetrii i wyzwalacza historii stanów;
  - wyzwalacze `AUDIT_LOG_APPEND_ONLY` na `UPDATE`, `DELETE` i `TRUNCATE` dziennika audytu;
  - schemat `pgboss` z obiektami przekazany roli aplikacji.
- **API na roli aplikacji:**
  - pula i pg-boss (`createSchema: false`) łączą się przez `API_DATABASE_URL`;
  - przy starcie API sprawdza `is_superuser`: w produkcji superużytkownik zatrzymuje start, w trybie deweloperskim jest ostrzeżenie;
  - testy API przekazują aplikacji `appDatabaseUrl(...)` (`options=-c role=hulajnogi_app`), więc wszystkie 309 testów API działa na uprawnieniach roli.
- **Konfiguracja domyślnie zamknięta:**
  - `NODE_ENV` domyślnie `production`;
  - w produkcji start zatrzymuje każdy z problemów, a komunikat wymienia wszystkie naraz: brak sekretu albo wartość deweloperska (JWT, TOTP, S3), brak `MQTT_SECRET`, ten sam klucz JWT i TOTP, `SMS_PROVIDER=log`, `PUSH_PROVIDER=fake`, atrapy płatności, plików i dokumentów;
  - w trybie deweloperskim API wypisuje przy starcie listę wartości deweloperskich w użyciu (`devValuesInUse`);
  - nowa zmienna `SMS_PROVIDER` ma jedną wartość, `log`.
- **Konta startowe:**
  - `pnpm db:seed` zakłada operatorów bez hasła i wypisuje link aktywacji każdego nowego konta (`inviteExistingStaff`, ta sama droga co `db:staff:create`); istniejące konta zostają bez zmian;
  - `SEED_ADMIN_PASSWORD` zniknął;
  - seed i generator historii odmawiają przy `NODE_ENV=production`, także gdy zmienna jest pusta;
  - klucze S3 seed bierze z `.env`, bez wartości z repozytorium.
- **Nowe polecenia:**
  - `pnpm db:totp:rekey [--from <klucz>]` przeszyfrowuje sekrety TOTP nowym `TOTP_ENCRYPTION_KEY`, domyślnie z klucza deweloperskiego (tylko poza produkcją); sekret, który nowy klucz już otwiera, pomija;
  - `pnpm db:with <baza> <polecenie>` uruchamia polecenie z `DATABASE_URL` innej bazy klastra; używają go konfiguracje `api-history` i `api-load` zamiast adresu z hasłem.
- **Testy:**
  - `packages/db/src/app-role.test.ts`: brak superużytkownika, zmiany schematu i dostępu do stanu migracji, tylko dopisywanie do dziennika i księgi, wyzwalacz dziennika także dla właściciela, procedury partycji przez rolę aplikacji, schemat `pgboss`;
  - `apps/api/test/config.test.ts`: tryb produkcyjny bez `NODE_ENV`, wartości deweloperskie, adres roli aplikacji;
  - test seeda bez haseł w `accounts.test.ts`.
  - Razem 989 testów przechodzi (shared 162, core 333, simulator 54, db 131, api 309); lint i typecheck przechodzą.

**Uściślenia przy wdrożeniu** (decyzje ADR bez zmian, szczegóły wykonania):
- **Adres API do bazy:** API wyprowadza swój adres z `DATABASE_URL`, zmieniając tylko konto na `APP_DB_USER` z `APP_DB_PASSWORD`. Jawny `API_DATABASE_URL` jest opcjonalny. Osobny adres w `.env` wskazywałby złą bazę w konfiguracjach, które podmieniają `DATABASE_URL` (`api-history`, `api-load`).
- **Wartości z repozytorium:** `infra:secrets` traktuje znane wartości deweloperskie jak puste i zastępuje je: hasło `hulajnogi`, klucze S3 i klucz JWT. Bez tego `.env` autora zostałby przy kluczach S3 z repozytorium.
- **Starszy `.env` bez `NODE_ENV`:** dostaje `NODE_ENV=development`, bo inaczej po zmianie trybu domyślnego API nie wystartuje lokalnie.
- **`db:staff:create` działa w produkcji.** ADR 0084 wymienia je wśród poleceń, które odmawiają, ale to jedyna droga do pierwszego administratora. Nie używa danych deweloperskich ani haseł. Odmawiają seed i generator historii.
- **Wyzwalacz dziennika audytu** obejmuje też `TRUNCATE`, którego wyzwalacz wierszowy nie widzi.
- **Rola przed migracją:** `infra:secrets` tworzy rolę aplikacji, jeśli jej nie ma, żeby od razu dostała hasło. Migracja 0015 wtedy ją pomija.
- **Symulator** nie ma dziś wartości zależnych od trybu. Hasło brokera z `MQTT_SECRET` (grupa 3, ADR 0078) będzie wymagane niezależnie od `NODE_ENV`.
- **Sprawdzenie superużytkownika:** gdy baza jest niedostępna przy starcie, w trybie deweloperskim kończy się ostrzeżeniem, a nie błędem, bo generowanie OpenAPI startuje aplikację bez bazy.

**Sprawdzone na komputerze autora**
- **`pnpm infra:up`:** uzupełnił `.env` i ustawił hasła ról. Kontenery wstały ponownie z portami tylko na `127.0.0.1` (PostgreSQL 5433, Mosquitto 1883, SeaweedFS 8333, OSRM 5001 i 5002, Gotenberg 3010). Port 9001 zniknął.
- **Migracja 0015 i przeszyfrowanie TOTP** na `hulajnogi`, `hulajnogi_history` i `hulajnogi_load` (`pnpm db:with …`): w dwóch pierwszych przeszyfrowany jeden sekret TOTP, w trzeciej żadnego. Klucz TOTP i JWT są nowe, więc zalogowane sesje panelu i aplikacji trzeba odnowić. Przed kolejnym pomiarem trzeba ponowić `pnpm db:with hulajnogi_load pnpm load:prepare`, bo tokeny kont pomiarowych podpisał stary `JWT_SECRET`.
- **`api-local` na roli aplikacji:**
  - w bazie 6 połączeń `hulajnogi_app` i żadnego superużytkownika;
  - pg-boss uruchomił kolejkę w przejętym schemacie, a partycje telemetrii powstały przez `SECURITY DEFINER`;
  - `/health` zwraca `ok` z bazą i silnikiem dokumentów, a log pokazuje `Server listening at http://127.0.0.1:3001`;
  - ostrzeżenie startowe wymienia tylko atrapy SMS, push i płatności.
- **SeaweedFS z nowymi kluczami:** zapis, odczyt, nagłówek, lista i usunięcie przechodzą. Utworzenie zasobnika daje `AccessDenied`, a stare klucze z repozytorium `InvalidAccessKeyId`.
- **`pnpm db:seed` na świeżej bazie** wypisał trzy linki aktywacji: administrator, dyspozytor, serwisant. Przy `NODE_ENV=production` odmawia.

**Scenariusz demo**
1. `docker ps`: porty tylko na `127.0.0.1`. Z innego komputera w sieci połączenie z 5433 albo 1883 się nie udaje.
2. `docker compose exec postgres psql -U hulajnogi -d hulajnogi -c "UPDATE audit_log SET action='x'"` kończy się `AUDIT_LOG_APPEND_ONLY`.
3. Jako rola aplikacji (`psql … "options=-c role=hulajnogi_app"`): `DROP TABLE users` i `DELETE FROM wallet_ledger` kończą się „permission denied”.
4. `NODE_ENV= node apps/api/dist/main.js` (pusty tryb, czyli produkcja): start kończy się listą problemów konfiguracji.
5. `pnpm db:seed` na nowej bazie wypisuje linki aktywacji zamiast wspólnego hasła.

**Następny krok:** grupy 3–9 (bezpieczeństwo), zaczynając od grupy 3: uwierzytelnianie i ACL brokera MQTT (ADR 0078).

## Iteracja 9: grupa 3 poprawek, konta i ACL brokera MQTT (13 grudnia 2026)

Krok 6 planu, grupa 3 ([ADR 0078](adr/0078-uwierzytelnianie-i-acl-brokera-mqtt.md)). Poprawia S2 i S21 z [przeglądu bezpieczeństwa](obrona/bezpieczenstwo.md).

**Co powstało**
- **Broker bez połączeń anonimowych:** `mosquitto.conf` ma `allow_anonymous false`, plik haseł, ACL i `use_username_as_clientid true`. Identyfikator klienta to nazwa konta, więc hulajnoga nie przejmie sesji innej.
- **Konta:**
  - `backend` (odczyt i zapis `scooters/#` i `simulator/#`);
  - `simulator` (tylko `simulator/#`);
  - `observer` (tylko odczyt `scooters/#`, `simulator/status` i `simulator/control/result`);
  - po jednym na hulajnogę, z nazwą równą numerowi z tematu. Wzorce ACL `%u` pozwalają hulajnodze publikować tylko `scooters/{własny numer}/telemetry|status|ack` i czytać tylko `scooters/{własny numer}/cmd`.
- **Hasła:** `base64url(HMAC-SHA256(MQTT_SECRET, "mqtt:" + nazwa))`, liczone przez `mqttPassword` z nowego punktu wejścia `@hulajnogi/shared/mqtt-auth`. Używają go API, symulator i `tools/load`.
- **`pnpm infra:mqtt-users`** (`infra/scripts/mqtt-users.mjs`, bez zależności; `pnpm infra:up` woła je przed startem kontenerów i po starcie bazy):
  - zbiera numery hulajnóg ze wszystkich baz klastra (`hulajnogi`, `hulajnogi_history`, `hulajnogi_load`, bez tymczasowych baz testów) i dokłada 1..`SIM_FLEET_SIZE`;
  - zapisuje `infra/.generated/mosquitto/passwd` (format `$7$`: PBKDF2-SHA512, 1000 iteracji, losowa sól) i `acl` z prawami `0600`;
  - przeładowuje działający broker: kopia plików do `/mosquitto/auth` i SIGHUP, bez restartu i bez zrywania połączeń.
- **API:**
  - łączy się kontem `MQTT_USERNAME` (domyślnie `backend`) z hasłem z `MQTT_SECRET`;
  - `MQTT_CLIENT_ID` zniknął z konfiguracji, `.env.example` i `.claude/launch.json`;
  - log pokazuje adres brokera bez poświadczeń (`redactMqttUrl`).
- **Symulator:**
  - każda hulajnoga loguje się swoim numerem (identyfikator klienta `0142` zamiast `scooter-0142`) z keepalive `SIM_KEEPALIVE_S` (domyślnie 15 s);
  - sterowanie łączy się kontem `simulator`;
  - bez `MQTT_SECRET` symulator nie startuje.
- **Wiązanie tożsamości w API (S21):**
  - `handleAck` dostaje numer z tematu i odrzuca z ostrzeżeniem potwierdzenie komendy innej hulajnogi; numer adresata podaje nowa metoda portu `CommandRepository.scooterNumber`;
  - reguła `deviceTimeRejection` w core przyjmuje `ts` odczytu i potwierdzenia tylko w oknie od `now − 24 h` do `now + 30 s`. Wcześniej tolerancja w przód wynosiła 60 s, a w przeszłość nie było granicy;
  - odrzucona telemetria jest liczona (`TelemetryService.rejectionStats`) i logowana raz na hulajnogę i powód.
- **`tools/load`:**
  - sonda Q7 łączy się kontem hulajnogi, z domyślnym keepalive 15 s;
  - Q8 wysyła `silence` i `unsilence` przez `POST /admin/simulator/commands` z tokenem operatora i czyta wynik kontem `observer`, zamiast publikować na `simulator/control`.
- **Kontrakty:** MQTT 1.4.0 (konta, ACL, keepalive 15 s, okno czasu `ts`, potwierdzenie tylko z tematu adresata; treść wiadomości bez zmian) i symulatora 1.1.0 (konta `simulator` i `observer`). Oba mają `securitySchemes` typu `userPassword`.
- **Testy:**
  - `packages/shared/src/mqtt-auth.test.ts`: formuła hasła, zgodność z kopią generatora, adres bez poświadczeń;
  - okno czasu w `packages/core/src/telemetry/telemetry.test.ts`;
  - w `apps/api/test/fleet.e2e.test.ts` potwierdzenie z cudzego tematu i z czasem spoza okna nie zmienia komendy, a telemetria spoza okna jest liczona i nie zmienia stanu; testy API potwierdzają komendy przez `ackCommand` z tematu adresata;
  - `apps/api/test/mqtt-acl.integration.test.ts` z prawdziwym brokerem: połączenie anonimowe, złe hasło i hasło innej hulajnogi są odrzucane, publikacja tylko pod własnym numerem, brak odczytu cudzej telemetrii, komendy tylko od backendu, tematy symulatora niedostępne dla hulajnogi i obserwatora. Test działa tylko przy brokerze z kontami, CI go pomija.
  - Razem 1000 testów przechodzi (shared 165, core 334, simulator 54, db 131, api 316 z 5 testami ACL na brokerze); lint i typecheck przechodzą.

**Uściślenia przy wdrożeniu** (decyzje ADR bez zmian, szczegóły wykonania):
- **Dwie kopie formuły hasła:** ADR 0078 mówi o jednej funkcji w `packages/shared`. Generator plików jest skryptem bez zależności uruchamianym przed instalacją pakietów, więc ma kopię w `infra/scripts/lib/mqtt-auth.mjs`. Test w shared sprawdza, że obie dają te same hasła. Funkcja w shared jest pod osobnym punktem wejścia, bo używa `node:crypto`, a indeks pakietu trafia do panelu i aplikacji.
- **Obserwator czyta też `simulator/control/result`:** Q8 potrzebuje wyniku polecenia, a polecenia wysyła teraz przez API, tak jak panel. ADR wymienia dla obserwatora tylko `scooters/#` i `simulator/status`.
- **Konta z wszystkich baz klastra:** baza historii i baza pomiarowa mają inne floty niż baza deweloperska (pomiary: 501 hulajnóg). Jeden broker obsługuje wszystkie, więc plik haseł ma ich sumę (504 konta u autora).
- **Prawa plików:** Mosquitto 2.1 ostrzega przed plikiem haseł czytelnym dla innych, a zapowiada odmowę. Pliki na komputerze mają `0600`, a kontener kopiuje je dla użytkownika `mosquitto` przy starcie i przy przeładowaniu.
- **`MQTT_USERNAME`:** nowa zmienna z wartością domyślną `backend`. `api-load` używa tego samego konta co API deweloperskie, więc przed pomiarem `api` musi być zatrzymane (tak jak wcześniej przy wspólnym `MQTT_CLIENT_ID`).
- **Potwierdzenie z czasem spoza okna** jest odrzucane jak cudze, więc komenda kończy się limitem (`TIMEOUT`).

**Sprawdzone na komputerze autora**
- **`pnpm infra:up`:** wygenerował 504 konta (3 stałe i 501 hulajnóg z trzech baz) i uruchomił broker z kontami bez ostrzeżeń o prawach plików.
- **`api-local` i `simulator`:**
  - broker zalogował `backend`, `simulator` i 40 hulajnóg z keepalive 15 s;
  - po 20 s wszystkie 40 hulajnóg było online w bazie ze świeżą telemetrią;
  - komenda `RING` z panelu (przez API) przeszła w `ACKED`, a polecenia symulatora `silence` i `unsilence` wróciły z `ok = true`.
- **Test ACL na brokerze:** 5 z 5 przypadków przechodzi; w logu brokera odrzucenia `not authorised` dla anonimowego i złych haseł.
- **Pomiary:** plan wymaga ponowienia Q7, Q3 i Q5 (telemetria i komendy przez broker z kontami), a zmiana scenariusza dokłada Q8. Wcześniej trzeba ponowić `pnpm db:with hulajnogi_load pnpm load:prepare` (nowy `JWT_SECRET` z grup 1–2). Q7 mierzy teraz domyślnie keepalive 15 s (wcześniejszy wynik dotyczył 60 s), a Q8 steruje symulatorem przez API. Pomiary powtórzę razem z grupami 10–11.

**Scenariusz demo**
1. `mosquitto_sub -h localhost -t 'scooters/#'` bez konta: broker odrzuca połączenie (`not authorised`).
2. Pokazanie `infra/.generated/mosquitto/acl`: wzorce `%u` dla hulajnóg, konta stałe.
3. `pnpm --filter @hulajnogi/api exec vitest run test/mqtt-acl.integration.test.ts`: hulajnoga nie publikuje pod cudzym numerem i nie czyta cudzej telemetrii.
4. Komenda „Zadzwoń” z karty hulajnogi w panelu przechodzi w „Potwierdzona”, a symulator działa na kontach (log brokera: `as 0001 … u'0001'`).

**Następny krok:** grupa 4, atomowe limity prób (S5). Funkcje prób trafią do nowej migracji 0016, bo 0015 jest już wykonana.

## Iteracja 9: grupa 4 poprawek, atomowe limity prób (13 grudnia 2026)

Krok 6 planu, grupa 4 (bez ADR, poprawka reguły). Poprawia S5 z [przeglądu bezpieczeństwa](obrona/bezpieczenstwo.md): limit pięciu prób kodu SMS i blokadę operatora po pięciu pomyłkach dało się obejść równoległymi żądaniami. Każde żądanie odczytywało ten sam licznik, zanim którekolwiek go zapisało.

**Co powstało**
- **Migracja 0016** (`0016_atomic_attempts.sql`, 3 funkcje). Próba jest rezerwowana jednym `UPDATE … RETURNING` z warunkiem limitu, zanim API porówna kod albo hasło:
  - `fn_otp_take_attempt` daje numer próby kodu SMS albo `NULL`, gdy kod jest zużyty, przeterminowany albo wyczerpał próby;
  - `fn_staff_take_login_attempt` daje numer próby operatora albo `NULL` przy blokadzie i przy wszystkich próbach z limitu w toku. Wygasła blokada zeruje licznik;
  - `fn_staff_settle_login_attempt` rozlicza próbę: dobre hasło ją oddaje, a ostatnia nieudana zapisuje blokadę.
- **Reguły w core:** zamiast `assessOtpAttempt` i `registerFailedLogin`, które liczyły z odczytanego stanu, są:
  - `failedOtpAttempt(numer)` i `otpUnavailableError(stan)` dla kodu SMS;
  - `failedLoginAttempt(numer, krok, teraz)` i `loginAttemptUnavailable(stan, teraz)` dla operatora.

  Limit i długość blokady nadal są w `OTP_POLICY` i `STAFF_LOGIN_POLICY`, a SQL dostaje je jako parametry.
- **Powtórka TOTP:** `recordLogin` zapisuje krok TOTP z warunkiem `totp_last_step < krok` i zwraca, czy się udało. Z dwóch równoległych żądań z tym samym kodem sesję dostaje jedno. Drugie wycofuje transakcję (bez sesji i wpisu w dzienniku) i liczy się jako nieudana próba. W konfiguracji TOTP zapis kroku idzie przed potwierdzeniem sekretu.
- **Porty:** `OtpRepository.takeAttempt` zamiast `countAttempt`; `StaffRepository.takeLoginAttempt` i `settleLoginAttempt` zamiast `recordFailedLogin`.
- **Q9 z wariantem równoległym** (`pnpm load:run q9 [--parallel 50]`): po serii sekwencyjnej wysyła 50 błędnych kodów naraz na drugi numer. Zaliczone, gdy najwyżej 4 dostają `OTP_INVALID`, żadna nie przechodzi, a licznik kodu w bazie wynosi 5.
- **Testy:**
  - core: numery prób i błędy dla kodu SMS i operatora;
  - db: 20 równoległych rezerwacji kodu daje numery 1–5 i 15 odmów, 12 równoległych rezerwacji operatora daje 1–5; oddanie, blokada i jej wygaśnięcie; krok TOTP tylko rosnący;
  - e2e (`auth.e2e.test.ts`): 20 równoległych błędnych kodów SMS daje 4 × `OTP_INVALID` i 16 × `OTP_ATTEMPTS_EXCEEDED`, a potem dobry kod też nie działa; 10 równoległych złych haseł daje 4 × `INVALID_CREDENTIALS` i 6 × `ACCOUNT_LOCKED`; dwa równoległe żądania z tym samym kodem TOTP otwierają jedną sesję.
  - Razem 1004 testy przechodzą (shared 165, core 335, simulator 54, db 132, api 318); lint i typecheck przechodzą. Test bazy liczy teraz 61 funkcji.
  - Przy pełnym `pnpm test` raz nie zmieścił się w czasie test „utrata łączności w trakcie jazdy trafia na oś czasu” (`rentals.e2e.test.ts`): domyślne oczekiwanie `expect.poll` to 1 s, a pakiety testów idą równolegle. Osobno przechodził 3 razy z 3. Dostał 5 s, potem pełny przebieg przeszedł.

**Uściślenia przy wdrożeniu:**
- **Dobry kod SMS też zużywa próbę,** bo próba jest liczona przed porównaniem. Kod jest wtedy zużywany, więc klient tego nie zauważa.
- **Dobre hasło oddaje próbę.** Licznik operatora obejmuje pomyłki i próby w toku. Bez oddania dobre hasło zostawiałoby ślad w liczniku, a wcześniej go nie zmieniało.
- **Próby w toku jak blokada:** gdy wszystkie pięć prób z limitu jest w toku, kolejna dostaje `ACCOUNT_LOCKED` z czasem blokady (15 min). Do tego miejsca dochodzi tylko ktoś, kto wysyła co najmniej sześć prób naraz. Jedna z pięciu zakończy się blokadą, chyba że któraś okaże się dobra.
- **Przegrana powtórka TOTP** daje `TOTP_INVALID` z liczbą pozostałych prób, tak samo jak powtórka sekwencyjna. Wcześniej wyścig dawał drugą sesję.
- **Plan wpisywał funkcje prób do migracji 0015**, ale 0015 była już wykonana przy grupach 1–2, więc trafiły do 0016.

**Sprawdzone na komputerze autora**
- Migracja 0016 na `hulajnogi`, `hulajnogi_history` i `hulajnogi_load`. `pnpm db:pull` dał tylko inną kolejność w plikach schematu (bez nowych tabel), więc pliki zostały bez zmian.
- **Q9 na `api-load`:** trzy przebiegi, każdy zaliczony. Seria sekwencyjna jak wcześniej, a z 50 równoległych kodów ocenione 4 i licznik w bazie 5. Wyniki w `docs/obrona/pomiary/2026-12-13-q9-*.json`, zestawienie odświeżone (Node v24.22.2, jak API).

**Scenariusz demo**
1. `pnpm db:with hulajnogi_load pnpm load:run q9 --runs 1` przy działającym `api-load`: 50 równoległych kodów, ocenione 4.
2. `pnpm --filter @hulajnogi/api exec vitest run test/auth.e2e.test.ts -t "równoległe"`: limity przy równoległych żądaniach dla kodu SMS, hasła i TOTP.
3. W panelu pięć błędnych haseł (także z dwóch kart naraz) blokuje konto na 15 minut.

**Następny krok:** grupa 5, limity żądań i nagłówki (S6, S7, S17, S18; [ADR 0079](adr/0079-limity-zadan-i-naglowki.md)).

## Iteracja 9: grupa 5 poprawek, limity żądań i nagłówki (13 grudnia 2026)

Krok 6 planu, grupa 5 według [ADR 0079](adr/0079-limity-zadan-i-naglowki.md). Poprawia S6, S7, S17 i S18 z [przeglądu bezpieczeństwa](obrona/bezpieczenstwo.md).

**Co powstało**
- **Limity żądań** (`apps/api/src/common/http-security.ts`): `@fastify/rate-limit` 11.3.0 z pamięcią w instancji, przez `createRateLimit` we własnym haku `onRequest` po CORS. Dzięki temu odpowiedź `429` ma format błędów API i nagłówki CORS.
  - Punkty logowania (kod SMS, potwierdzenie, odświeżenie, logowanie i TOTP operatora, zaproszenia): 10 na minutę na adres.
  - Reszta: 600 na minutę na operatora albo klienta z poprawnego tokenu, a bez tokenu na adres.
  - Bez limitu: webhook płatności i `/health` (także `HEAD`).
  - Odpowiedź: `429 RATE_LIMITED` z `Retry-After` i `details.retryAfterSeconds`.
  - Zmienne: `RATE_LIMIT_ENABLED`, `RATE_LIMIT_PER_MIN`, `RATE_LIMIT_AUTH_PER_MIN`, `TRUST_PROXY`.
- **Logowanie operatora:** zablokowane konto i wszystkie próby w toku dają na kroku hasła `INVALID_CREDENTIALS`, w tym samym czasie co złe hasło (argon2 na skrócie zastępczym). `ACCOUNT_LOCKED` z czasem blokady widzi dopiero ktoś, kto zna hasło (krok TOTP). Ekran logowania mówi ogólnie, że po 5 nieudanych próbach konto jest blokowane na 15 minut.
- **Kody SMS:**
  - wysyłka tylko na numery z `SMS_ALLOWED_PREFIXES` (domyślnie `+48`; inny numer: `400 PHONE_NOT_SUPPORTED` z listą prefiksów w komunikacie aplikacji);
  - **migracja 0017** (`fn_otp_issue`): przerwa 60 s i limit 5 kodów na godzinę sprawdzane przy zapisie pod blokadą doradczą numeru. Z równoległych żądań na ten sam numer kod zapisuje i SMS wysyła jedno.
- **Nagłówki API:**
  - każda odpowiedź: `nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Cross-Origin-Resource-Policy` (`same-site`, a na `/media/*` `cross-origin`); w produkcji HSTS;
  - `/files/*` i `/media/*`: `Content-Security-Policy: default-src 'none'; sandbox`.
- **Stan API:** `GET /health` zwraca tylko `{ status }` z ostatniego sprawdzenia bazy (co 30 s, `HealthService`). Stan bazy, wersję PostGIS, silnik dokumentów i broker operator dostaje z `GET /admin/health`. `/docs` działa tylko poza produkcją.
- **Pochodzenie:**
  - CORS i Socket.IO (adapter `OriginCheckedIoAdapter`) przyjmują tylko adresy z `CORS_ORIGINS`; poza produkcją pusta lista to porty z `.claude/launch.json` (`DEV_ORIGINS`), a nie każdy `localhost:*`;
  - w produkcji brak `CORS_ORIGINS` zatrzymuje start;
  - `POST /admin/auth/refresh` i `/logout` bez `Origin` z listy kończą się `403 ORIGIN_NOT_ALLOWED`.
- **Panel i strona** (`apps/web/lib/security-headers.ts`, `headers()` w `next.config.ts`): CSP z `frame-ancestors 'none'`, adresem API (`http` i `ws`) i hostem kafelków z jednej stałej (tej samej co styl map), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, bez `X-Powered-By`.
- **Skan dostępności** wypisuje naruszenia CSP z konsoli dla każdej trasy (`CSP …`, pole `csp` w wyniku).
- **Pomiary:**
  - `load:prepare` zakłada 10 operatorów pomiarowych (`--operators`), a Q6 rozkłada na nich ruch panelu i sprawdza, że nie ma odpowiedzi `429`;
  - Q9 mierzy limit prób w bazie, więc `api-load` ma `RATE_LIMIT_AUTH_PER_MIN=1000`; tak samo `api-history` dla skanu dostępności.
- **Testy:**
  - `http-security.e2e.test.ts` z włączonymi limitami: 11. logowanie w minucie, limit ogólny na tożsamość i adres, wyjątki, nagłówki, `/health` i `/admin/health`, CORS, Socket.IO i `Origin`, prefiksy i równoległa wysyłka kodu;
  - db: `fn_otp_issue` z przerwą, limitem na godzinę i 10 równoległymi żądaniami;
  - core: blokada na kroku hasła, odmowa zapisu kodu, prefiksy;
  - konfiguracja: `DEV_ORIGINS`, domyślne limity, prefiksy, `TRUST_PROXY`.
  - razem 1017 testów przechodzi (shared 165, core 338, simulator 54, db 133, api 327); lint i typecheck przechodzą. Test bazy liczy teraz 62 funkcje.

**Uściślenia przy wdrożeniu:**
- **Limity w testach:** puste `RATE_LIMIT_ENABLED` znaczy „włączone poza `NODE_ENV=test`”, wzorem `SIMULATOR_CONTROL_ENABLED`. Testy API przekazują konfigurację wprost, nie przez `process.env`, więc samo `RATE_LIMIT_ENABLED=false` w środowisku testów by nie wystarczyło. Plik z limitami włącza je jawnie.
- **Wyłączenia z limitu:** `HEAD` liczy się jak `GET` (Fastify obsługuje go trasą `GET`). Bez tego `HEAD /health` z `curl -I` liczył się do limitu, co wyszło przy sprawdzaniu nagłówków.
- **Próby w toku na kroku hasła** (z grupy 4) też dają `INVALID_CREDENTIALS`, więc test równoległych haseł oczekuje teraz samych `INVALID_CREDENTIALS`, a liczbę sprawdzonych haseł pokazuje blokada w bazie.
- **Przerwa między kodami w bazie:** ADR mówi o warunku w `INSERT … SELECT`. Przy `READ COMMITTED` dwa takie zapisy nie widzą się nawzajem, więc `fn_otp_issue` bierze najpierw blokadę doradczą numeru. Plan łączył to z poprawką S5; trafiło do grupy 5 (migracja 0017), bo dotyczy wysyłki, nie prób.
- **Socket.IO poza przeglądarką:** klient bez `Origin` (aplikacja natywna) albo z `Origin` równym adresowi API przechodzi. Natywny WebSocket na iOS (SocketRocket) wysyła adres serwera jako `Origin`.
- **Podgląd PDF szablonu:** ADR przewidywał `object-src 'none'`. Skan panelu pokazał, że podgląd wersji szablonu (`<object>` z adresem `blob:`, ADR 0067) jest wtedy zablokowany, a Chrome pokazuje PDF w ramce. Pod `/admin` `object-src` i `frame-src` dopuszczają więc `blob:`. Adres `blob:` może utworzyć tylko skrypt panelu. Strona zostaje przy `'none'`.
- **`/health` przy niedostępnej bazie** odpowiada `503 { status: "unavailable" }`. Wcześniej był to błąd `500` z zapytania.
- **Produkcja bez `CORS_ORIGINS`** nie startuje. Wcześniej panel w produkcji i tak by nie działał, ale problem wychodził dopiero w przeglądarce.
- **Ruch operatora w Q6:** jeden token operatora dawał około 30% z 245 żądań/s, czyli około 4400 żądań na minutę z jednej tożsamości, ponad limit 600. Prawdziwy panel to kilka osób, więc ruch rozkłada się na 10 kont (około 440 na minutę na konto).
- **Strona z serwera:** strona czyta API z serwera Next.js bez tokenu, więc te żądania liczą się na jeden adres serwera strony (600 na minutę). Przy ISR (odświeżenie co 5 min i na żądanie) to kilka żądań na zmianę treści. Gdyby strona renderowała się przy każdym żądaniu, trzeba by dodać wyjątek dla adresu serwera strony; zapisane w ryzykach.

**Sprawdzone na komputerze autora**
- Migracja 0017 na `hulajnogi`, `hulajnogi_history` i `hulajnogi_load`. `pnpm db:pull` zmienił tylko kolejność w plikach schematu, więc pliki zostały bez zmian.
- Nagłówki `curl -I`: strona i panel z `next start` (CSP, `X-Frame-Options`, `Permissions-Policy`, bez `X-Powered-By`), pod `/admin` CSP z `blob:`; API z `nosniff`, `X-Frame-Options` i bez nagłówków limitu na `/health`.
- `pnpm a11y:scan --client site` i `--client panel` (`api-history`, `web-reports-start`): 12 i 154 wyniki tras, w tym mapa floty, strefy i trasa przejazdu. Po dopuszczeniu `blob:` pod `/admin` żadnego naruszenia CSP, a podgląd PDF szablonu wyświetla się. Wynik częściowy skanu nie trafił do repozytorium.
- **Q6 z limitem** (`load:prepare` z 10 operatorami, `api-load` i `simulator-load`, Node v24.22.2), trzy przebiegi:
  - p95 łącznie 424, 421 i 396 ms przy 247–250 żądaniach/s, bez odpowiedzi `429` i `5xx`;
  - przed zmianą 443 ms (mediana) przy 245 żądaniach/s;
  - limit nie zaniża wyniku i nie spowalnia API, a cel 300 ms jest nadal nieosiągnięty (grupy 10–11);
  - wyniki w `docs/obrona/pomiary/2026-12-13-q6-*.json`, zestawienie odświeżone.

**Scenariusz demo**
1. `curl -I http://localhost:3002/admin/logowanie`: CSP z `frame-ancestors 'none'`. Panel osadzony w `<iframe>` obcej strony się nie wyświetla.
2. Jedenaście nieudanych logowań w panelu w ciągu minuty: komunikat „Za dużo prób. Spróbuj ponownie za 1 min.” (`429` z `Retry-After`).
3. `curl http://localhost:3001/health` daje tylko `{"status":"ok"}`, a szczegóły są w `GET /admin/health` z tokenem operatora.
4. W aplikacji numer `+420…`: „Kody wysyłamy tylko na numery +48.”
5. `pnpm --filter @hulajnogi/api exec vitest run test/http-security.e2e.test.ts`.

**Następny krok:** grupa 6, sesja operatora przy każdym żądaniu i Socket.IO po unieważnieniu (S8, [ADR 0080](adr/0080-sesja-operatora-przy-kazdym-zadaniu.md)), z ponownym Q6.

## Iteracja 9: grupa 6 poprawek, sesja operatora przy każdym żądaniu (13 grudnia 2026)

Krok 6 planu, grupa 6 według [ADR 0080](adr/0080-sesja-operatora-przy-kazdym-zadaniu.md). Poprawia S8 z [przeglądu bezpieczeństwa](obrona/bezpieczenstwo.md).

**Co powstało**
- **Strażnik REST:** przed uprawnieniami sprawdza stan rodziny sesji z `sid` tokenu operatora (`familyState` w repozytorium sesji, pamięć 10 s w `StaffPermissionsService`). Sesja unieważniona, wygasła, nieistniejąca albo cudza daje `401 SESSION_REVOKED`. Token klienta bez zmian (pytanie 5).
- **`SessionRevocations`** (moduł Auth): usługi kont wołają ją po zatwierdzeniu transakcji. Czyści pamięć stanu w instancji i przekazuje zdarzenie bramce Socket.IO, więc moduł kont nie zależy od modułu czasu rzeczywistego. Wołają ją:
  - wylogowanie i ponowne użycie tokenu odświeżającego (operator i klient);
  - „Unieważnij sesje”, reset TOTP, nowy e-mail, dezaktywacja, zmiana ról operatora;
  - odebranie uprawnienia roli (operatorzy z tą rolą);
  - unieważnienie sesji z list sesji operatorów i klientów;
  - blokada klienta i „Unieważnij sesje” klienta.
- **Bramka Socket.IO:**
  - połączenie wymaga aktywnej sesji (operator także aktywnego konta; klient: sesja tylko przy połączeniu);
  - gniazdo dołącza do pokoju rodziny sesji `session:{familyId}`;
  - zegar na `exp` tokenu;
  - przed rozłączeniem przez serwer wysyła `session.ended` z powodem: `token_expired`, `permissions_changed`, `session_revoked`, `account_inactive` albo `account_blocked`;
  - subskrypcja pokoju sprawdza sesję jak REST.
- **Kontrakt Socket.IO 1.8.0** (kanał `session`, wiadomość `SessionEnded`, operacje do pokoi `staff`, `user` i `session`); typy w `packages/shared/src/realtime.ts` (`sessionRoom`, `SESSION_END_REASONS`).
- **Panel:**
  - `SESSION_REVOKED` z REST i `session.ended` z powodem końca sesji kończą sesję bez próby odświeżenia;
  - logowanie pokazuje komunikat „Sesja została zakończona…” (`?ended=1`, `role="status"`, kolor ostrzeżenia);
  - obsługa rozłączenia przez serwer jest w jednym miejscu (`followServerDisconnects`), także dla gniazda mapy floty;
  - okno unieważnienia sesji operatora mówi, że panel wyloguje się od razu.
- **Testy:**
  - `staff-session.e2e.test.ts` (7 testów): unieważnienie jednej sesji z listy (token i gniazda tej sesji, druga sesja działa, ten sam token nie otworzy gniazda), „Unieważnij sesje” i reset TOTP, dezaktywacja, zmiana ról i odebranie uprawnienia roli, zegar tokenu, token z nieistniejącą albo cudzą sesją, blokada klienta z odrzuceniem ponownego połączenia;
  - `auth.e2e`: token sprzed rotacji działa dalej, a po wylogowaniu oba tokeny dostają `SESSION_REVOKED`;
  - `staffToken` w testach API jest asynchroniczny i zakłada sesję w bazie (wszystkie wywołania z `await`).
  - razem 1024 testy przechodzą (shared 165, core 338, simulator 54, db 133, api 334); lint i typecheck przechodzą.
- **Zestawienie pomiarów** (`load:report`) bierze nazwę oceny z przebiegu, którego wartość jest medianą. Najwolniejszy punkt Q6 bywa inny w każdym przebiegu, więc wcześniej podpis mógł nie pasować do liczby.

**Uściślenia przy wdrożeniu:**
- **Rodzina zamiast wiersza `sid`:** ADR mówi o `revoked_at` sesji `sid`. Rotacja tokenu odświeżającego unieważnia jednak wiersz poprzednika, a druga karta panelu (wspólne ciasteczko) ma jeszcze token z poprzednim `sid`. Sprawdzanie samego wiersza wylogowywałoby tę kartę po każdym odświeżeniu w pierwszej. Sesja jest więc aktywna, gdy rodzina ma wiersz nieunieważniony i niewygasły. Wylogowanie i unieważnienia działają na całą rodzinę albo na wszystkie sesje operatora, więc niczego to nie osłabia. Z tego samego powodu pokój Socket.IO to `session:{familyId}`, a nie `session:{sid}`.
- **Pamięć stanu sesji** jest w `StaffPermissionsService` obok uprawnień, a nie w osobnym `StaffSessionStateService`: ten sam czas życia i to samo czyszczenie po operatorze.
- **Dezaktywowany operator** dostaje teraz `SESSION_REVOKED`, a nie `UNAUTHENTICATED STAFF_INACTIVE`, bo dezaktywacja unieważnia sesje, a sesję strażnik sprawdza pierwszą. `STAFF_INACTIVE` zostaje dla konta wyłączonego bez unieważnienia sesji (zmiana w bazie poza API).
- **Wyścig subskrypcji:** sprawdzenie sesji przy połączeniu czyta bazę, a panel wysyła subskrypcję zaraz po `connect`. Subskrypcja czeka więc na wynik uwierzytelnienia gniazda (`WeakMap` w bramce). Bez tego testy dostawały `UNAUTHENTICATED`.
- **Gniazdo mapy floty** miało własną obsługę rozłączenia: odświeżało sesję przed gniazdem wspólnym i przekierowywało bez komunikatu (wyszło przy sprawdzaniu w przeglądarce).
- **Klient:** ADR wymienia rozłączenie przy blokadzie. Tym samym mechanizmem rozłączają się gniazda przy „Unieważnij sesje” klienta, unieważnieniu sesji z listy, wylogowaniu i ponownym użyciu tokenu odświeżającego. Bramka sprawdza też sesję klienta przy połączeniu, inaczej zablokowany klient z ważnym tokenem połączyłby się ponownie.
- **Odłożone do grupy 14 (U16):** `sessionExpiresAt` w odpowiedzi logowania, ostrzeżenie 5 min przed końcem sesji, `POST /admin/auth/reauth` i okno „Sesja wygasła”. **Odłożone do grupy 16 (pytanie 10):** „Ta sesja” na liście sesji. Plan przypisuje U16 do grupy 14, a listę sesji do grupy 16.

**Sprawdzone na komputerze autora**
- **Panel w przeglądarce** (`api-history`, `web-reports`): mapa floty zalogowana sesją A. Unieważnienie A z sesji B (`POST /admin/staff-sessions/{id}/revoke`) przeniosło panel od razu na `/admin/logowanie?next=%2Fadmin%2Fmapa&ended=1` z komunikatem, bez próby odświeżenia. Pierwsza próba wykryła osobne gniazdo mapy floty (poprawione wyżej). Sesje podglądu unieważnione po sprawdzeniu.
- **Klient Socket.IO w Node** na tym samym API: `session.ended {"reason":"session_revoked"}` przed `io server disconnect`.
- **Q6** (`api-load`, `simulator-load`, Node v24.22.2), trzy przebiegi:
  - p95 łącznie 404, 427 i 440 ms przy 224–251 żądaniach/s, bez `429` i `5xx`;
  - przed tą grupą 421 ms (sam limit, 248 żądań/s), CPU API średnio 38% zamiast 36%;
  - sprawdzanie sesji mieści się w rozrzucie przebiegów, a cel 300 ms jest nadal nieosiągnięty (grupy 10–11);
  - wyniki w `docs/obrona/pomiary/2026-12-13-q6-*.json` (nadpisały wyniki grupy 5 z tego samego dnia; te są w commicie `074886f`), zestawienie odświeżone.

**Scenariusz demo**
1. Panel w dwóch przeglądarkach na tym samym koncie. W drugiej: Dostęp → Sesje operatorów → „Unieważnij” przy pierwszej sesji. Pierwsza przechodzi od razu do logowania z komunikatem „Sesja została zakończona…”.
2. Operator z otwartą mapą floty. Administrator zmienia mu rolę na Redaktora: mapa łączy się ponownie, a pokój floty odmawia (`FORBIDDEN`).
3. `pnpm --filter @hulajnogi/api exec vitest run test/staff-session.e2e.test.ts`.

**Następny krok:** grupa 7, maskowanie i położenie w REST i Socket.IO (S9, S10, S11, S24).

## Iteracja 9: grupa 7 poprawek, dane klienta i położenie (13 grudnia 2026)

Krok 6 planu, grupa 7 (bez ADR, zgodnie z ADR 0068, 0073 i 0076). Poprawia S9, S10, S11 i S24 z [przeglądu bezpieczeństwa](obrona/bezpieczenstwo.md).

**Co powstało**
- **S9, położenie zajętej hulajnogi:** `GET /scooters/by-number/{numer}` zwraca `lat`/`lon = null` dla hulajnogi `RESERVED` albo `IN_USE`, chyba że pyta klient z jej rezerwacją albo przejazdem. Reguła `customerSeesScooterPosition` jest w core. Aplikacja już obsługiwała brak położenia (odległość się nie pokazuje). Limit zapytań z grupy 5 (600 na minutę na klienta) ogranicza przeglądanie kolejnych numerów.
- **S10, analiza wpływu strefy:** `GET /admin/zones/{id}`, `POST /admin/zones/impact` i `POST /admin/zones/{id}/impact` bez `users.read` mają `userName = null` (`withoutCustomerData`). Panel pokazuje wtedy etykietę zastępczą, jak na liście przejazdów.
- **S11, `rentals.changed`:** gniazdo z `rentals.read` i `users.read` dołącza przy `rentals.subscribe` także do pokoju `rentals:customer-data` i dostaje pełny wiersz. Reszta pokoju `rentals` dostaje wiersz bez `userName` i `userPhone` (`except`, więc bez podwójnego zdarzenia). Pola osobowe pochodzą z definicji zasobu `rentals`, jak w REST. Zmianę ról obsługuje już rozłączenie z grupy 6. Kontrakt Socket.IO 1.8.1, bez zmiany kształtu ładunku.
- **S24, portfel klienta:** `GET /admin/users/{id}/wallet` (`payments.read`) bez `users.read` zwraca karty bez imienia i telefonu. Korekta salda zwraca ten sam widok, a zwrot salda także zwroty bez danych klienta.
- **Testy:**
  - `customer-data.e2e.test.ts` (4 testy) z rolą `zones.read`, `rentals.read` i `payments.read` bez `users.read`: położenie w cudzym przejeździe i cudzej rezerwacji, analiza strefy i szczegóły strefy, oba warianty `rentals.changed` przez prawdziwe gniazda (każde dostaje jedno zdarzenie), portfel z kartą;
  - core: `customerSeesScooterPosition`.
  - razem 1029 testów przechodzi (shared 165, core 339, simulator 54, db 133, api 338); lint i typecheck przechodzą.
- **Poprawka testu z grupy 5:** pierwszy pełny przebieg zakończył się nieobsłużonym błędem z `http-security.e2e.test.ts` przy sprzątaniu, choć wszystkie testy przeszły. `DROP DATABASE … WITH (FORCE)` zerwał połączenie puli, które jeszcze się zamykało, a w tym pliku brakowało `pool.on('error', …)`, które mają pozostałe testy.

**Uściślenia przy wdrożeniu:**
- **Osobny pokój zamiast filtrowania w pętli:** przegląd proponował wersję bez danych albo osobny pokój. Pokój pozwala wysłać zdarzenie dwoma wywołaniami bez przeglądania gniazd i działa tak samo z adapterem z magazynem wspólnym (ADR 0033).
- **Położenie hulajnogi w serwisie** (`MAINTENANCE`, `RETIRED`) zostaje widoczne. Nie wiąże się z żadną osobą, a aplikacja pokazuje przy niej odległość od klienta.

**Scenariusz demo**
1. W aplikacji web dwa konta: A rozpoczyna przejazd hulajnogą 1, B wpisuje numer 1 („Wpisz numer”). B widzi „W użyciu” bez odległości, a A przy tej samej hulajnodze widzi odległość.
2. Rola niestandardowa z `zones.read`, `rentals.read` i `payments.read`: w edytorze stref ostrzeżenie o przejazdach pokazuje „Klient bez imienia”, a portfel klienta karty bez imienia.
3. `pnpm --filter @hulajnogi/api exec vitest run test/customer-data.e2e.test.ts`.

**Następny krok:** grupa 8, przydział ról w granicach własnych uprawnień (S12, [ADR 0085](adr/0085-przydzial-rol-w-granicach-uprawnien.md)).

## Iteracja 9: grupa 8 poprawek, przydział ról w granicach uprawnień (13 grudnia 2026)

Krok 6 planu, grupa 8 ([ADR 0085](adr/0085-przydzial-rol-w-granicach-uprawnien.md)). Poprawia S12 z [przeglądu bezpieczeństwa](obrona/bezpieczenstwo.md).

**Co powstało**
- **Reguła w core:** `ensureWithinActorPermissions(actor, granted)`. Uprawnienie, którego zlecający nie ma, daje `403 PERMISSION_ESCALATION` z posortowaną listą `details.missing`.
- **Zaproszenie i zmiana ról:** suma uprawnień nadawanych ról (`permissionsOfRoles` w repozytorium ról) musi się mieścić w uprawnieniach zlecającego z `StaffPermissionsService`.
- **Konto innego operatora:** zmiana danych i ról, dezaktywacja, reset TOTP, „Unieważnij sesje”, unieważnienie sesji z listy sesji, ponowienie zaproszenia (z karty i z listy) i unieważnienie zaproszenia wymagają, żeby uprawnienia z ról tego operatora (`permissionsOfStaff`) mieściły się w uprawnieniach zlecającego. Liczą się role także przy koncie zaproszonym i nieaktywnym.
- **Role:** nowa rola i dodane uprawnienia tylko z uprawnień zlecającego; odebrać można każde.
- **Panel:**
  - lista ról podaje kody uprawnień, a karta operatora uprawnienia z jego ról;
  - formularz zaproszenia i karta wyłączają role spoza zakresu z podpisem „Wymaga uprawnień, których nie masz” (przydzieloną rolę można odznaczyć);
  - karta operatora o szerszych uprawnieniach jest tylko do odczytu, z ostrzeżeniem i bez przycisków działań;
  - macierz roli nie pozwala dodać uprawnienia, którego zlecający nie ma, a zaznaczenie modułu dodaje tylko własne uprawnienia;
  - komunikat `PERMISSION_ESCALATION` jest w tłumaczeniach.
- **Testy:**
  - core: 3 testy reguły;
  - `role-scope.e2e.test.ts` (6 testów) z rolą „Kierownik” (uprawnienia Dyspozytora, `staff.read`, `staff.manage`) i „Opiekunem ról” (`roles.manage` bez części katalogu):
    - zaproszenie z rolą Administrator daje 403 bez zapisu konta, a z rolą Dyspozytor przechodzi;
    - dodanie roli Administrator istniejącemu operatorowi daje 403;
    - pięć działań na koncie Administratora daje 403 bez zmiany stanu;
    - dezaktywacja Dyspozytora przechodzi;
    - ponowienie i unieważnienie zaproszenia Administratora z listy dają 403;
    - edycja i tworzenie roli;
    - pola `permissions` w liście ról i na karcie operatora;
  - razem 1038 testów (shared 165, core 342, simulator 54, db 133, api 344). W pełnym przebiegu nie przeszedł jeden test `access.e2e.test.ts` (niżej), a po poprawce przechodzi; lint i typecheck przechodzą.

**Uściślenia przy wdrożeniu**
- **Zakres działań na koncie:** ADR wymienia zmianę ról, dezaktywację, sesje, zaproszenia i e-mail. Reguła obejmuje też zmianę imienia i reset TOTP. Reset TOTP unieważnia sesje Administratora, a jedna reguła dla całej karty jest prostsza do obrony.
- **Test ostatniego `roles.manage`:** test w `access.e2e.test.ts` oczekiwał `LAST_ROLE_MANAGER` przy dezaktywacji jedynego Administratora przez operatora z `staff.manage` bez `roles.manage`. Teraz to samo żądanie kończy się wcześniej `PERMISSION_ESCALATION`. Przez API ostatniego zarządzającego rolami nie da się już dezaktywować, bo zlecający musiałby sam mieć `roles.manage`. Regułę w bazie sprawdza dalej `packages/db/src/accounts.test.ts`, a ścieżkę przez macierz roli ten sam test API.
- **Uprawnienia na liście ról:** kody uprawnień dokleja repozytorium jednym zapytaniem, bez zmiany widoku `v_roles_overview` i bez migracji. Ról jest kilka do kilkunastu, a eksport listy bierze tylko pola z definicji zasobu.
- **Listy sesji i zaproszeń:** przyciski w wierszach zostają widoczne. API odrzuca działanie poza zakresem komunikatem `PERMISSION_ESCALATION`, bo wiersze list nie niosą uprawnień operatora. Karta operatora ukrywa działania, jak w ADR.

**Sprawdzone w przeglądarce** (`api-history` i `web-reports`, operator z rolą „Kierownik (podgląd)” założony w bazie `hulajnogi_history` i usunięty po sprawdzeniu):
- karta Administratora ma ostrzeżenie, pola tylko do odczytu, nie ma „Zapisz”, działań sesji ani dezaktywacji, a podpis ról brzmi „Role zmieni operator z co najmniej takimi uprawnieniami”. Ten podpis poprawiłem po pierwszym podglądzie, wcześniej był „Własnych ról nie możesz zmienić”;
- formularz zaproszenia wyłącza role Administrator, Redaktor i Serwisant (mają uprawnienia spoza zakresu Dyspozytora), a Dyspozytor i Kierownik zostają aktywne.

**Scenariusz demo**
1. Jako Administrator utwórz rolę „Kierownik” z uprawnieniami Dyspozytora oraz „Podgląd operatorów” i „Zarządzanie operatorami”, i przydziel ją operatorowi.
2. Jako Kierownik otwórz „Zaproś operatora”: rola Administrator jest wyłączona z podpisem. Karta Administratora jest tylko do odczytu z ostrzeżeniem.
3. `pnpm --filter @hulajnogi/api exec vitest run test/role-scope.e2e.test.ts`.

**Następny krok:** grupa 9, logi i dziennik zdarzeń bezpieczeństwa (S14, S15, S29, [ADR 0086](adr/0086-dziennik-zdarzen-bezpieczenstwa-i-logi.md)).

## Iteracja 9: grupa 9 poprawek, zdarzenia bezpieczeństwa i redakcja logów (13 grudnia 2026)

Krok 6 planu, grupa 9 ([ADR 0086](adr/0086-dziennik-zdarzen-bezpieczenstwa-i-logi.md)). Poprawia S14, S15 i S29 z [przeglądu bezpieczeństwa](obrona/bezpieczenstwo.md).

**Co powstało**
- **Migracja 0018:** `fn_audit_is_security(action)` z listą sześciu akcji, kolumna `security` w `v_audit_log` (dopisana na końcu, `CREATE OR REPLACE VIEW`) i indeks częściowy `audit_log_security_created_at`. Ta sama lista jest w core (`SECURITY_AUDIT_ACTIONS`), zgodność pilnuje test bazy.
- **Zdarzenia (`SecurityEvents` w API):**
  - `staff.sign_in_failed`: krok hasła albo TOTP, numer próby, powód i adres; przy koncie, którego nie ma, bez identyfikatora i bez adresu e-mail;
  - `staff.locked` po piątej nieudanej próbie, z końcem blokady;
  - `session.reuse_detected` dla operatora i klienta (użycie zastąpionego tokenu poza okienkiem tolerancji rotacji);
  - `customer.otp_exhausted` z trzema ostatnimi cyframi numeru;
  - `staff.signed_out` w transakcji wylogowania, tylko gdy wylogowanie coś zamknęło.

  Zdarzenia systemu zapisują się osobno od żądania, bo odpowiedzią jest błąd. Błąd zapisu wpisu nie zmienia odpowiedzi, a każde zdarzenie idzie też do logu jako `warn`.
- **Strażnik:** odmowy `401` i `403` w logu `warn` z kodem, metodą, wzorcem trasy, identyfikatorem operatora i uprawnieniem albo powodem.
- **Redakcja logów (`common/log-redaction.ts`):**
  - serializery pino: metoda, wzorzec trasy, adres klienta i kod odpowiedzi;
  - błąd bazy tylko z kodem, ograniczeniem, tabelą i procedurą, błąd zapytania Drizzle bez parametrów;
  - filtr wyjątków i logi wszystkich modułów API przez `errorLogLine`/`safeMessage`; tak samo przyczyny błędów zapisywane w bazie (wydruki, raporty, webhooki).
- **Token zaproszenia:** link `/admin/aktywacja#token=…` (seed, `db:staff:create`, zaproszenie z panelu), `POST /admin/auth/invitations/inspect` i `POST /admin/auth/invitations/accept` z tokenem w treści. Stare trasy usunięte, limit żądań logowania obejmuje nowe, `openapi.json` zaktualizowany. Ekran aktywacji czyta token z fragmentu adresu.
- **Sekret TOTP (S29):** `SecretBox` zapisuje `v2` z AAD `staff:{id}`, czyta też `v1`. Stary sekret zapisuje się w `v2` przy następnym udanym logowaniu (warunkowa zmiana w transakcji sesji, bez zmiany wersji rekordu), a `pnpm db:totp:rekey` zawsze zapisuje `v2`. `redactSecrets` działa na każdym poziomie obiektów i tablic.
- **Panel:**
  - pulpit: grupa „Zdarzenia bezpieczeństwa” w „Wymaga uwagi” (tylko z `audit.read` i ponad progiem 20 w ostatnich 24 h) z linkiem do dziennika z filtrem;
  - dziennik: filtr „Zdarzenie bezpieczeństwa” i znacznik „bezpieczeństwo” przy akcji;
  - etykiety nowych akcji w tłumaczeniach.
- **Testy:**
  - core: `redactSecrets` na zagnieżdżonych obiektach i tablicach, próg grupy pulpitu, trzy cyfry numeru;
  - db: `fn_audit_is_security` zgodna z `SECURITY_AUDIT_ACTIONS`, kolumna `security` w widoku, liczba funkcji 63;
  - api `log-redaction.test.ts` (4 testy): żądanie bez zapytania i nagłówków, błąd `pg` i błąd zapytania Drizzle bez wartości;
  - api `crypto.test.ts`: `v2` z AAD (szyfrogram innego konta się nie otwiera), odczyt `v1`, `isLegacy`;
  - nowy `security-events.e2e.test.ts` (7 testów):
    - zaproszenie z tokenem w treści, a stare trasy dają 404;
    - nieudane logowanie na nieistniejące konto bez e-maila;
    - pięć prób z numerami i blokada;
    - błędny TOTP, ponowne użycie tokenu poza okienkiem tolerancji i jedno `staff.signed_out` przy dwóch wylogowaniach;
    - wyczerpane próby kodu SMS z `phoneLast3` i ponowne użycie tokenu klienta;
    - sekret `v1` zapisany w `v2` po logowaniu, a szyfrogram przeniesiony na inne konto odrzucony;
    - grupa pulpitu: `null` bez `audit.read`, `needsAttention` ponad progiem, filtr `security` w dzienniku;
  - `auth.e2e`, `access.e2e` i `lists.e2e` na nowe trasy i postać linku, lista wpisów konta w `auth.e2e` z `staff.sign_in_failed` (kod TOTP drugi raz) i `staff.signed_out`;
  - razem 1053 testy (shared 165, core 344, simulator 54, db 134, api 356). W pełnym przebiegu nie przeszły 4 testy API: dwa oczekiwały starej postaci linku aktywacji, dwa kolejne z tego samego bloku padły w następstwie. Po poprawce `access.e2e` i `lists.e2e` przechodzą (19 testów); lint i typecheck przechodzą.

**Uściślenia przy wdrożeniu**
- **Format sekretu:** ADR opisuje prefiks `v2:` i stary format „bez prefiksu”. Stary zapis miał już postać `v1.<iv>.<tag>.<szyfrogram>`, więc nowy to `v2.` z tym samym separatorem.
- **Filtr dziennika:** mechanizm list nie ma operatora „jedno z listy”, więc zamiast filtra po sześciu akcjach widok ma kolumnę logiczną `security` (z funkcji w bazie). Lista akcji jest w jednym miejscu w bazie i w jednym w core, zgodność pilnuje test.
- **Próg:** ADR mówi o kafelku z progiem w definicji kafelka. Wdrożenie to grupa „Wymaga uwagi” jak pozostałe sprawy pulpitu (makieta `33-panel-pulpit`), widoczna tylko ponad progiem; próg i okno są stałymi w core.
- **`staff.session_extended`:** akcja jest na liście i ma etykietę, ale punkt „Przedłuż sesję” z okna ADR 0080 powstaje w grupie 14 (interfejs). Wpis dopisze ta grupa.
- **Szerszy zakres redakcji:** poza filtrem wyjątków także logi modułów (`error.message` błędu Drizzle zawiera parametry zapytania) i przyczyny błędów zapisywane w bazie (wydruki, raporty, webhooki). Zapytanie na poziomie `debug` (opcja z ADR) nie powstało.
- **Odmowy `401`:** strażnik loguje jako `warn` także `401`, nie tylko `403`. Logowanie i odświeżanie sesji mają własne wpisy w dzienniku.
- **MQTT:** adres brokera w logu był już bez konta i hasła od grupy 3 (`redactMqttUrl`), bez zmian.
- **Znacznik w liście:** pierwsza wersja dziennika miała znacznik „bezpieczeństwo” przy akcji, ale w wąskiej kolumnie był ucięty i nie ma go w makiecie. Został sam filtr z etykietą „Tylko zdarzenia bezpieczeństwa”.

**Sprawdzone w przeglądarce** (`api-history` i `web-reports`, migracja 0018 wykonana na `hulajnogi_history`):
- link z `db:staff:create` (`#token=…`) otwiera ekran aktywacji z danymi zaproszenia; panel woła `POST /admin/auth/invitations/inspect`, a log API ma tylko `"route":"/admin/auth/invitations/inspect"`, bez tokenu;
- po 21 nieudanych logowaniach na nieistniejące konto pulpit Administratora pokazuje grupę „Zdarzenia bezpieczeństwa” z liczbą 21 i czterema pozycjami „Nieudane logowanie · System · adres 127.0.0.1”;
- link grupy otwiera dziennik z filtrem „Zdarzenie bezpieczeństwa: Tylko zdarzenia bezpieczeństwa” i okresem, 21 wyników.

Po sprawdzeniu usunąłem z `hulajnogi_history` sesje podglądu (także z grupy 6) i konto z zaproszenia. 21 wpisów `staff.sign_in_failed` zostało, bo wyzwalacz `trg_audit_log_append_only` odrzuca usunięcie także właścicielowi bazy. Wypadną z okna pulpitu po 24 h.

**Scenariusz demo**
1. `pnpm db:staff:create --email demo@hulajnogi.local --name "Demo"`: link ma postać `/admin/aktywacja#token=…`, a log API po otwarciu go nie zawiera tokenu.
2. Kilka razy zaloguj się złym hasłem, a potem otwórz Operatorzy i role → Dziennik audytu z filtrem „Zdarzenie bezpieczeństwa”: wpisy „Nieudane logowanie” z numerem próby, po piątej „Blokada konta”.
3. Ponad 20 zdarzeń w ciągu doby: na pulpicie pojawia się grupa „Zdarzenia bezpieczeństwa”.
4. `pnpm --filter @hulajnogi/api exec vitest run test/security-events.e2e.test.ts test/log-redaction.test.ts`.

**Następny krok:** grupa 10, raporty ponad progiem D4 (`users`, `fleet_usage`): najpierw profilowanie podglądu, ADR 0081 tylko przy przyczynie w bazie.

## Iteracja 9: grupa 10 poprawek, raporty `users` i `fleet_usage` poniżej progu podglądu (13 grudnia 2026)

Krok 6 planu, grupa 10. Pomiar z 27 listopada: podgląd za 366 dni `users` 7,5 s i `fleet_usage` 3,1 s przy celu p95 < 3 s (D4).

**Profilowanie**
- **Metoda:** skrypt z `withReportSnapshot` i `computeReport` z core na bazie `hulajnogi_load`, z czasem każdego wywołania repozytorium (te same parametry co `load:run reports`: 26 listopada 2025 – 26 listopada 2026, porównanie, szereg po miesiącach).
- **Wynik:** praca core poza bazą to 1–6 ms. Prawie cały czas leży w trzech funkcjach SQL:
  - `fn_report_users_cohorts` 7,2 s z 7,6 s raportu `users`;
  - `fn_report_fleet_usage_by_scooter`, `fn_report_fleet_usage_by_model` i `fn_report_fleet_usage_series` po około 1 s.
- **Dlaczego plan podawał 0,3 s:** pomiar w psql przez `SELECT count(*) FROM fn_…` był zaniżony. Funkcje SQL są wstawiane do zapytania, więc planista pomija nieużyte kolumny razem z ich podzapytaniami. Pomiar przez `SELECT *` z `\o /dev/null` daje te same czasy co API.
- **Przyczyna:** sformułowanie zapytań, nie obciążenie bazy, więc ADR 0081 (widoki zmaterializowane) nie powstaje, zgodnie z planem.
  - Kohorty: CTE `act` było użyte raz, więc PostgreSQL wstawiał je do skorelowanego podzapytania i skanował przejazdy dla każdej z 91 par miesięcy.
  - Flota: kategoria czasu i sześć sum `numeric` z filtrem liczyły się dla każdego z 394 tys. przedziałów historii stanów. Zestawienie po modelach liczyło przy tym wiersze hulajnóg drugi raz, choć podgląd miał je już z tej samej migawki.

**Co powstało**
- **Migracja 0019** (`CREATE OR REPLACE`, te same sygnatury i wyniki):
  - kohorty: liczebność i aktywni w miesiącach liczą się raz, z grupowaniem, a pary miesięcy dostają je złączeniem (7,1 → 0,12 s);
  - flota na hulajnogę i szereg floty: przedziały historii najpierw sumowane po (hulajnoga, stan, łączność) i przedziale szeregu, dopiero potem kategoria i sumy narastające (1,06 → 0,64 s i 1,07 → 0,67 s).
- **Core:** zestawienie po modelach to `fleetModelRows(byScooter)`, jak dotąd przy filtrze hulajnogi. Metoda `fleetUsageByModel` zniknęła z portu i repozytorium, a funkcja SQL `fn_report_fleet_usage_by_model` zostaje w bazie (testy bazy, zapytania ręczne).
- **Testy:** pełny przebieg 1053 testy (shared 165, core 344, simulator 54, db 134, api 356), lint i typecheck przechodzą; lista migracji w `db.test.ts` z 0019.
- **Zgodność wyników:** stare i nowe funkcje porównane `EXCEPT ALL` w obie strony na bazie pomiarowej (kohorty za 366 dni, flota na hulajnogę za 366 dni, szereg po miesiącach za 366 dni i po dniach za 30 dni): 0 różnic. Istniejące testy funkcji w `reports.test.ts` i `history.test.ts` przechodzą bez zmian.

**Pomiar po poprawce** (`load:run reports --runs 3`, `api-load` i `simulator-load` z 500 hulajnogami, wyniki `docs/obrona/pomiary/2026-12-13-reports-*.json`):

| Raport za 366 dni | p50 przed | p50 po | p95 po (3 przebiegi) |
|---|---|---|---|
| `users` | 7523 ms | 494–499 ms | 506 ms |
| `fleet_usage` | 3061 ms | 1603–1622 ms | 1696–1757 ms |
| `revenue` (bez zmian w kodzie) | 2563 ms | 2511–2540 ms | 2562–3034 ms |

- Najdłuższy eksport 2,8 s (było 7,7 s, `users`). Błędów podglądu i eksportu brak.
- Ocena scenariusza to 2/3 przebiegów. Najwolniejszy jest teraz `revenue`: w pierwszym przebiegu jedna z 10 próbek dała p95 3,03 s, w pozostałych 2,56 i 2,73 s (27 listopada 2,66 s). Trzy funkcje sprzedaży liczą `fn_report_receipt_groups` osobno, po około 0,8 s. Próba przepisania tej funkcji (wstępne sumowanie pozycji) była wolniejsza (0,73 → 1,02 s), więc jej nie wprowadziłem. Opis jest w arc42 §10 (R1) i §11.

**Uściślenia przy wdrożeniu**
- **Bez ADR:** przyczyna w kodzie SQL, więc poprawka idzie bez ADR 0081, jak przewiduje plan. Migracja zmienia tylko ciała funkcji.
- **Kolejność sortowania modeli:** `fleetModelRows` sortuje po kodzie modelu przez `localeCompare`, funkcja SQL po kolacji bazy. Kody modeli to ASCII, więc kolejność jest ta sama; przy filtrze hulajnogi core działał tak już wcześniej.

**Scenariusz demo**
1. Panel → Analiza → Raporty → Klienci, okres „Własny” 366 dni z porównaniem: podgląd w około 0,5 s.
2. `pnpm db:with hulajnogi_load pnpm load:run reports` (przy `api-load` i `simulator-load`), zestawienie `pnpm load:report`.

**Następny krok:** grupa 11, punkty REST ponad celem Q6 (pulpit, przejazdy w panelu, portfel, `nearby`, strefy): plany zapytań i indeksy.

## Iteracja 9: grupa 11 poprawek, punkty REST w celu Q6 (13 grudnia 2026)

Krok 6 planu, grupa 11. Pomiar Q6 z 13 grudnia (po grupach 5 i 6): p95 427 ms łącznie przy celu 300 ms, najwolniejsze pulpit (598 ms), portfel (536 ms) i lista przejazdów w panelu (526 ms).

**Profilowanie**
- **Bez obciążenia** wszystkie punkty mieszanki odpowiadały w 2–70 ms (sonda po kolei tymi samymi kontami). Pod obciążeniem nawet `GET /rentals/current` (2 ms) czekał około 90 ms, więc czas szedł na kolejkę, nie na pracę punktu.
- **API nie było wąskim gardłem:** średnio 39% jednego rdzenia.
- **Pula połączeń też nie:** próba z pulą 20 zamiast 10 dała ten sam wynik (p95 564 ms w przebiegu 60 s).
- **Baza tak:** kontener PostgreSQL zużywał 772% CPU, czyli wszystkie 8 rdzeni.
- **Rozkład czasu bazy** z dziennika zapytań (`log_min_duration_statement = 0` dla roli aplikacji tylko na bazie pomiarowej, na czas próby):
  - lista przejazdów w panelu: 57% (strona 30%, licznik 27%);
  - lista hulajnóg ze swoim licznikiem: 20%;
  - `nearby`: 8%;
  - pulpit: 6%.
- **Przyczyny:**
  - **Lista przejazdów:** sortuje `started_at desc nulls last, id asc` (puste na końcu i klucz rozstrzygający, ADR 0031). Indeksy przejazdów miały porządek `DESC` (puste na początku) bez `id`. Baza wyliczała więc `v_rental_details` (płatność, portfel, rozliczenie, problem) dla wszystkich pasujących przejazdów i dopiero sortowała. Licznik szedł po tym samym widoku z kilkunastoma złączeniami. Domyślny widok listy (`-createdAt`, bez filtra) trwał na bazie pomiarowej 2,3 s, licznik 0,9 s.
  - **Lista hulajnóg:** `rentals_30d` w `v_fleet_status` przeglądał indeksem `ended_at` wszystkie zakończenia z 30 dni dla każdej hulajnogi na stronie (1,1 ms na wiersz).
  - **Próg baterii:** planista wciągał `(SELECT fn_low_battery_threshold())` z `v_fleet_list` do wyrażenia każdego wiersza, więc cennik był czytany 501 razy (stan floty 6 ms zamiast 1,8 ms). Dotyczy listy, licznika, mapy floty i pulpitu.
  - **`nearby`:** `fn_nearest_scooters` sprawdzał strefy zakazu i obszar działania dla każdej hulajnogi w promieniu (Rynek: około 370), choć potrzeba 50 najbliższych.

**Co powstało**
- **Migracja 0020:**
  - indeksy przejazdów w porządku listy `(created_at|started_at DESC NULLS LAST, id)` i `(scooter_id, ended_at)`;
  - `v_fleet_list` z barierą `OFFSET 0` przy progu baterii (te same kolumny);
  - `fn_nearest_scooters`: kandydaci w `MATERIALIZED` posortowani po odległości, sprawdzenie stref tylko do wypełnienia limitu (5,1 → 2,0 ms).
- **`ListSource.count`:** lżejsze źródło licznika w mechanizmie list. Licznik idzie po tabeli głównej widoku, gdy każde pole filtra i wyszukiwania ma tam kolumnę; inaczej po widoku. Dla przejazdów to tabela `rentals`: złączenia `v_rental_details` są po kluczach obcych `NOT NULL` albo zwracają najwyżej jeden wiersz (sprawdzone w katalogu bazy).
- **Pozostałe listy:** sonda domyślnego widoku każdej z 47 list panelu na bazie pomiarowej wskazała jeszcze cztery listy z tym samym problemem:
  - historia stanów 51 s (przyczyna ze złączeń bocznych liczona dla 394 tys. przedziałów, w stronie i w liczniku);
  - paragony 1,8 s (plus licznik korekt bez indeksu: 21 ms na wiersz);
  - zdarzenia przejazdów 0,6 s;
  - komendy 0,4 s.

  Dostały indeksy w porządku listy (paragony też indeks `corrects_receipt_id`) i licznik z tabeli. Teraz każda z nich trwa około 0,15 s, a najwolniejszy domyślny widok listy to strefy (0,21 s).
- **Zgodność wyników:**
  - nowe `v_fleet_list` i `fn_nearest_scooters` porównane ze starymi `EXCEPT ALL` w jednej migawce `REPEATABLE READ` (501 hulajnóg, cztery punkty i promienie): 0 różnic;
  - testy bazy porównują licznik listy z `count(*)` widoku dla przejazdów (z filtrami i wyszukiwaniem) oraz komend, zdarzeń, historii stanów z okresem i paragonów;
  - test stref sprawdza, że limit `fn_nearest_scooters` wypełniają dalsze hulajnogi, gdy najbliższa stoi w strefie zakazu.
- **Pomiar a limit żądań:** po przyspieszeniu pętla autocannon bez przerw wysyła około 15 żądań/s na konto, ponad limit 600 na minutę (ADR 0079). Odpowiedzi `429` w próbie były natychmiastowe i zaniżyłyby wynik. Kontrola Q6 wymaga zera `429`, więc `api-load` ma `RATE_LIMIT_PER_MIN=12000`, jak wcześniej `RATE_LIMIT_AUTH_PER_MIN=1000` dla Q9. Ogranicznik dalej liczy każde żądanie.

**Pomiar** (`load:run q6 --runs 3`, 50 połączeń przez 3 min, tło Q5 z 500 hulajnogami, wyniki `docs/obrona/pomiary/2026-12-13-q6-*.json`):

| | przed | po (3 przebiegi) |
|---|---|---|
| p95 wszystkich żądań | 427 ms | 114–118 ms |
| żądań na sekundę | 241 | 759–773 |
| `GET /admin/dashboard/summary` p95 | 598 ms | 154–160 ms |
| `GET /me/wallet` p95 | 536 ms | 141–149 ms |
| `GET /admin/rentals` p95 | 526 ms | 74–75 ms |
| `GET /scooters/nearby` p95 | 405 ms | 98–103 ms |
| `GET /zones` p95 | 382 ms | 97–103 ms |

Q6 zaliczony 3/3, bez `5xx`, `429` i błędów połączeń. API zużywa średnio 60% rdzenia. Pamięć API urosła w pierwszym przebiegu z 371 do 608 MB i dalej stała (sterta przy trzykrotnie większym ruchu).

**Uściślenia przy wdrożeniu**
- **Bez ADR, bez pamięci podręcznej:** plan dopuszczał pamięć podręczną pulpitu, ale nie była potrzebna. Indeksy i licznik nie zmieniają kontraktu.
- **Zostawione indeksy:** stare indeksy `rentals_created_idx` i `rentals_started_idx` zostają. Używają ich raporty i zadania, a zysk z ich usunięcia przy małej liczbie zapisów przejazdów jest pomijalny.
- **Tabela `scooters`:** jest mocno rozdęta przez telemetrię (4705 martwych wierszy na 501 żywych). Aktualizacje nie są HOT, bo zmieniają kolumny z indeksami (`position`, `last_seen_at`). Autovacuum nadąża, więc to zostaje bez zmian.
- **Szybkie filtry list:** liczniki (`facets`) historii stanów po przyczynie dalej liczą widok dla wszystkich przedziałów. Panel pyta o historię tylko z filtrem hulajnogi (karta), więc to nie jest ścieżka użytkownika.
- **Ponowne wykonanie migracji:** migracja 0020 była w trakcie pracy wykonana na bazach `hulajnogi` i `hulajnogi_load` w krótszej wersji. Przed zatwierdzeniem usunąłem jej indeksy i wpis w `schema_migrations` i wykonałem ją ponownie (także na `hulajnogi_history`).
- **Sprzątanie po pomiarze:** dziennik zapytań bazy pomiarowej wrócił do ustawień domyślnych.

**Testy:** pełny przebieg 1055 testów (shared 165, core 344, simulator 54, db 136, api 356), lint i typecheck przechodzą. Schemat Drizzle z `db:pull` przeniesiony ręcznie (osiem indeksów i `v_fleet_list`): pełny wynik przestawiał kolejność pliku i mieszał klasy operatorów w indeksach wielokolumnowych.

**Scenariusz demo**
1. Panel → Przejazdy, domyślny widok na bazie z historią: lista od razu, także na ostatniej stronie.
2. `pnpm db:with hulajnogi_load pnpm load:run q6` przy `api-load` i `simulator-load`, zestawienie `pnpm load:report`.

**Następny krok:** grupa 12, kolory, kontrast i test tokenów interfejsu (U1, U9, U25, ADR 0087).

## Iteracja 9: grupa 12 poprawek, kolory, kontrast i test tokenów interfejsu (14 grudnia 2026)

Krok 6 planu, grupa 12: ustalenia ICK U1 (wysokie), U9 (średnie) i U25 (niskie, ten sam test), decyzja w [ADR 0087](adr/0087-dostepnosc-i-uzytecznosc-interfejsu.md), makiety `35-poprawki-jakosci/panel-ciemny-tekst-akcji` i `mobile-ciemny-tekst-akcji`.

**Co powstało**
- **Jedno źródło kolorów:** `UI_COLORS` w `packages/shared/src/theme.ts` to kopia `color.light` i `color.dark` z `tokens.json`, a oba tryby mają te same nazwy.
  - Aplikacja bierze kolory wprost z shared (`apps/mobile/src/theme/tokens.ts` dokłada tylko kolory własne: szkło, aparat, przycisk grafitowy).
  - Panel i strona mają kopię w zmiennych `globals.css`.
  - Kolory spoza tokenów (`--checkbox`, `--neutral-tint`, `accentMap`, `checkbox`, `readonly`) zniknęły.
- **Nowe tokeny:**
  - `accentText`: jasny `#2B3FF5`, ciemny `#7A88FF`. Zastępuje `accentOnDark` i `accentMap`.
  - `lineStrong`: jasny `#8A8C93`, ciemny `#737781`.
  - `neutralTint` w obu trybach.
  - Tryb ciemny ma też `accentPressed`, `accentTint` `#21264A`, `warningTint` i `dangerTint` (wcześniej tylko w CSS panelu, z innymi wartościami w aplikacji).
  - Jasne `dangerTint` to `#FDEFEF`, a `neutralTint` `#F2F2EF`.
- **Test kontrastu** (`theme.test.ts`, D7 planu):
  - 28 par z rolą (tekst 4,5:1, element interfejsu 3:1) sprawdzanych w obu trybach;
  - wzór WCAG 2.2 sprawdzony na wartościach z przeglądu;
  - zgodność z `tokens.json` i ze zmiennymi `globals.css` (także brak zmiennych spoza tokenów).

  Nowe połączenie tekstu z tłem to wpis w `CONTRAST_PAIRS`.
- **Panel i strona:**
  - **Kolor akcji:** 106 deklaracji z `--accent` przeszło na `--accent-text`. To kolor tekstu, obwódki fokusu, obramowania wybranego elementu, `accent-color` pól wyboru i drobne wskaźniki: kropka „Na żywo”, kursor kodu, kroki logowania, pasek postępu wydruku, kropki osi czasu. Tła przycisków, znak marki, przełącznik włączony i zaznaczone pole wyboru z białym znakiem zostały kobaltowe.
  - **Obramowania pól:** 17 rodzajów pól (wyszukiwanie, pola, listy wyboru, pole kodu, edytory, pole z przedrostkiem, pole mediów) dostało obramowanie `--line-strong`, a wyłączone przełączniki tor `--line-strong`.
  - **Pojedyncze kolory:** „bez zmian” w nowej wersji cennika i numery wierszy edytora są w `--muted`, a wyłączony wskaźnik widoczności FAQ ma tekst `--muted` z przerywanym obramowaniem `--line-strong`.
- **Aplikacja:**
  - **Kolor akcji:** tekst, wskaźniki ładowania, obramowanie pola w fokusie, zaznaczona metoda płatności, kursor kodu i pasek kroków używają `theme.accentText`.
  - **Mapa:** strefy, trasy i znaczniki używają `accentText` zamiast `accentMap` (te same wartości).
  - **Pola i przełączniki:** pola wyboru, strzałki list i wyłączony przełącznik mają `lineStrong`.
- **Wykres stanów floty (U25):** odcinki osi czasu stanów mają obramowanie 1 px w kolorze tła (`surface`, w panelu `var(--surface)`), więc sąsiednie stany o niskim kontraście są rozdzielone. Pasek udziałów na pulpicie miał już odstęp 2 px.
- **Strefa zakazu na mapie aplikacji (U25):** znak „×” w strefie (od przybliżenia 14, jak „P” parkowania) i w legendzie, więc zakaz nie różni się od parkowania tylko kolorem.
- **Design system:** zasady 5 i 6, pole tekstowe, przełącznik i strefy na mapie opisują nowe tokeny.

**Przegląd** (`pnpm db:with hulajnogi_history pnpm a11y:scan`, 242 trasy w dwóch trybach, wynik `docs/obrona/ick/axe/2026-12-14.json`):

| `color-contrast` | 13 grudnia | 14 grudnia |
|---|---|---|
| panel, tryb jasny | 23 trasy, 127 elementów | 0 |
| panel, tryb ciemny | 74 trasy, 481 elementów | 0 |
| strona, tryb ciemny | 6 tras, 8 elementów | 0 |
| aplikacja, oba tryby | 15 tras, 38 elementów | 0 |

Trasy panelu bez żadnych naruszeń: w trybie jasnym 35 → 50, w ciemnym 3 → 49. `podsumowanie.md` zostaje z 13 grudnia jako dowód przeglądu ICK, a zestawienie po wszystkich grupach interfejsu powstanie po grupie 15.

**Uściślenia przy wdrożeniu**
- **Szkło nad aparatem:** pierwszy przegląd po zmianie zostawił „podpis na karcie hulajnogi 3,4:1” z ICK i dwa podobne miejsca. Przyczyną nie była karta, tylko szklany arkusz nad ciemnym podglądem aparatu (`/skan`, `/hulajnoga/{numer}`, `/zdjecie/{id}`). Tło wychodziło `#D3D3D1`, a `muted` miało na nim 3,4:1. `FloatingSheet onCamera` ma tam pełne tło `bg`.
- **Odstępstwo od ADR (szare pigułki):** ADR przewidywał tło `surface`. Zamiast tego `neutralTint` jest jaśniejszy (`#F2F2EF`, `muted` 4,55:1), więc pigułka dalej wygląda jak pigułka na białym wierszu. Wynik jest ten sam: para jest w teście i spełnia próg.
- **Pigułki filtrów:** zostają z obramowaniem `line`, jak na makiecie `panel-ciemny-tekst-akcji`. To przyciski z tekstem, więc WCAG 1.4.11 nie wymaga ich obramowania.
- **`accentTint` w aplikacji:** makieta `mobile-ciemny-tekst-akcji` podaje `#252A4A`, a aplikacja używa `#21264A` jak panel (ADR 0087, 4,71:1 zamiast 4,50:1).
- **Elementy wyłączone:** dawne `--checkbox` przeszło w całości na `--line-strong`, także dla wyłączonych przycisków narzędzi. WCAG nie wymaga kontrastu elementów wyłączonych, a różnica wobec aktywnych (`ink`) zostaje wyraźna.
- **Mapy i legendy stref w panelu:** wypełnienia i linie stref zostają w kolorach z mapy, bo to grafika z legendą tekstową. Etykiety strefy zakazu na mapie panelu mają jaśniejsze tło `#FDEFEF`, jak `dangerTint`.
- **Inne reguły w porównaniu:** 13 grudnia `/mapa` i `/zablokowane` w aplikacji zatrzymały się na nakładce błędu Expo, stąd wtedy `html-has-lang`, `landmark-one-main`, `svg-img-alt` i inne. Teraz ekrany się wyświetlają, więc tych naruszeń nie ma. Za to `/mapa` pokazuje znane `label-content-name-mismatch` („Strefy”, U26, grupa 14). Nowe `aria-progressbar-name` (4 trasy w trybie jasnym) to wskaźnik ładowania bez nazwy, uchwycony przed odpowiedzią API. Problem istniał wcześniej i należy do grupy 15 (role ARIA).

**Testy:** pełny przebieg 1062 testów (shared 172 z nowymi testami tokenów i kontrastu oraz obramowaniem odcinków osi czasu, core 344, simulator 54, db 136, api 356), lint i typecheck przechodzą.

**Scenariusz demo**
1. Panel w trybie ciemnym systemu: Flota → Komendy. Odnośniki, pigułki „Potwierdzona”, aktywna pozycja menu i pole wyszukiwania jak na planszy `panel-ciemny-tekst-akcji`.
2. Aplikacja w trybie ciemnym: Portfel, „Dodaj metodę płatności” i zaznaczona karta w `#7A88FF`.
3. Zmiana `muted` w `tokens.json` i `theme.ts` na `#8A8C93` → `pnpm --filter @hulajnogi/shared test` zgłasza pary poniżej progu.

**Następny krok:** grupa 13, przejazd i komendy (U2, U3, U4, U8).

## Iteracja 9: grupa 13 poprawek, przejazd i komendy (14 grudnia 2026)

Krok 6 planu, grupa 13: ustalenia ICK U2, U3, U4 (wysokie) i U8 (średnie), decyzja w [ADR 0087](adr/0087-dostepnosc-i-uzytecznosc-interfejsu.md) („Reguła i potwierdzenia działań”), makiety `35-poprawki-jakosci/panel-mapa-zablokuj-potwierdzenie`, `panel-mapa-zablokuj-przejazd`, `mobile-odblokuj-bez-przesuwania`, `mobile-odblokuj-potwierdzenie`, `mobile-zakoncz-potwierdzenie`, `mobile-przejazd-pomoc` i `mobile-przejazd-zglos`.

**Co powstało**
- **Reguła blokady (U4):** `ensurePanelCommandAllowed` w core odrzuca `LOCK` z panelu przy otwartym przejeździe albo rezerwacji (`409 SCOOTER_HAS_OPEN_RENTAL`). Dzwonek zostaje dozwolony, bo pomaga znaleźć hulajnogę także w przejeździe.
- **Mapa floty w panelu (U4):**
  - „Zablokuj” na wolnej hulajnodze otwiera okno potwierdzenia z ramką „Co się stanie” (komenda i czas na potwierdzenie, stan we flocie bez zmian, wpis w Flota → Komendy). Fokus startuje na „Anuluj”.
  - Po wysłaniu „Zablokuj” albo „Dzwonek” przycisk pokazuje „Wysyłanie…” z `aria-busy`, a oba przyciski komend są zajęte do wyniku z pokoju `fleet` (potwierdzenie, odrzucenie albo brak odpowiedzi). Podwójne kliknięcie nie wysyła drugiej komendy. Zapas na zgubione zdarzenie to limit potwierdzenia + 5 s. Brak odpowiedzi i odrzucenie mają komunikat nad przyciskami.
  - W przejeździe „Zablokuj” ma `aria-disabled` (zostaje w kolejności Tab) i `aria-describedby` z powodem. Z `rentals.manage` pod powodem jest „Zakończ zdalnie” (okno z iteracji 3), a bez tego uprawnienia zdanie z prośbą do dyspozytora. Rezerwacja ma własny powód i nie ma zdalnego zakończenia.
  - Odmowa z API po wyścigu (przejazd zaczął się po otwarciu okna) pokazuje przetłumaczony kod z radą i odświeża kartę, więc pojawia się stan z powodem.
  - Wiersz strefy w przejeździe pokazuje „w trasie” zamiast „poza strefą”.
  - Limit potwierdzenia `COMMAND_ACK_TIMEOUT_MS` ma kopię w shared (test w `fleet.e2e.test.ts` pilnuje zgodności z core), a okno podaje go w sekundach.
- **Odblokowanie bez gestu (U3):**
  - Pod suwakiem przycisk tekstowy „Odblokuj bez przesuwania” otwiera arkusz „Odblokować hulajnogę?” z numerem, baterią i stawkami. „Odblokuj” woła ten sam start co suwak (prośba o powiadomienia, `POST /rentals`, bramka płatności).
  - W wersji web suwak ma fokus. Strzałki przesuwają gałkę o czwartą część toru (czwarte naciśnięcie odblokowuje), a Enter i spacja odblokowują od razu.
- **Potwierdzenie zakończenia (U8):**
  - „Zakończ” w jeździe i w pauzie otwiera arkusz „Zakończyć przejazd?” z czasem, dystansem i kosztem do teraz (odświeżane co sekundę) oraz strefą parkowania („Hulajnoga stoi w strefie P-04 Focus”). Przyciski: grafitowy „Zakończ przejazd” i „Jedź dalej”.
  - Bez pewnej pozycji (hulajnoga bez łączności albo bez pozycji) ta sama ramka jest ostrzeżeniem: „Nie wiemy jeszcze, czy hulajnoga stoi w strefie”.
  - Poza strefą arkusza nie ma: od razu otwiera się panel „Tu nie zakończysz jazdy”, bez żądania zakończenia (trasę do strefy wczytuje panel). Ponowienie po nieudanej blokadzie nie pyta drugi raz.
  - Przypis na ekranie kończenia: „…do chwili naciśnięcia „Zakończ przejazd””.
- **Pomoc w trakcie przejazdu (U2):**
  - `RideTakeover` przepuszcza `/pomoc`, `/zglos` i `/zasady`. Ścieżki porównuje po całym segmencie, więc `/zgloszenia` dalej wraca na przejazd.
  - Arkusz jazdy i pauzy ma stały wiersz „Pomoc i zgłoszenie” (min. 64 pt) z numerem pomocy z danych firmy. Arkusz jazdy ma `minHeight` 436 pt (w wolnej jeździe 452) zamiast stałej wysokości.
  - Pomoc w trakcie przejazdu ma na górze „Zgłoś problem z hulajnogą #…” zamiast „Moich zgłoszeń”.
  - Zgłoszenie z przejazdu (`/zglos?rental=…`) ma podstawioną hulajnogę i przejazd („Przejazd R-… trwa od …”), ramkę ostrzeżenia „Zgłoszenie nie kończy przejazdu” (bez obietnicy zakończenia poza strefą, decyzja autora z 13 grudnia) i nie ma sekcji „Opłata za przejazd”. Potwierdzenie ma „Wróć do przejazdu” bez „Moich zgłoszeń”. API przyjmowało zgłoszenie do trwającego przejazdu już od iteracji 6.

**Błąd znaleziony przy teście (stary, z iteracji 1)**

`DrizzleScooterRepository.findState` liczył `hasOpenRental` podzapytaniem `${rentals.scooterId} = ${scooters.id}`. W zapytaniu z jednej tabeli Drizzle pomija nazwę tabeli przy kolumnach, więc powstawało `"scooter_id" = "id"`, czyli porównanie dwóch kolumn `rentals`. Wynik był zawsze fałszywy.
- **Skutek:** reguła odblokowania z panelu nie widziała otwartego przejazdu. Odmowa i tak przychodziła, bo hulajnoga w przejeździe nie jest w serwisie (`UNLOCK_REQUIRES_MAINTENANCE`), więc luki nie było, tylko zły kod błędu.
- **Wykrycie:** nowy test API blokady w przejeździe dostał `202` zamiast `409`.
- **Poprawka:** podzapytanie z aliasem i `${scooters}.id`. Test API sprawdza teraz `SCOOTER_HAS_OPEN_RENTAL` dla `LOCK` i `UNLOCK` w trakcie przejazdu. Inne repozytoria tego wzorca nie mają (sprawdzone wyszukiwaniem `${a.x} = ${b.y}` w `packages/db/src`).

**Odstępstwa od makiet**
- **Czas na potwierdzenie:** makieta podaje 30 s, a okno pokazuje rzeczywisty limit z core (10 s).
- **Bramka płatności po potwierdzeniu:** makieta `mobile-odblokuj-potwierdzenie` zakłada, że przy potrzebie płatności zamiast arkusza od razu otworzy się bramka. Aplikacja nie zna jednak minimalnego salda ani stanu zaległości przed odmową API. Dlatego bramka otwiera się po „Odblokuj” w arkuszu, gdy API odmówi startu. Przejazd jeszcze się wtedy nie zaczął, a bramka pyta o co innego (karta, doładowanie, spłata), więc klient nie potwierdza dwa razy tej samej decyzji.
- **Odrzucenie komendy:** makieta opisuje tylko brak odpowiedzi. Odrzucenie przez hulajnogę („Hulajnoga odrzuciła komendę.”, np. blokada już zablokowanej) ma ten sam komunikat nad przyciskami.
- **Inne ustalenia na tych makietach:** pigułki kategorii 44 pt (U13), rola pola wyboru (U12) i suwak bez sprężynowania przy ograniczeniu ruchu (U18) należą do grupy 15.

**Weryfikacja w przeglądarce** (`api`, `simulator`, `web`, `mobile-web-local`, lokalna baza z sesjami założonymi na czas próby i unieważnionymi na końcu):
- **Panel:** okno blokady z fokusem na „Anuluj”, potem „Wysyłanie…” z `aria-busy` i powrót po odpowiedzi. W przejeździe powód z `aria-disabled`, kliknięcie niczego nie wysyła, a „Zakończ zdalnie” otwiera okno zdalnego zakończenia.
- **Aplikacja (390×844):**
  - Suwak z fokusem przesuwa się strzałkami.
  - Arkusz „Odblokować hulajnogę?” uruchamia przejazd.
  - „Pomoc i zgłoszenie” prowadzi do Pomocy, a Pomoc do formularza zgłoszenia. Zgłoszenie Z-1129 jest w bazie powiązane z przejazdem. Potem „Wróć do przejazdu”.
  - „Zakończ” poza strefą od razu pokazuje panel odmowy (w logu API brak `/end`). W strefie P-04 (po `control goto 0002 P-04`) pojawia się arkusz potwierdzenia, a „Zakończ przejazd” kończy przejazd i prowadzi do zdjęcia parkowania.

**Testy:** pełny przebieg 1064 testów (shared 172, core 345 z regułą blokady, simulator 54, db 136, api 357 z blokadą i odblokowaniem w przejeździe oraz zgodnością limitu potwierdzenia), lint i typecheck przechodzą.

**Scenariusz demo**
1. Panel → Mapa floty, wolna hulajnoga → „Zablokuj” → okno „Co się stanie” → „Zablokuj” → przycisk „Wysyłanie…” do potwierdzenia, wiersz „zablokuj, potwierdzono” w komunikatach.
2. Aplikacja: hulajnoga → „Odblokuj bez przesuwania” → arkusz ze stawkami → „Odblokuj”.
3. Panel: ta sama hulajnoga w przejeździe → „Zablokuj” z powodem i „Zakończ zdalnie”.
4. Aplikacja: „Pomoc i zgłoszenie” → „Zgłoś problem z hulajnogą” → formularz z ostrzeżeniem → „Wróć do przejazdu”.
5. Aplikacja: „Zakończ” poza strefą → panel odmowy; w strefie → arkusz z kosztem → „Zakończ przejazd”.

**Następny krok:** grupa 14 według planu iteracji 9.

## Iteracja 9: grupa 14 poprawek, niezapisane zmiany, koniec sesji, błędy i tytuły (14 grudnia 2026)

Krok 6 planu, grupa 14: ustalenia ICK U5, U6, U7 (wysokie), U16, U17 (średnie), U23 i U26 (niskie), decyzja w [ADR 0087](adr/0087-dostepnosc-i-uzytecznosc-interfejsu.md), makiety `35-poprawki-jakosci/panel-niezapisane-zmiany`, `panel-sesja-ostrzezenie`, `panel-sesja-przedluz`, `panel-formularz-bledy`, `mobile-dane-przerwac` i `mobile-blad-ponow`.

**Co powstało**
- **Niezapisane zmiany w panelu (U5):**
  - Hak `useUnsavedChanges` (`components/admin/unsaved-changes.tsx`) przechwytuje kliknięcia odnośników (faza przechwytywania na `window`), zamknięcie karty (`beforeunload`) i działania na stronie (`guard`).
  - Okno „Niezapisane zmiany” (`role="alertdialog"`) wylicza zmienione pola jako „przed → po”. Przyciski: „Odrzuć zmiany”, „Zostań” (fokus startowy) i „Zapisz i przejdź”, gdy ekran umie zapisać bez dodatkowego okna.
  - Hak działa w `ResourceForm` (wszystkie formularze zasobów, porównanie z rekordem albo wartościami domyślnymi, tylko z prawem zapisu), w edytorze stref (zamiast `window.confirm`), w sekcjach treści i w szablonach powiadomień (zamiast własnego okna).
- **Przerwanie rejestracji w aplikacji (U5):** „Wstecz”, gest cofania i przycisk wstecz Androida na `/dane` otwierają arkusz „Przerwać rejestrację?” z numerem telefonu (`usePreventRemove`). „Przerwij rejestrację” wylogowuje i prowadzi na `/witaj`, „Dokończ rejestrację” zamyka arkusz.
- **Tłumaczenia błędów (U6):**
  - Test `apps/web/test/quality.test.ts` zbiera kody z `new DomainError(…)` w `apps/api` i `packages/core`, z błędów repozytoriów (`packages/db/src/repositories/errors.ts`) i kody HTTP Nesta. Każdy musi mieć `error.<kod>` (albo `reports.errors.<kod>`) w panelu.
  - Aplikacja musi tłumaczyć kody z modułów klienta (przejazdy, płatności, zgłoszenia, konto, pliki, treści, eksport danych) i domyślne `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`.
  - Dopisane 32 tłumaczenia w panelu i 12 w aplikacji.
- **Tytuły i język (U7):**
  - Każda z 77 tras panelu eksportuje `metadata.title` z `meta.adminPages.<trasa>`, szablon „%s · panel [nazwa]”. Test sprawdza, że każda strona ma własny klucz.
  - Wersja web aplikacji ma `app/+html.tsx` z `lang="pl"`, a tytuł karty ustawia `useDocumentTitle` w układzie z `screenTitles.<segmenty>` (test sprawdza 38 ekranów).
- **Koniec sesji panelu (U16, ADR 0080):**
  - Pasek 5 min przed końcem sesji z odliczaniem, „Przedłuż sesję” i „Ukryj do ostatniej minuty”. Czytnik ekranu dostaje komunikat przy 5:00, 1:00 i po wygaśnięciu (osobny region `role="alert"`, licznik z `aria-live="off"`).
  - Okno „Przedłuż sesję” pyta o hasło i kod TOTP (e-mail tylko do odczytu). Po wygaśnięciu okno zostaje otwarte (Escape nie zamyka), żądania panelu czekają na ponowne zalogowanie i ponawiają się, więc niezapisana praca zostaje na ekranie. Drugie wyjście to „Zaloguj na innym koncie”.
  - Nowy punkt `POST /admin/auth/reauth` (publiczny, ze sprawdzeniem `Origin` i limitem logowania) loguje hasłem i kodem w jednej transakcji, unieważnia poprzednią rodzinę sesji z ciasteczka (tylko tego samego operatora) i zapisuje `staff.session_extended` (zdarzenie bezpieczeństwa z migracji 0018). Działa też bez ciasteczka, bo to wygasa razem z sesją.
  - Gniazda poprzedniej sesji dostają `session.ended` z nowym powodem `session_extended` (kontrakt Socket.IO 1.9.0), a inne karty tej przeglądarki odświeżają token przez `BroadcastChannel`.
  - `StaffSession` ma `sessionExpiresAt` i `remembered` (OpenAPI zaktualizowane).
- **Błędy w formularzach i ponowienie (U17):**
  - `ResourceForm` po nieudanym zapisie pokazuje nad formularzem „Nie zapisano zmian. Popraw N pól:” z odnośnikami do pól i przenosi fokus na pierwsze błędne pole. `ALREADY_EXISTS` trafia pod pole tylko wtedy, gdy API wskazuje pole formularza.
  - Okna korekty portfela i zwrotu łączą pola z tekstem błędu (`aria-describedby`).
  - `ErrorBox` w aplikacji ma opcjonalne `onRetry`: przycisk „Spróbuj ponownie” 44 pt ze wskaźnikiem w trakcie. Używają go ekran hulajnogi, podsumowanie przejazdu, paragon, historia przejazdów i „Moje zgłoszenia”.
  - Ekran hulajnogi po błędzie wczytania pokazuje numer z adresu i „Wróć do mapy”. `NOT_FOUND` nie ma ponowienia, tylko „Nie ma hulajnogi o numerze #…” i „Wpisz inny numer”.
- **Etykiety stanów (U23):** oś czasu przejazdu pokazuje etykiety stanów zamiast wartości enum. Test sprawdza, że każda wartość pola wyboru w `ADMIN_RESOURCES` ma etykietę.
- **Nazwa zgodna z tekstem (U26):** przyciski sklepów na stronie mają nazwę z widocznego tekstu („Pobierz z App Store”, ze spacją między elementami), a „Strefy” na mapie aplikacji ma nazwę „Strefy, pokaż legendę”.

**Odstępstwa od makiet i zakresu**
- **Kolor „po” w różnicy:** makieta `panel-niezapisane-zmiany` ma zieleń, której nie ma w palecie. Nowa wartość ma tło `accent-tint` i kolor `accent-text`.
- **Strefy bez „Zapisz i przejdź”:** zapis strefy wymaga okna analizy wpływu, więc okno niezapisanych zmian ma tam tylko „Odrzuć” i „Zostań”.
- **„Zaloguj na innym koncie”** po wygaśnięciu sesji nie ostrzega o niezapisanych zmianach (operator wybiera to świadomie w oknie, które już mówi o utracie sesji).
- **Zakres haka:** formularze w oknach (zwrot, korekta portfela, zdalne zakończenie) go nie mają, bo zamknięcie okna jest jawnym anulowaniem.
- **Portfel w aplikacji** nie ma ponowienia w `ErrorBox`, bo ten sam komunikat pokazuje błąd doładowania, którego ponowienie musi wywołać klient.
- **Test etykiet** pomija wartości będące identyfikatorami (z kropką albo ukośnikiem, np. klucze sekcji `web.hero` i typy MIME).

**Weryfikacja**
- **Przeglądarka** (`api`, `web`, sesja operatora założona w bazie na czas próby, z ważnością skracaną w bazie, na końcu unieważniona):
  - **Tytuły i nazwy:** tytuły kart z tras („Logowanie · panel [nazwa]”, „Flota · panel [nazwa]”), a przyciski sklepów na stronie mają nazwę równą tekstowi.
  - **Formularz:** nowy model z błędnym kodem i pustą nazwą pokazuje „Nie zapisano zmian. Popraw 2 pola:” z odnośnikami `#field-code` i `#field-name`. Fokus trafia na „Kod” z `aria-invalid` i opisem błędu.
  - **Niezapisane zmiany:** kliknięcie „Flota” w menu otwiera okno z wierszem „Kod — → zly kod”, a „Odrzuć zmiany” przechodzi do Floty. W edycji modelu `BASE` „Zapisz i przejdź” zapisał zmianę (wersja 3) i przeszedł do Stref.
  - **Sesja:** pasek „Sesja wygaśnie za 4:52” z komunikatem dla czytnika i okno przedłużenia z fokusem na haśle. Po wygaśnięciu okno „Sesja wygasła” zostaje na ekranie Floty bez przejścia na logowanie. Samego przedłużenia nie wykonałem, bo wymaga hasła i kodu TOTP operatora; tę ścieżkę sprawdza test API.
- **Błędy znalezione w przeglądarce i poprawione:**
  - **Fokus startowy w oknach:** `showModal` przenosił fokus na pierwszy element okna, a `autoFocus` Reacta działał wcześniej. W oknie niezapisanych zmian fokus trafiał więc na „Odrzuć zmiany”, a w oknie sesji na pole e-mail tylko do odczytu. Teraz oba okna ustawiają fokus jawnie po `showModal` („Zostań” i „Hasło”); sprawdzone w przeglądarce.
  - **Escape po wygaśnięciu:** Escape zamykał okno „Sesja wygasła”, bo Chrome pozwala anulować `cancel` tylko po wcześniejszej interakcji użytkownika. Teraz zdarzenie `close` po wygaśnięciu otwiera okno ponownie z fokusem na haśle. Mechanizm sprawdziłem w przeglądarce na oknie testowym (dwa razy Escape, okno otwarte); w panelu nie, bo po wygaśnięciu serwer usuwa ciasteczko, a nowa sesja próbna wymagałaby kolejnej zgody autora.
- **Testy:** pełny przebieg 1071 testów (shared 172, core 345, simulator 54, db 136, api 358 z przedłużeniem sesji, web 6: tłumaczenia błędów w obu klientach, etykiety wartości, tytuły panelu i aplikacji). Lint, typecheck i `pnpm api:openapi` przechodzą.

**Scenariusz demo**
1. Panel → Modele → dowolny model → zmiana nazwy → kliknięcie „Flota” w menu → okno „Niezapisane zmiany” z różnicą → „Zapisz i przejdź”.
2. Panel → nowy model z pustymi polami → „Zapisz” → podsumowanie „Nie zapisano zmian. Popraw 2 pola:” i fokus na pierwszym polu.
3. Sesja z `expires_at` za 6 min (baza demo): pasek „Sesja wygaśnie za 4:59” → „Przedłuż sesję” → hasło i kod → pasek znika, w dzienniku audytu „Przedłużenie sesji”.
4. Aplikacja: rejestracja nowego numeru → `/dane` → „Wstecz” → arkusz „Przerwać rejestrację?”.
5. Aplikacja z wyłączonym API: hulajnoga → „Nie udało się wczytać hulajnogi #0027” → włączenie API → „Spróbuj ponownie”.

**Następny krok:** grupa 15 według planu iteracji 9.

## Iteracja 9: grupa 15 poprawek, sesja aplikacji, fokus, role, cele, duży tekst, ruch, komunikaty i łączność (14 grudnia 2026)

Krok 6 planu, grupa 15: ustalenia ICK U10–U15 i U18 (średnie), decyzja w [ADR 0087](adr/0087-dostepnosc-i-uzytecznosc-interfejsu.md), makiety `35-poprawki-jakosci/mobile-w-poblizu`, `mobile-brak-polaczenia`, `mobile-przejazd-brak-polaczenia`, `mobile-duzy-tekst` i `panel-komunikaty-stan`.

**Aplikacja**
- **Sesja przy wejściu z adresu (U10):**
  - `useSessionGate` w `lib/session.tsx` zwraca wskaźnik „Wczytywanie”, dopóki sesja się odtwarza, a bez sesji przekierowanie na `/witaj`. Używają go mapa, profil, `/dane`, `/zgody` i `/zablokowane`.
  - `/witaj` przy zalogowanym kliencie przechodzi na `homeFor(me)`.
- **Role i stany (U12):**
  - Wszystkie `accessibilityState` zamienione na atrybuty `aria-*` (`selected` → `aria-checked`), bo react-native-web 0.21 pomija `accessibilityState`, a RN je obsługuje.
  - `Checkbox textOutside`: pole wyboru 44 × 44 obok tekstu, więc odnośniki regulaminu na ekranie numeru nie są już wewnątrz pola wyboru.
  - Każdy `ActivityIndicator` ma nazwę („Wczytywanie”); to `aria-progressbar-name` z przeglądu 13 grudnia.
- **Cele dotykowe i duży tekst (U13):**
  - 44 pt dla awatara, przycisku mapy, pigułek kategorii zgłoszenia i arkuszy, segmentów list, zamykania komunikatów, czyszczenia wyszukiwania. Na ekranie kodu „Zmień numer” i „Wyślij ponownie” są osobnymi przyciskami.
  - `minHeight` zamiast stałych wysokości przycisków (56), pól, komórek kodu i wierszy.
  - `useLargeText()` (skala tekstu od 1,35): `ButtonRow` układa przyciski w kolumnie, `Stats` pokazuje wiersze „etykieta – wartość”, arkusz przejazdu przewija treść nad stałą stopką z przyciskami.
- **Komunikaty dla czytnika (U14):** `announce` w `lib/announce.ts` (`announceForAccessibility` w aplikacji natywnej, ukryty region `aria-live` w wersji web, bo react-native-web tej funkcji nie implementuje). Ogłasza zmianę stanu rezerwacji i przejazdu (od odblokowania po zakończenie, bez stanu zastanego przy uruchomieniu), komunikaty stref, baterii i dojazdu na ekranie przejazdu oraz pojawienie się paska braku połączenia.
- **Brak połączenia (U15):**
  - `lib/connection.ts` łączy dwa źródła bez nowej zależności: `api` zgłasza `NETWORK` i każdą odpowiedź, gniazdo Socket.IO zgłasza zerwanie przez sieć (błąd transportu, nie odmowę bramki).
  - `ConnectionBar` („Brak połączenia · Dane z 12:04”, „Ponów”) jest nad pigułkami mapy i u góry ekranu przejazdu. „Ponów” i powrót połączenia pobierają hulajnogi, strefy i stan przejazdu od nowa.
  - Na mapie karta hulajnogi mówi „Stan z 12:04. Zarezerwujesz i odblokujesz, gdy połączenie wróci.”, a „Zarezerwuj” i „Skanuj i jedź” są wyłączone. W przejeździe prędkość to „–”, pauza, wznowienie i zakończenie są wyłączone z opisem z makiety.
- **W pobliżu i ruch (U18):**
  - Pigułka „W pobliżu” obok „Strefy” (grafitowa, gdy lista jest otwarta; bez rezerwacji i przy co najmniej jednej hulajnodze) otwiera arkusz z listą z tej samej odpowiedzi `/scooters/nearby` co znaczniki.
  - Wiersz: render, „#0031 · Grafit”, odległość i minuty pieszo, bateria, zasięg. Dla czytnika to jeden przycisk z pełną etykietą („Hulajnoga 0031, Grafit, 90 m · 1 min pieszo, bateria 74%, zasięg około 20 km”). Wybór zamyka listę i pokazuje kartę hulajnogi.
  - `useReducedMotion()` w `lib/motion.ts`: kamera mapy bez przelotu, arkusze i okno płatności bez przejścia, suwak odblokowania bez sprężyny.

**Panel**
- **Szuflady (U11):** wspólny `Drawer` (natywny `<dialog>` z `showModal`) dla filtrów listy, panelu uprawnienia i wycofania zgody. Fokus wchodzi do środka i w nim zostaje, Escape i kliknięcie w zasłonę zamykają, a po zamknięciu fokus wraca do przycisku. Pole `.changed` ma obwódkę fokusu, a lista z zaznaczeniem ma odstęp pod paskiem akcji zbiorczych.
- **Role (U12):** pigułki formularza zasobu to `radiogroup` z `aria-checked`, Tab trafia na wybraną, strzałki zmieniają wybór. Stany puste i błędy list są poza `role="table"`. Wiersz wersji szablonu nie jest już przyciskiem z przyciskiem w środku (osobny przycisk wyboru wersji).
- **Komunikaty zadań (U14):** `JobToasts` w układzie panelu słucha `report.ready` i `document.ready`: karta w rogu z wynikiem, „Pobierz”, odnośnikiem do historii albo „Ponów” przy błędzie, ogłoszenie w regionie `role="status"`. Okno, które zleciło zadanie i jest otwarte, pokazuje wynik samo (`useOwnedJob`), więc komunikat się nie dubluje.
- **Stan połączenia (U15):** `LiveStatus` na pulpicie, w szczegółach przejazdu i na mapie floty: „Na żywo”, „Łączenie…” przed pierwszym połączeniem i „Rozłączono, ponawiam…” (bursztyn, pusta kropka).

**Błędy z grupy 14 znalezione przy sprawdzaniu i poprawione**
- **Wersja web aplikacji bez JavaScriptu:** szablon `+html.tsx` z grupy 14 nie wstawiał `headNodes` i `bodyNodes` z `useServerDocumentContext` (wymóg Expo Router 58), więc strona nie ładowała skryptów ani stylów i stała na wskaźniku. Testy tego nie widziały, a sprawdzenie grupy 14 obejmowało panel. Teraz szablon wstawia oba.
- **`/dane` nie przechodził dalej po zapisie:** strażnik `usePreventRemove` z grupy 14 wyłączał się dopiero po renderze, a po zapisie dostawcy przejazdu i portfela (klucz z `nextStep`) montują stos od nowa. Odroczone `replace` trafiało więc do nowej instancji ekranu i otwierało „Przerwać rejestrację?”. Teraz strażnik działa tylko w kroku `PROFILE`, zgoda na wyjście jest w refie, a zatrzymana akcja jest powtarzana. Sprawdzone na nowym koncie testowym: `/dane` → `/zasady`.

**Odstępstwa od makiet i zakresu**
- **Podtytuł pulpitu** przy rozłączeniu się nie zmienia („dane z HH:MM” byłoby nieprawdziwe, bo pulpit odpytuje REST co 60 s).
- **Komunikaty zadań po przerwie:** panel nie dopytuje o zadania zakończone w czasie rozłączenia; wynik jest w historii.
- **Klucze stanu połączenia w panelu:** `common.liveLost` i `common.liveConnecting` zamiast `dashboard.reconnecting` z makiety (stan jest wspólny dla trzech miejsc).
- **Fokus w oknach `useModal`** (eksport, wydruk) po odmontowaniu nadal nie wraca do przycisku; to ten sam mechanizm co w szufladach, poza zakresem U11, do grupy 16.
- **Lista „W pobliżu”** nie jest dostępna w trakcie rezerwacji (karta rezerwacji ma pierwszeństwo, jak znaczniki).

**Weryfikacja**
- **Przeglądarka, aplikacja** (`api-preview` i `mobile-web`; konta testowe z seeda i nowe konto +48 500 000 199 w lokalnej bazie):
  - `/mapa` bez sesji kończy się na `/witaj`, a `/profil` z zapisaną sesją otwiera się wprost z adresu.
  - Pola wyboru na `/dane` mają `aria-checked`; pole zgody na ekranie numeru ma 44 × 44, odnośniki są obok.
  - „W pobliżu” i lista jak w makiecie. Hulajnogi podstawione w przeglądarce, bo lokalna baza bez symulatora nie ma wolnych; kod i baza bez zmian.
  - Brak połączenia przez przerwane żądania w przeglądarce: pasek, opis na karcie, wyłączone przyciski, ogłoszenie „Brak połączenia. Dane z 11:03”. Pasek znika po „Ponów” i sam przy następnej udanej odpowiedzi.
  - Wskaźnik ładowania ma `aria-label="Wczytywanie"`.
- **Niesprawdzone w przeglądarce:**
  - Ekran przejazdu bez połączenia (wymaga przejazdu z brokerem MQTT).
  - Duży tekst i ograniczenie ruchu w symulatorze iOS.
- **Przeglądarka, panel** (`api-history` i `web-reports`, sesja operatora założona w bazie `hulajnogi_history` i unieważniona po sprawdzeniu):
  - Szuflada filtrów floty jest modalna, fokus zostaje w środku po 40 naciśnięciach Tab, Escape i kliknięcie w zasłonę ją zamykają, a fokus wraca na „Filtry”.
  - Pigułki „Wariant” i „Status” w formularzu hulajnogi to `radiogroup` z jednym elementem w kolejności Tab; strzałki zmieniają wybór z zawijaniem.
  - Eksport raportu „Przychody” (XLSX) z zamkniętym oknem daje w rogu „Raport gotowy” z „Pobierz” i „Pokaż w historii”. Przy otwartym oknie wynik pokazuje tylko okno.
  - Pulpit: „Na żywo”, po zatrzymaniu API „Rozłączono, ponawiam…”, po ponownym starcie znowu „Na żywo”.
  - **Znaleziony błąd:** w trybie development szuflada nie otwierała się wcale. Tryb ścisły Reacta sprząta i powtarza efekt, a zdarzenie `close` z `dialog.close()` w sprzątaniu przychodzi z kolejki dopiero po ponownym `showModal()` i zamykało szufladę. `Drawer` pomija teraz zdarzenie `close`, gdy okno jest otwarte. Build produkcyjny tego nie miał (efekt bez powtórzenia), więc testy i przegląd zmian tego nie wykryły.
- **Testy:** nowe w `apps/web/test/quality.test.ts`: brak `accessibilityState` w aplikacji, nazwa każdego wskaźnika ładowania, logika stanu połączenia. Pełny przebieg 1074 testów (shared 172, core 345, simulator 54, db 136, api 358, web 9). Lint i typecheck przechodzą.

**Scenariusz demo**
1. Aplikacja w przeglądarce: adres `/profil` w nowej karcie → profil zamiast ekranu powitalnego.
2. Mapa → „W pobliżu” → lista → wybór hulajnogi → karta. VoiceOver czyta wiersz jako jedną pozycję.
3. Mapa → wyłączenie API → po chwili pasek „Brak połączenia · Dane z …”, „Zarezerwuj” wyłączone → włączenie API → „Ponów”.
4. Panel → lista → „Filtry” → Tab zostaje w szufladzie → Escape → fokus wraca na „Filtry”.
5. Panel → raport → „Eksportuj” → zamknięcie okna → komunikat „Raport gotowy” z „Pobierz” w rogu.

**Następny krok:** grupa 16 według planu iteracji 9.

## Iteracja 9: grupa 16 poprawek, odłożone zmiany z iteracji 5–8 (15 grudnia 2026)

Krok 6 planu, grupa 16: zmiany z pytania 10 planu iteracji 9 (w zakresie te, które widać w scenariuszu demo albo w spisie widoków), migracja 0021, kontrakt Socket.IO 1.10.0. Bez nowego ADR; pozostałe odłożone pozycje są w [arc42 §11](arc42/11-ryzyka-i-dlug-techniczny.md) jako dług świadomy.

**Migracja 0021** (`0021_deferred_changes.sql`)
- `v_report_definitions` dopisuje na końcu `last_run_by` i `last_run_by_name` (zlecający ostatnie uruchomienie); dotychczasowe kolumny i uprawnienia bez zmian.
- `notifications_read_at`: `read_at` nie wcześniej niż `created_at`. Odczyt nie zależy od stanu wysyłki, bo baner w wersji web może być przeczytany przed `FAILED` z potwierdzenia Expo.

**Odczyt powiadomienia**
- `POST /me/notifications/{id}/read` (204, pierwsza chwila odczytu zostaje; cudze i nieistniejące `404 NOT_FOUND`, identyfikator spoza liczb `400`).
- Aplikacja zapisuje odczyt po dotknięciu powiadomienia push (`notificationId` z danych powiadomienia, także przy zimnym starcie, gdy sesja jest gotowa) i po dotknięciu albo zamknięciu krzyżykiem baneru w wersji web. Baner znikający sam po 6 s nie jest odczytem.
- Panel, „Wysłane”: pod stanem „przeczytano 14:32” i filtr zakresu „Przeczytano”.

**`payment.updated`** (kontrakt Socket.IO 1.10.0)
- Pokój panelu `payments` (`payments.subscribe`, `payments.read`). Zdarzenie po zatwierdzeniu nowej płatności (doładowanie, spłata kartą, rozliczenie przejazdu kartą, ponowienie obciążenia) i zmiany statusu (webhook, sprawdzenie statusu, zwrot). Transakcje zbierają zmiany w `PaymentEffects.payments`, także rozliczenie w transakcji `ENDED` modułu Wypożyczenia.
- Ładunek: `id`, `purpose`, `status`, `rentalId`, `userId`, `updatedAt`, bez kwoty i danych klienta, więc jeden dla całego pokoju (inaczej niż `rentals.changed`).
- Panel: lista płatności, licznik dnia i szuflada szczegółów pobierają dane od nowa (seria zdarzeń daje jedno pobranie po 400 ms), strona płatności tylko przy swojej płatności. Nad listą „Na żywo”.

**Pozostałe zmiany**
- **Bieżąca sesja:** `GET /admin/staff-sessions` ma `current` dla rodziny sesji z tokenu. Wiersz ma „ta przeglądarka” zamiast adresu e-mail, a w kolumnie działań „bieżąca sesja” zamiast „Unieważnij”.
- **Zgłoszenie:** `statusReason` hulajnogi w szczegółach („Serwis: pilne zgłoszenie”).
- **Raporty:** katalog „Ostatnio {kiedy} · P. Mazur” (inicjał imienia i nazwisko); Historia ma filtr „Zlecił” (lista nazwisk z faset listy, bo lista operatorów wymaga `staff.read`).
- **Komendy:** druga linia z parametrem („25 km/h”, „zniesiony”, „włącz”, „wyłącz”) według makiety `flota-komendy`; w eksporcie kolumna ładunku jako JSON.
- **Fokus po oknach** (z grupy 15, ICK U11): okna eksportu, wydruku, naklejki, szablonu i korekty salda (wspólny `useModal` w `components/admin/use-modal.ts`) oddają fokus elementowi, który go miał przed otwarciem.

**Odstępstwa**
- **„Lista” powiadomień** z pytania 10: aplikacja nie ma listy powiadomień (są push i baner), więc stan odczytu trafił na listę „Wysłane” w panelu.
- **Własne inne sesje** można teraz unieważnić z listy; wcześniej panel blokował wszystkie sesje zalogowanego operatora, bo nie znał bieżącej.
- **Filtr listy kontrolnej bez stałych wartości** bierze opcje z faset (z już wybranymi). Dzięki temu „Kod błędu” w Historii raportów ma opcje z błędów, które wystąpiły; wcześniej grupa była zawsze pusta.

**Weryfikacja**
- Testy API:
  - `notifications.e2e.test.ts`: odczyt, powtórzenie, cudze, brak, zły identyfikator, filtr `readAt`;
  - `payments.e2e.test.ts`: `payment.updated` przy doładowaniu `PENDING` → `SUCCEEDED` i kształt ładunku;
  - `customer-data.e2e.test.ts`: `payments.subscribe` z `payments.read`;
  - `lists.e2e.test.ts`: `current`;
  - `tickets.e2e.test.ts`: `statusReason`;
  - `reports.e2e.test.ts`: `requestedByName`.
- `pnpm api:openapi` (nowy punkt). Migracja 0021 wykonana w bazach `hulajnogi`, `hulajnogi_history` i `hulajnogi_load`.
- Core: ładunek komendy jako JSON w komórce XLSX i CSV (`reports.test.ts`).
- Pełny przebieg 1075 testów (shared 172, core 346, simulator 54, db 136, api 358, web 9); `pnpm lint` i `pnpm typecheck` przechodzą, aplikacja `tsc` i ESLint przechodzą. Pierwszy przebieg zatrzymał test bazy z listą migracji bez 0021 (trzy kolejne porażki były skutkiem niesprzątniętych danych tego testu); lista uzupełniona.
- **Przeglądarka, panel** (`api-history` z nowego buildu i `web-reports`; sesja operatora założona w bazie `hulajnogi_history` i unieważniona po sprawdzeniu; klient testowy z kodem SMS z logu, wylogowany na końcu):
  - **Płatności:** „Na żywo” nad listą. Doładowanie BLIK 20 zł przez API klienta: bez przeładowania pojawił się wiersz „W toku” (10 515 wyników, „Dziś: … 1 w toku”), a po webhooku szuflada, wiersz, licznik i szybkie filtry pokazały „Udana” ze zdarzeniem `payment_intent.succeeded`. Płatność i saldo 20 zł zostają w bazie historycznej.
  - **Sesje operatorów:** „Administrator · ta przeglądarka” i „bieżąca sesja” przy bieżącej sesji, przy innych „Unieważniona” albo przycisk.
  - **Raporty:** katalog „Ostatnio wczoraj, 16:04 · Administrator”; Historia → Filtry → „Zlecił: Administrator” zawęża listę (`requestedByName=Administrator`).
  - **Komendy:** „Limit prędkości” z drugą linią „10 km/h” albo „zniesiony”.
  - **Zgłoszenie:** „Serwis: pilne zgłoszenie · offline · 84%”.
  - **Fokus:** „Eksportuj” na raporcie z klawiatury → okno z fokusem w środku (tryb ścisły Reacta) → Escape → fokus na „Eksportuj”.
  - **Niesprawdzone:** „przeczytano” na liście „Wysłane”, bo baza historyczna nie ma powiadomień (generator ich nie tworzy); odczyt i filtr `readAt` sprawdza test API.
- **Poprawione po sprawdzeniu:**
  - Filtr listy kontrolnej z faset pokazywał opcję „null” (wiersze bez wartości, np. „Kod błędu” bez błędów). Klucz `null` jest pomijany, a grupa bez opcji się nie wyświetla.
  - „Na żywo” łamało się na dwie linie przy otwartej szufladzie płatności (`white-space: nowrap`).
  - Ucięte imię w stopce karty raportu ma pełne imię i nazwisko w `title`.
  - Klucz etykiety aktywnego filtru z indeksem: adres z powtórzonym polem (`?type=A&type=B`) dawał ostrzeżenie Reacta o zdublowanym kluczu.
- **Uwaga:** przy szerokości okna 1024 lista sesji operatorów ma kolumny „Operator” i „Przeglądarka” o szerokości 0 (stałe szerokości pozostałych kolumn zajmują całe miejsce). Dotyczy wszystkich list z wieloma stałymi kolumnami, nie tej grupy; panel jest projektowany na 1440.

**Scenariusz demo**
1. Panel → Płatności („Na żywo”) → aplikacja: doładowanie 50 zł → na liście płatność „W toku”, po chwili „Udana”, licznik dnia rośnie.
2. Aplikacja w przeglądarce → zgłoszenie → baner „Zgłoszenie przyjęte” → dotknięcie → panel → Powiadomienia → Wysłane: „przeczytano 14:32”.
3. Panel → Dostęp → Sesje operatorów: „bieżąca sesja” przy własnym wierszu.
4. Panel → Raporty: „Ostatnio … · P. Mazur” → Historia → „Filtry” → „Zlecił”.

**Następny krok:** pełny `pnpm a11y:scan` i porównanie z przeglądem z 13 grudnia, duży tekst i ograniczenie ruchu w symulatorze iOS; potem krok 7 planu iteracji 9.

## Iteracja 9: przegląd końcowy kroku 6, pełny `a11y:scan` i porównanie z 13 grudnia (15 grudnia 2026)

Koniec kroku 6 planu iteracji 9: pełny przegląd dostępności po grupach 12–16 i porównanie z przeglądem ICK z 13 grudnia. Przegląd pokazał resztki ustaleń średnich U11–U13, więc zgodnie z decyzją autora z 13 grudnia (poprawiamy wysokie i średnie) poprawiłem je przed zapisaniem wyniku. Bez ADR i migracji. Zestawienie z dowodami: [ICK, ponowny przegląd](obrona/ick.md#ponowny-przegląd-po-poprawkach-15-grudnia-2026).

**Wynik** (`pnpm db:with hulajnogi_history pnpm a11y:scan`, 242 przebiegi, [`2026-12-15.json`](obrona/ick/axe/2026-12-15.json), [podsumowanie](obrona/ick/axe/podsumowanie.md); podsumowanie z 13 grudnia zostaje jako [`podsumowanie-2026-12-13.md`](obrona/ick/axe/podsumowanie-2026-12-13.md)):
- **Trasy panelu bez naruszeń:** w trybie jasnym 35 → 74, w ciemnym 3 → 74 (na 77).
- **Strona:** 6 z 6 tras w obu trybach bez naruszeń.
- **Aplikacja web:** 37 z 38 tras w każdym trybie ma już tylko `region` (react-native-web nie tworzy punktów orientacyjnych, U22).
- **Naruszenia krytyczne:** 150 → 0 elementów.
- **`color-contrast`:** 654 → 0.
- **Klawiatura:** pola bez widocznego fokusu 4 → 0.
- **Cele dotykowe poniżej 44 px:** 52 → 30.

**Poprawione w tym przeglądzie**
- **Tabele panelu (U12):**
  - FAQ: komórki `role="cell"`, wiersz kategorii jako `role="row"` z jedną komórką `aria-colspan`, kolumna uchwytu z ukrytym tytułem;
  - Wydruki → Szablony: wiersze rodzajów dokumentu i „brak szablonu” w ten sam sposób;
  - kolumny bez tytułu (zaznaczanie, działania, „Pobierz”) mają ukryty tekst `list.columns.*` w `ResourceList`, `InlineList`, szablonach, zadaniu i pulpicie (`empty-table-header` 22 → 0).
- **Lista wyboru hulajnogi (U12):** w telemetrii i symulatorze opcje `role="option"` miały w środku przyciski (`nested-interactive`). Nowy `useListboxKeys` (`components/admin/listbox.ts`): fokus zostaje w polu, strzałki przesuwają wskazaną opcję (`aria-activedescendant`, obwódka), Enter wybiera, Escape zamyka; kliknięcie myszą bez zmian.
- **Mapa przejazdu:** kontener MapLibre z elementami do fokusu miał `role="img"`; teraz `role="region"` z tą samą nazwą.
- **Fokus (U11):** edytor treści dokumentu prawnego (`/admin/tresci/wersje/[id]`) miał `outline: none` bez ramki. 13 grudnia omyłkowo uznałem go za fałszywy alarm edytora Markdown. Ma teraz obwódkę `:focus-visible`.
- **Nagłówki:** sekcja „Zdarzenia operatora” na stronie płatności jest `<h2>` pod `<h1>`, a w szufladzie zostaje `<h3>` pod `<h2>`.
- **Aplikacja:**
  - „Zmień” w zgłoszeniu ma cel 44 pt (U13; `hitSlop` nie działa w wersji web);
  - pole kodu SMS w wersji web ma `autoComplete="one-time-code"` (`sms-otp` to nazwa Androida);
  - nazwa wiersza „Moich zgłoszeń” to widoczny tekst w tej samej kolejności, nowa odpowiedź na końcu.
- **Próba klawiatury (`tools/a11y`):**
  - porównuje styl elementu i czterech przodków (było dwóch), więc widzi ramkę `.md-box:focus-within`;
  - uznaje przycisk kalendarza pola daty za przystanek z obwódką przeglądarki. W Chrome ostatni przystanek `datetime-local` jest w cieniu pola, `:focus` wtedy do pola nie pasuje, a przycisk ma własną obwódkę. Sprawdzone ręcznie w Chrome i w Chrome bez okna.

**Zostaje** (dług świadomy w arc42 §11):
- **Etykiety stref na `/admin/strefy`:** etykiety obszaru działania i S-01 nachodzą na siebie, bo mają ten sam punkt kotwicy. Tę samą strefę wybiera lista obok mapy.
- **`<a role="row">` w Treściach.**
- **`/admin/mapa` i `/admin/strefy` bez `<main>` i `<h1>`** (U22).
- **`region` w wersji web aplikacji** (U22).

**Odstępstwa i uwagi**
- **Wiersz „Moich zgłoszeń”:** axe dalej zgłasza `label-content-name-mismatch`. Funkcje tekstowe axe dają dla tego wiersza ten sam tekst widoczny i nazwę po normalizacji, a reguła odrzuca nawet nazwę skopiowaną z tekstu widocznego. Ten sam fragment odtworzony poza aplikacją przechodzi. Uznane za fałszywy alarm; kryterium WCAG 2.5.3 jest spełnione.
- **Cztery pełne przebiegi:**
  - pierwszy, przed poprawkami: panel 60 i 59 tras bez naruszeń;
  - drugi, po poprawkach: 73 i 73;
  - trzeci miał aplikację w trybie jasnym w trakcie przebudowy pakietów Metro: dymek „Bundling…” Expo Router bez nazwy (`aria-progressbar-name`) na 33 trasach i tylko 58 elementów w próbie celów;
  - zapisany jest czwarty, z rozgrzanym Metro.
- **Sprawdzone ręcznie po commicie `7cf5f4f`** (sesja operatora w `hulajnogi_history`, wylogowana po sprawdzeniu):
  - **Lista wyboru w telemetrii:** strzałka w dół otwiera listę i wskazuje opcję z obwódką, `aria-activedescendant` wskazuje ją, a w liście nie ma przycisków. Strzałka w górę z zamkniętej listy zawija na ostatnią opcję. Enter wybiera hulajnogę (adres dostaje `scooterId`), Escape zamyka listę, fokus cały czas zostaje w polu. Kliknięcie myszą działa jak dotąd.
  - **Lista wyboru w symulatorze:** filtr „3”, strzałka i Enter wybierają `#0003`, fokus zostaje w polu.
  - **Tabele:** FAQ, szablony wydruków i lista floty wyglądają w 1440 px jak przed zmianą. Wiersze grup i „Brak szablonu” są na całą szerokość, a ukryte tytuły kolumn niczego nie przesuwają. W wąskim oknie (800 px) nazwy szablonów są ucięte, ale to układ sprzed zmiany.
  - **Strona płatności:** `h1`, pod nim `h2` „Zdarzenia operatora”, z tym samym wyglądem co w szufladzie.

**Weryfikacja**
- `tsc` i ESLint w `apps/web`, `apps/mobile` i `tools/a11y`; testy `apps/web` (9).
- Sesje operatora i klienta zakłada i unieważnia samo narzędzie przeglądu. `api-history`, `web-reports-start` i `mobile-web` zatrzymane po przeglądzie.

**Scenariusz demo**
1. Panel → Flota → Telemetria → pole „Hulajnoga” → strzałka w dół, strzałka w dół, Enter: wybrana druga hulajnoga, fokus zostaje w polu.
2. Panel → Treści → Dokumenty → wersja → Tab do treści: obwódka wokół pola.
3. `docs/obrona/ick.md`, sekcja „Ponowny przegląd po poprawkach”: tabela 13 → 15 grudnia.

**Następny krok:** duży tekst i ograniczenie ruchu w symulatorze iOS (development build), potem krok 7 planu iteracji 9 (spis widoków, po decyzji o nazwie marki).

## Iteracja 9: duży tekst i ograniczenie ruchu w symulatorze iOS (15 grudnia 2026)

Ostatnia pozycja kroku 6 planu iteracji 9: sprawdzenie dużego tekstu (U13) i ograniczenia ruchu (U18) w development buildzie. Środowisko:
- symulator iPhone 16 Pro, iOS 18.6, build z 27 listopada bez zmian natywnych;
- Metro z konfiguracji `mobile-metro`, `api` i `simulator`;
- konto klienta z danymi startowymi, przejazd na hulajnodze #0021 od odblokowania do paragonu.

Rozmiary tekstu przez `xcrun simctl ui … content_size`: 200% i AX5 (`fontScale` ≈ 3,1). Decyzje w [ADR 0088](adr/0088-duzy-tekst-i-liczba-mnoga-w-aplikacji-natywnej.md), zestawienie w [ICK](obrona/ick.md#duży-tekst-i-ograniczenie-ruchu-w-symulatorze-ios-15-grudnia-2026). Bez migracji i zmian kontraktów.

**Znalezione i poprawione**
- **Granica powiększenia:** własne `Text` i `TextInput` w `apps/mobile/src/components/text.tsx`.
  - `maxFontSizeMultiplier` 2, a tekst od 36 pt nie rośnie (licznik, saldo, bateria).
  - Przy dużym tekście `numberOfLines={1}` nie ucina, chyba że element ma `adjustsFontSizeToFit`.
  - Importy w 49 plikach przeniesione z `react-native`. Reguła `no-restricted-imports` w `apps/mobile/eslint.config.js` pilnuje nowych.
  - `useLargeText` przeniesiony do `text.tsx` (bez cyklu importów); `ui.tsx` dalej go eksportuje.
- **Karta hulajnogi nad mapą:** przy AX5 była kolumną po jednej literze i zasłaniała górne przyciski. Teraz:
  - `FloatingSheet` ma przy dużym tekście `maxHeight` 62% ekranu (`MAP_SHEET_MAX`) i przewijanie;
  - wiersze karty i rezerwacji przechodzą w kolumnę;
  - render hulajnogi znika z karty;
  - lista „W pobliżu” przewija się wewnątrz własnego arkusza (`scroll={false}`).
- **`BottomSheet`** (np. potwierdzenie zakończenia): do 85% ekranu z przewijaniem.
- **Profil:** `Stats inCard` układa liczby w wiersze z odstępem od krawędzi karty.
- **Ekrany aparatu:**
  - skan i zdjęcie parkowania: tytuł wchodził na ramkę. Ramka zaczyna się pod nagłówkiem i kończy nad dolnym panelem (wysokości z `onLayout`);
  - na skanie nagłówek przy dużym tekście stoi wyżej (76 pt pod paskiem zamiast 140).
- **Szczegóły hulajnogi:**
  - treść się przewija, a suwak i „Odblokuj bez przesuwania” zostają przypięte na dole;
  - render ma 180 pt zamiast 280;
  - etykieta suwaka ma granicę 1,5 i dopasowanie do szerokości (stały kształt).
- **Przyciski:** etykieta przycisku na skanie była ucięta. Teraz przyciski mają `paddingHorizontal` i wyśrodkowany tekst, a `plainButton` ma `minHeight`.
- **Przejazd:**
  - arkusz ma przy dużym tekście wysokość `MAP_SHEET_MAX`, więc komunikat strefy i prowadzenia u góry jest cały widoczny;
  - podtytuł wiersza pomocy nie jest ucięty.
- **Wiersze płatności (`Lines`):** kwota, która nie mieści się obok etykiety, przechodzi w całości pod nią, z prawej (było „30,6 / 0 zł”).
- **Liczba mnoga (błąd sprzed tej grupy):** lista „W pobliżu” kończyła się błędem renderu `Intl.PluralRules is not available`.
  - Hermes na iOS nie ma `Intl.PluralRules`, a tłumacz z `shared` używa go przy każdym tekście `plural` (sześć w aplikacji od iteracji 2, np. liczba prób kodu SMS). Testy i wersja web mają `Intl.PluralRules`, więc błąd był widoczny tylko na iOS.
  - Poprawka: `@formatjs/intl-pluralrules` 7.2.1 (4 grudnia 2026; zależności z 26 listopada i 4 grudnia), `polyfill.js` i `locale-data/pl.js` w `apps/mobile/src/i18n/index.ts` przed tłumaczem.
  - Test kolejności w `apps/web/test/quality.test.ts`.
  - „27 wolnych hulajnóg w promieniu 2,0 km” wyświetla się poprawnie.

**Sprawdzone przy AX5 po poprawkach:**
- mapa: karta hulajnogi, rezerwacja, legenda stref, „W pobliżu”;
- skan i numer;
- szczegóły hulajnogi z suwakiem;
- przejazd: wiersz pomocy, „Tu nie zakończysz jazdy”, prowadzenie do P-05 (`control goto 0021 P-05`), potwierdzenie zakończenia;
- zdjęcie parkowania i podsumowanie;
- profil, historia przejazdów, portfel, doładowanie;
- zgłoś problem, moje zgłoszenia, pomoc.

Przy 200%: karta hulajnogi, rezerwacja i profil. Przy domyślnym rozmiarze karta hulajnogi wygląda jak przed zmianą.

**Ograniczenie ruchu**
- **Włączenie:** sam `defaults write com.apple.Accessibility ReduceMotionEnabled` zmienia przełącznik w Ustawieniach, ale aplikacja dalej dostaje `false`. Dopiero przełączenie w Ustawieniach → Dostępność → Ruch wysyła zdarzenie, po którym `AccessibilityInfo` daje `true`. Sprawdzone tymczasowym logiem w `useReducedMotion`, usuniętym po sprawdzeniu.
- **Suwak puszczony w połowie:** wraca bez sprężyny, ekran stoi po 0,6 s (ze sprężyną po 1,5 s).
- **„Moje położenie” po przesunięciu mapy:** kamera przeskakuje, ekran stoi po 0,7 s.
- **Ustawienia symulatora** przywrócone: tekst domyślny, „Redukuj ruch” wyłączone.

**Odstępstwa od makiety `35-poprawki-jakosci/mobile-duzy-tekst`**
- **Arkusz przejazdu:** przy dużym tekście zajmuje do 62% ekranu, nie 85%. Przy 85% zasłaniał komunikat strefy i prowadzenia u góry ekranu, a treść i tak się przewija nad przypiętymi przyciskami.
- **Karta hulajnogi:** przy dużym tekście bez renderu. Render zabierał połowę szerokości, więc tekst łamał się po jednej literze.
- **Etykieta suwaka:** granica 1,5 zamiast 2, bo suwak ma stały kształt; tekst zmniejsza się do szerokości zamiast się łamać.

**Zostaje** (arc42 §11):
- **Atrybucja MapLibre:** przy dużym tekście przycisk „i” nachodzi na prawy górny róg wyższej karty nad mapą, bo odstęp mapy u góry jest stały (116 pt).
- **Android i prawdziwy telefon:** niesprawdzone.
- **Komunikat MapLibre w trybie deweloperskim:** w trakcie sprawdzania pojawił się dymek LogBox `[ERROR]` z MapLibre Native. Nie występuje w buildzie bez trybu deweloperskiego i nie wpływał na mapę; nie badałem przyczyny.

**Weryfikacja**
- `pnpm lint`, `pnpm typecheck`;
- testy `apps/web` (10, nowy test liczby mnogiej);
- wersja web aplikacji (`mobile-web`) renderuje ekran startowy bez błędów poza odrzuconymi połączeniami do zatrzymanego API.

Przejazd na #0021 zakończony w aplikacji (paragon 5,40 zł z portfela). `api`, `simulator`, `mobile-metro` i `mobile-web` zatrzymane.

**Scenariusz demo**
1. Symulator iOS → Ustawienia → Dostępność → Ekran i wielkość tekstu → Większy tekst, suwak do końca. Aplikacja → mapa → karta hulajnogi się przewija, przyciski u góry widać, „W pobliżu” pokazuje liczbę hulajnóg.
2. Szczegóły hulajnogi → przewinięcie do suwaka → odblokowanie → przejazd → „Zakończ”: potwierdzenie z przewijaniem.
3. Ustawienia → Dostępność → Ruch → Redukuj ruch. Suwak puszczony w połowie wraca bez sprężyny.

**Następny krok:** krok 7 planu iteracji 9 (spis widoków, po decyzji o nazwie marki).

## Iteracja 9: pierwszy przebieg CI po iteracji 8 (15 grudnia 2026)

Gałąź `iteracja-9` wypchnięta i przeniesiona na `main` bez scalenia (`a60c220..08668c9`), bo CI działa tylko na `main` i w pull requestach. Przebieg [49536368188](https://github.com/FifiLen/engineering-project/actions/runs/49536368188):
- lint, typy i migracje przeszły;
- testy: jeden błąd, build pominięty.

**Przyczyna:** `apps/api/test/http-security.e2e.test.ts` (grupa 5, 13 grudnia) budował API z domyślnym silnikiem wydruków. `/admin/health` podawał więc stan lokalnego Gotenberga: u autora `up`, w CI (bez kontenera) `down`. Pozostałe testy API używają atrapy (`DOCUMENT_RENDERER: 'fake'`).

**Poprawka:**
- test dostaje atrapę silnika, jak pozostałe;
- błąd odtworzony lokalnie z adresem Gotenberga na nieużywanym porcie (bez poprawki `documents: 'down'`, z poprawką 6 z 6);
- `pnpm build` lokalnie przechodzi.

**Wynik:** przebieg [49537404418](https://github.com/FifiLen/engineering-project/actions/runs/49537404418) na `ef5cf28` zielony (lint, typy, migracje, testy, build).

## Iteracja 9: baza demonstracyjna i szkic scenariusza demo (15 grudnia 2026)

Krok 8 planu w części, która nie zależy od nazwy marki. Według odpowiedzi autora na pytanie 11 z 27 listopada, [ADR 0082](adr/0082-baza-demonstracyjna.md).

**Polecenie `pnpm demo:prepare`** (`packages/db/src/cli/demo-prepare.ts`, logika w `packages/db/src/demo.ts`) tworzy bazę `hulajnogi_demo` obok roboczej:
- migracje;
- dane startowe z 40 hulajnogami bez przykładowych przejazdów;
- generator 90 dób z ziarnem 2026 i kontrola spójności;
- konta operatorów w czterech rolach (Administrator, Dyspozytor, Serwisant, Redaktor) jako zaproszenia z linkami aktywacji w terminalu;
- klient pokazowy z 50 zł w portfelu przez `sp_wallet_post` (`+48 199 000 001`, zgody na obowiązujące dokumenty, potwierdzenie wieku);
- `pnpm infra:mqtt-users`.

Blokady:
- produkcja;
- istniejąca baza bez `--force`;
- nazwa bez końcówki `_demo` albo równa bazie z `DATABASE_URL`.

`--links` daje nowe linki dla kont bez hasła. Dokumenty prawne i pliki dla SeaweedFS z `cli/seed.ts` przeniesione do `cli/seed-input.ts`, wspólnego dla `db:seed` i `demo:prepare`.

**Konfiguracje** `demo-api` (3001, z MQTT i kolejką, limity jak w produkcji), `demo-simulator` (40 hulajnóg, pliki `fleet-demo.json` i `control-demo.json`), `demo-web` (`next start` na 3002) i `demo-mobile-web` (8082). Porty są już w `DEV_ORIGINS`.

**Szkic scenariusza:** [scenariusz-demo.md](obrona/scenariusz-demo.md), z przygotowaniem i pięcioma częściami z planu.

**Odstępstwo od planu:** limit logowania w `demo-api` zostaje produkcyjny (10 na minutę). Operatorzy logują się przed obroną w osobnych profilach przeglądarki (wspólne ciasteczko `hj_staff_refresh` dla portów `localhost`), żeby `429` po serii logowań dało się pokazać na pytanie komisji.

**Weryfikacja**
- `pnpm demo:prepare` na świeżej bazie: 26 s, 18 231 przejazdów i 1200 klientów z generatora, 17 z 17 kontroli spójności, broker przeładowany z kontami bazy demo;
- odmowy sprawdzone ręcznie: istniejąca baza, `NODE_ENV=production`, nazwa `hulajnogi`; `--links` daje cztery nowe linki;
- `demo-api` z buildu i `demo-simulator` na tej bazie: 40 z 40 hulajnóg online po kilku sekundach, symulator wczytał 8 stref z API; oba zatrzymane;
- test `packages/db/src/demo.test.ts`: nazwa bazy, cztery konta w rolach, linki tylko dla kont bez hasła z unieważnieniem poprzedniego, klient ze zgodami i saldem bez dublowania;
- `history.test.ts` bez zmian zielony.

Panelu z logowaniem na bazie demo nie sprawdzałem: aktywacja kont wymaga hasła i TOTP autora.

Linki aktywacji z uruchomienia sprawdzającego nie trafiły do repozytorium ani do dziennika. Autor bierze własne z `pnpm demo:prepare --links` (poprzednie tracą ważność).

**Scenariusz demo**
1. `pnpm demo:prepare` → odmowa „Baza hulajnogi_demo już istnieje”; `pnpm demo:prepare --force` → nowa baza i cztery linki.
2. `demo-api`, `demo-simulator`, `demo-web` → panel `/admin` → aktywacja Administratora z linku → mapa floty z 40 hulajnogami, pulpit z 90 dniami, raport przychodów za październik.
3. Aplikacja z `+48 199 000 001` (kod w logu `demo-api`) → portfel 50 zł → rezerwacja.

**Następny krok:** aktywacja kont i próba generalna według scenariusza (autor); krok 7 po nazwie marki.

## Iteracja 9: hulajnogi startują w strefach parkowania (16 grudnia 2026)

Uwaga autora: na mapie wolne hulajnogi stały w różnych miejscach poza strefami, choć klient może zakończyć przejazd tylko w strefie parkowania (`canPark`, `OUTSIDE_PARKING`).

**Przyczyna:**
- seed (`packages/db/src/seed.ts`) i symulator (`initialState` w `apps/simulator/src/area.ts`) stawiały hulajnogę 20–200 m od środka strefy parkowania, a strefy mają promień 45–50 m. W bazie roboczej w strefie stało 14 z 37 dostępnych hulajnóg;
- generator historii śledził pozycje w pamięci (koniec przejazdu w strefie, przewiezienie po odholowaniu), ale do `scooters` zapisywał na końcu tylko przebieg. W `hulajnogi_demo` po 90 dobach w strefie stały 4 z 37 dostępnych.

**Poprawka:**
- seed i symulator losują punkt równomiernie w kole o promieniu 75% strefy (`INITIAL_PARKING_FRACTION`; zapas na wielokąt z `ST_Buffer` i histerezę granicy). Liczba losowań się nie zmienia, więc bateria startowa zostaje taka sama. Pojemność wystarcza: 40 hulajnóg na 5 stref to po 8 przy pojemności 25;
- generator zapisuje razem z przebiegiem pozycję hulajnogi po ostatnim przejeździe;
- ADR bez zmian: ADR 0034 wymaga tylko wspólnego algorytmu seeda i symulatora, a nie odległości.

**Baza robocza:** symulator zatrzymany, `apps/simulator/.state/fleet.json` usunięty (bez otwartych przejazdów), po ponownym starcie telemetria przestawiła flotę: 40 z 40 hulajnóg w strefach parkowania. Bateria i przebieg w symulatorze wróciły do wartości startowych.

**Testy:**
- symulator: pozycja startowa w 75% promienia strefy;
- `db.test.ts`: hulajnogi z seeda w strefach parkowania;
- `history.test.ts`: dostępne hulajnogi po generatorze w strefach parkowania;
- `pnpm --filter @hulajnogi/db test` (141), testy symulatora (54), API (358), `pnpm lint`, `pnpm typecheck` zielone.

**Przy okazji:** `mobile-web-local` w `.claude/launch.json` ma `NODE_OPTIONS=--max-old-space-size=8192`. Metro z `web.output: static` po około 4 minutach przechodzenia między ekranami przekroczyło domyślną stertę Node (ok. 4 GB) i padło, a aplikacja pokazała „Failed to fetch” przy wczytaniu ekranu `skan`. Wyższy limit tylko odsuwa problem: pamięć dalej rośnie z każdym nowym ekranem.

**Baza demonstracyjna:** `pnpm demo:prepare --force` (24 s, 17 530 przejazdów, 17 z 17 kontroli spójności): 40 z 40 hulajnóg w strefach parkowania, P-01: 2, P-02: 14, P-03: 14, P-04: 3, P-05: 7 (rozkład z końców przejazdów generatora, poniżej pojemności). Konta operatorów dostały nowe linki aktywacji; poprzednie aktywacje przepadły razem z bazą.

**Pliki stanu symulatora w złym katalogu:** po uruchomieniu `demo-simulator` w strefach znów stały tylko 4 z 37 dostępnych hulajnóg. `demo-simulator` i `simulator-load` podają ścieżki względne (`SIM_STATE_FILE=apps/simulator/.state/fleet-demo.json`), a `pnpm --filter` uruchamia symulator w `apps/simulator`. Pliki trafiały więc do `apps/simulator/apps/simulator/.state/`, a `fleet-demo.json` z 15 grudnia trzymał pozycje sprzed poprawki. Poprawka w `apps/simulator/src/config.ts`: ścieżki względne `SIM_STATE_FILE`, `SIM_CONTROL_FILE` i `SIM_PLACES_FILE` liczą się od katalogu głównego repozytorium (test w `config.test.ts`). `fleet-load.json` przeniesiony do `apps/simulator/.state/`, stary `fleet-demo.json` odłożony poza repozytorium, zagnieżdżony katalog usunięty. Po ponownym starcie: 40 z 40 hulajnóg online w strefach parkowania, stan w `apps/simulator/.state/fleet-demo.json`.

Symulator nie zna bazy, więc bez pliku stanu stawia hulajnogi według `initialState` (po 8 w strefie), a nie tam, gdzie skończyły się przejazdy z generatora. Pozycje z generatora widać na mapie tylko bez działającego symulatora.

**Scenariusz demo:** mapa w aplikacji albo mapa floty w panelu → wolne hulajnogi tylko w strefach P-01…P-05.

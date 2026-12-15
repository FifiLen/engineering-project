# ADR 0082: Baza demonstracyjna

- **Status:** zaakceptowana
- **Data:** 2026-12-15

## Kontekst

Na obronie system ma działać na danych, które wyglądają jak kilka miesięcy pracy operatora:
- raporty i pulpit z historią;
- hulajnogi jeżdżące na mapie floty;
- konta operatorów w każdej roli;
- klient, który może od razu zarezerwować hulajnogę.

Autor przyjął 27 listopada rekomendację z pytania 11 [planu iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md): jedno polecenie `pnpm demo:prepare`, które tworzy bazę `hulajnogi_demo`, i konfiguracje `demo-*`. Odmowa przy istniejącej bazie bez `--force`. Kolejne kroki:
- migracje;
- dane startowe bez przykładowych przejazdów;
- generator 90 dni z ziarnem 2026;
- konta operatorów w czterech rolach z linkami aktywacji;
- klient pokazowy z saldem.

Plan zostawił ADR na krok 8, bo konta zależą od [ADR 0084](0084-konfiguracja-domyslnie-zamknieta.md).

Sprawdzone 15 grudnia 2026:
- **Generator** ([ADR 0075](0075-dane-historyczne-do-demonstracji.md)):
  - działa tylko na świeżej bazie (odmawia przy przejazdach, paragonach i klientach z prefiksem `+48100`);
  - okno to pełne doby przed dniem danych startowych, więc historia kończy się w dniu przygotowania bazy;
  - położenia hulajnóg zostają z danych startowych.
- **Konta operatorów** (ADR 0084):
  - powstają przez zaproszenia; link aktywacji jest ważny 72 h, a hasło i TOTP ustawia osoba z linku;
  - seed przyjmuje listę operatorów z nazwą roli;
  - Redaktor to rola z migracji 0011 (`is_system = false`), pozostałe trzy z migracji 0002.
- **Seed z grafikami i szablonami** pisze do SeaweedFS (`pnpm infra:up`). Polecenie CLI ma listę dokumentów prawnych wewnątrz `cli/seed.ts`.
- **Broker MQTT** ([ADR 0078](0078-uwierzytelnianie-i-acl-brokera-mqtt.md)): `pnpm infra:mqtt-users` zakłada konta hulajnóg z numerów we wszystkich bazach klastra i z 1..`SIM_FLEET_SIZE`.
- **Symulator** trzyma stan w pliku (`SIM_STATE_FILE`, `SIM_CONTROL_FILE`), a położenia startowe liczy z tego samego pliku miejsc co seed. Konfiguracja `simulator-load` używa osobnych plików.
- **CORS poza produkcją** ([ADR 0079](0079-limity-zadan-i-naglowki.md)) przepuszcza porty z `.claude/launch.json`.
- **Panel z buildu** ma adres API z chwili budowania (domyślnie `http://localhost:3001`).

## Rozważane opcje

1. **Instrukcja w README z ręcznymi krokami** (`db:with`, `db:migrate`, `db:seed`, `db:history`, `db:staff:create`).
   - Zalety: nic nowego w kodzie.
   - Wady: kilka miejsc na błąd w dniu obrony; brak kont Redaktora, Dyspozytora i Serwisanta pod własnymi nazwiskami i brak klienta z saldem bez SQL.
2. **Jedno polecenie w `packages/db` na tych samych funkcjach co testy** (`runMigrations`, `seedDatabase`, `generateHistory`, `checkHistory`, zaproszenia).
   - Zalety: powtarzalne, sprawdza blokady i spójność, zawsze daje świeże daty.
   - Wady: kod do utrzymania.
3. **Zrzut przygotowanej bazy w repozytorium** (`pg_dump`).
   - Zalety: najszybsze odtworzenie.
   - Wady: daty się starzeją (raporty „ostatnie 30 dni” puste po tygodniu); plik binarny z hashami tokenów zaproszeń w repozytorium; zrzut niezgodny z każdą nową migracją.

## Decyzja

Opcja 2: `pnpm demo:prepare` (`packages/db/src/cli/demo-prepare.ts`, logika w `packages/db/src/demo.ts`).

### Blokady

- **Tryb:** odmowa przy `NODE_ENV=production` (jak seed i generator, ADR 0084).
- **Nazwa bazy:** domyślnie `hulajnogi_demo` (`--database`). Nazwa musi kończyć się na `_demo` i różnić od bazy z `DATABASE_URL`, więc polecenie nie usunie bazy roboczej.
- **Istniejąca baza:** odmowa; `--force` usuwa ją (`DROP DATABASE … WITH (FORCE)`) i tworzy od nowa.

### Kroki

1. **Nowa baza i migracje** (`runMigrations`).
2. **Dane startowe** jak `pnpm db:seed`:
   - te same dokumenty prawne, grafiki i szablony (wspólny moduł `cli/seed-input.ts`);
   - flota 40 (`--fleet`);
   - bez przykładowych przejazdów, z przykładowymi zgłoszeniami.
3. **Generator historii:** 90 dób (`--days`), 200 przejazdów na dobę (`--rides-per-day`), ziarno 2026 (`--seed`), z kontrolą spójności. Błąd kontroli kończy polecenie kodem 1.
4. **Konta operatorów w czterech rolach** (adresy w domenie `demo.hulajnogi.local`):

   | Rola | Konto |
   |---|---|
   | Administrator | Katarzyna Wójcik |
   | Dyspozytor | Marta Wiśniewska |
   | Serwisant | Tomasz Nowak |
   | Redaktor | Joanna Lis |

   Każde konto dostaje link aktywacji z `PANEL_URL`, wypisany raz w terminalu. Hasło i TOTP autor ustawia raz w aplikacji uwierzytelniającej.
5. **Klient pokazowy:** Aleksandra Nowicka, `+48 199 000 001`.
   - Numer spoza zakresu komórkowego i spoza prefiksu generatora.
   - Zgody na obowiązujące wersje regulaminu i polityki prywatności, potwierdzenie wieku.
   - 50 zł w portfelu przez `sp_wallet_post` (korekta `GOODWILL`).
   - Logowanie kodem SMS z logu API (tryb deweloperski).
6. **Konta brokera:** `pnpm infra:mqtt-users`. Błąd (np. broker nie działa) nie przerywa polecenia; wypisuje polecenie do ponowienia.

### `--links`

Na istniejącej bazie `pnpm demo:prepare --links` daje nowe linki aktywacji dla kont demonstracyjnych, które jeszcze nie mają hasła. Konta aktywne zostają bez zmian, a niczego innego polecenie nie zmienia.

### Na obronie

Konfiguracje w `.claude/launch.json`, na portach, które CORS już zna:

| Konfiguracja | Port | Co uruchamia |
|---|---|---|
| `demo-api` | 3001 | API z buildu na `hulajnogi_demo` z MQTT i kolejką, z limitami żądań jak w produkcji (`429` po serii logowań da się pokazać) |
| `demo-simulator` | | symulator z flotą 40 i własnymi plikami stanu (`fleet-demo.json`, `control-demo.json`), bez mieszania z flotą roboczą |
| `demo-web` | 3002 | panel i strona z buildu (`next start`) |
| `demo-mobile-web` | 8082 | wersja web aplikacji |

Development build iOS łączy się z `mobile-metro`. Operatorzy logują się przed obroną w osobnych profilach przeglądarki, bo ciasteczko odświeżania panelu jest wspólne dla portów `localhost`. Kolejność i instrukcja są w `docs/obrona/scenariusz-demo.md`.

Bazę przygotowujemy dzień albo dwa przed obroną, bo historia kończy się w dniu przygotowania, a pulpit i raporty liczą okresy od dziś.

## Konsekwencje

Pozytywne:

- jedno polecenie daje powtarzalny stan z ziarnem 2026 i aktualnymi datami;
- każda rola ma własne konto, więc zmianę uprawnień na żywo pokazujemy na prawdziwej sesji Dyspozytora;
- baza robocza autora i baza pomiarowa zostają nietknięte; symulator demonstracyjny ma własny stan.

Negatywne i ryzyka:

- aktywacja czterech kont z TOTP to około 5 minut pracy autora po każdym `--force`;
- przygotowanie trwa kilka minut (generator i grafiki w SeaweedFS), więc nie robimy go w trakcie obrony;
- `demo-api` i `api` używają tego samego portu i konta MQTT `backend`, więc nie mogą działać naraz (jak `api-local`).

## Powiązane

[ADR 0075](0075-dane-historyczne-do-demonstracji.md), [ADR 0078](0078-uwierzytelnianie-i-acl-brokera-mqtt.md), [ADR 0079](0079-limity-zadan-i-naglowki.md), [ADR 0083](0083-infrastruktura-lokalna-i-rola-bazy.md), [ADR 0084](0084-konfiguracja-domyslnie-zamknieta.md); [plan iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md), pytanie 11 i krok 8; `docs/obrona/scenariusz-demo.md`.

# ADR 0083: Infrastruktura na pętli zwrotnej, sekrety z `.env` i rola bazy aplikacji

- **Status:** zaakceptowana
- **Data:** 2026-12-13

## Kontekst

Przegląd bezpieczeństwa ([`docs/obrona/bezpieczenstwo.md`](../obrona/bezpieczenstwo.md)):
- **S1 (wysokie):** `infra/docker-compose.yml` publikuje PostgreSQL, Mosquitto (1883 i 9001), SeaweedFS i OSRM na wszystkich interfejsach.
  - Hasło superużytkownika `hulajnogi` jest w repozytorium; tego samego konta używa API.
  - Klucz S3 z akcją `Admin` leży w `infra/seaweedfs/s3.json`.
  - Każdy w tej samej sieci (np. Wi-Fi na obronie) czyta i zmienia bazę, a jako superużytkownik może wykonać polecenie w kontenerze (`COPY … PROGRAM`). Pobierze też pliki z S3 z pominięciem podpisu HMAC.
- **S16 (średnie):** `audit_log` nie jest chroniony jak tabele tylko do dopisywania (`wallet_ledger`, `scooter_status_history`), a API działa jako superużytkownik. Po wstrzyknięciu SQL albo przejęciu konta bazy ślady da się usunąć.

Decyzja autora z 13 grudnia 2026: poprawiamy wszystkie ustalenia wysokie i średnie.

Sprawdzone 13 grudnia 2026:
- **Gotenberg** już publikuje port tylko na `127.0.0.1` ([ADR 0066](0066-silnik-dokumentow-gotenberg-i-zadania.md)).
- **Klienci infrastruktury:** API, symulator, CLI bazy, testy i narzędzia `tools/*` łączą się z usługami na `localhost`. Telefon i symulator iOS rozmawiają tylko z API ([zasada architektury](../arc42/04-strategia-rozwiazania.md)), więc żadna usługa infrastruktury nie musi być dostępna z sieci.
- **Polecenia DDL wykonywane przez API po migracjach:**
  - `sp_ensure_telemetry_partitions` tworzy i dołącza partycje telemetrii;
  - `sp_purge_telemetry` usuwa stare partycje;
  - pg-boss przy starcie tworzy schemat `pgboss` i swoje tabele, a przy nowych kolejkach partycje (wersja 12.38.2, opcje `createSchema` i `migrate`).

  Pozostałe zapytania API to DML, funkcje i procedury.
- **Próba na PostgreSQL 16.4 z repozytorium:**
  - rola bez prawa `CREATE` do bazy, ale właściciel schematu `pgboss`, tworzy w nim tabele;
  - `CREATE SCHEMA IF NOT EXISTS pgboss` kończy się dla niej błędem „permission denied for database”, mimo że schemat istnieje;
  - bez `CREATE` na `public` rola nie tworzy tam tabel.
- **Testy API i bazy:** tworzą bazę na test przez `DATABASE_URL` (superużytkownik), wykonują migracje i przekazują adres aplikacji. CI ma PostGIS w usłudze z hasłem `hulajnogi` (środowisko jednorazowe).

## Rozważane opcje

1. **Porty na `127.0.0.1` i zmiana haseł w repozytorium.** Zamyka sieć, ale API dalej działa jako superużytkownik, a nowe hasło w repozytorium jest tak samo jawne.
2. **Porty na `127.0.0.1`, sekrety tylko w `.env` generowane lokalnie, osobna rola aplikacji z najmniejszymi uprawnieniami i dziennik audytu tylko do dopisywania.** Więcej konfiguracji przy pierwszym uruchomieniu, którą przejmuje jedno polecenie.

## Decyzja

Opcja 2.

### Porty

Każdy port w `infra/docker-compose.yml` ma adres `127.0.0.1:`, a nasłuch WebSocket brokera na 9001 znika ([ADR 0078](0078-uwierzytelnianie-i-acl-brokera-mqtt.md)). API dostaje adres nasłuchu z `API_HOST` (domyślnie `127.0.0.1`, [ADR 0084](0084-konfiguracja-domyslnie-zamknieta.md)). Development build na prawdziwym telefonie wymaga świadomego `API_HOST=0.0.0.0`.

### Sekrety i pliki konfiguracji

- **`pnpm infra:secrets`** (skrypt `infra/scripts/secrets.mjs`, bez zależności) robi trzy rzeczy:
  - tworzy `.env` z `.env.example`, jeśli go nie ma;
  - uzupełnia tylko puste sekrety losowymi wartościami (`crypto.randomBytes`), a ustawionych nie zmienia: `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `MQTT_SECRET`, `JWT_SECRET`, `TOTP_ENCRYPTION_KEY`, `SITE_REVALIDATE_SECRET`;
  - generuje do `infra/.generated/` (poza repozytorium) pliki konfiguracji z `.env`.
- **SeaweedFS:** `seaweedfs/s3.json` z jedną tożsamością API z akcjami `Read`, `Write`, `List` i `Tagging` na zasobniku `hulajnogi`, bez `Admin`.
- **Mosquitto:** pliki haseł i ACL z ADR 0078; generator jest wspólny z `pnpm infra:mqtt-users`.
- **`pnpm infra:up`** woła `infra:secrets` przed `docker compose up`. Compose czyta hasła z `.env` (`${POSTGRES_PASSWORD:?}`), a brak wartości zatrzymuje start z komunikatem.
- **Repozytorium:** `infra/seaweedfs/s3.json` znika, a `.env.example` ma puste sekrety z opisem.
- **Istniejący wolumen bazy:** hasło superużytkownika w istniejącym klastrze się nie zmienia, bo `POSTGRES_PASSWORD` działa tylko przy pierwszym starcie. Gdy baza działa, `infra:secrets` ustawia hasła ról `hulajnogi` i `hulajnogi_app` z `.env` przez `docker compose exec postgres psql` (`ALTER ROLE … PASSWORD`). Wartość idzie przez standardowe wejście, nie w argumentach polecenia.
- **CI:** zostaje przy haśle `hulajnogi` w usłudze PostGIS, bo środowisko jest jednorazowe i niedostępne z zewnątrz.

### Rola bazy aplikacji

Migracja 0015 tworzy rolę i nadaje uprawnienia:

- **Rola:** `hulajnogi_app` z `LOGIN`, bez `SUPERUSER`, `CREATEDB`, `CREATEROLE` i `BYPASSRLS`. Tworzy ją blok `DO` tylko wtedy, gdy rola nie istnieje, bo role są wspólne dla klastra, a testy tworzą wiele baz. Hasło ustawia `infra:secrets`, nie migracja.
- **Uprawnienia:**
  - `USAGE` na schemacie `public` (bez `CREATE`);
  - `SELECT`, `INSERT`, `UPDATE`, `DELETE` na tabelach;
  - `USAGE`, `SELECT` na sekwencjach;
  - `EXECUTE` na funkcjach i procedurach.
- **Przyszłe obiekty:** `ALTER DEFAULT PRIVILEGES` właściciela migracji obejmuje obiekty tworzone przez kolejne migracje.
- **Tabele tylko do dopisywania:** na `audit_log`, `wallet_ledger` i `telemetry` rola ma tylko `SELECT` i `INSERT` (telemetrię usuwa procedura retencji). Na `scooter_status_history` rola ma tylko `SELECT`. Przedziały otwiera i zamyka (`UPDATE … SET valid_to`, migracja 0013) wyzwalacz na `scooters`, więc jego funkcja dostaje `SECURITY DEFINER`.
- **Procedury z DDL:** `sp_ensure_telemetry_partitions` i `sp_purge_telemetry` dostają `SECURITY DEFINER` z `SET search_path = public, pg_temp` (właściciel to rola migracji). `EXECUTE` jest odebrane `PUBLIC` i nadane `hulajnogi_app`. Tak samo powstaną przyszłe procedury odświeżające widoki zmaterializowane (ADR 0081).
- **pg-boss:**
  - schemat `pgboss` należy do `hulajnogi_app`; migracja zmienia właściciela schematu i obiektów pg-boss w istniejących bazach;
  - API tworzy `PgBoss` z `createSchema: false`;
  - pg-boss sam migruje swoje tabele w swoim schemacie, więc aktualizacja pg-boss nie wymaga migracji projektu.

### Połączenia

- **API:** łączy się przez `API_DATABASE_URL` (rola `hulajnogi_app`). Migracje, seed, generator historii, narzędzia `tools/*` i testy (przygotowanie danych) zostają przy `DATABASE_URL` właściciela.
- **Sprawdzenie przy starcie:** API pyta `current_setting('is_superuser')`.
  - Przy `NODE_ENV=production` rola superużytkownika zatrzymuje start.
  - W trybie deweloperskim w logu jest ostrzeżenie, a brak `API_DATABASE_URL` oznacza `DATABASE_URL` (zgodność z istniejącymi `.env`).
- **Testy API:** łączą aplikację jako właściciel z parametrem `options=-c role=hulajnogi_app`. Superużytkownik może przyjąć rolę bez hasła, więc testy działają na uprawnieniach aplikacji. Brakujące uprawnienie wyjdzie w CI jako błąd testu, a nie dopiero po wdrożeniu.

### Dziennik audytu tylko do dopisywania (S16)

- **Wyzwalacz:** `BEFORE UPDATE OR DELETE` na `audit_log` z `RAISE EXCEPTION 'AUDIT_LOG_APPEND_ONLY'` chroni także przed właścicielem, który nie wyłączy go świadomie. To ten sam wzorzec co `wallet_ledger` i `scooter_status_history`.
- **Retencja:** dziennik jej dziś nie ma. Przyszła retencja będzie procedurą `SECURITY DEFINER`, która wyłącza wyzwalacz tylko na czas usunięcia wpisów starszych niż okres przechowywania i sama zapisuje wpis o tym.

## Konsekwencje

Pozytywne:

- Z sieci widać tylko API, i to tylko przy świadomym `API_HOST`. Baza, broker, magazyn plików i OSRM są dostępne wyłącznie z komputera.
- Wstrzyknięcie SQL przez API nie wykona polecenia systemowego, nie zmieni schematu i nie usunie dziennika audytu ani księgi portfela.
- Testy pilnują uprawnień roli aplikacji, więc nowa tabela bez uprawnień nie przejdzie CI.

Negatywne i ryzyka:

- Pierwsze uruchomienie wymaga `pnpm infra:secrets` (woła je `infra:up`). README i scenariusz czystego klona w kroku 9 to sprawdzą.
- Bazy lokalne autora (`hulajnogi`, `hulajnogi_history`, `hulajnogi_load`) potrzebują migracji 0015 i ustawienia hasła roli. Opis jest w dzienniku przy wdrożeniu.
- Nowa procedura z DDL musi mieć `SECURITY DEFINER`. Bez tego test API z rolą aplikacji kończy się błędem uprawnień, co jest zamierzone.

## Powiązane

[ADR 0010](0010-postgresql-postgis-drizzle.md), [ADR 0024](0024-magazyn-plikow-seaweedfs.md), [ADR 0037](0037-pg-boss-konfiguracja-i-zadania.md), [ADR 0066](0066-silnik-dokumentow-gotenberg-i-zadania.md), [ADR 0078](0078-uwierzytelnianie-i-acl-brokera-mqtt.md), [ADR 0084](0084-konfiguracja-domyslnie-zamknieta.md); przegląd bezpieczeństwa S1, S16; [plan iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md).

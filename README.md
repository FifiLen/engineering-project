# System wypożyczania hulajnóg elektrycznych

Projekt inżynierski: aplikacja mobilna, panel operatora, backend i symulator floty w Rybniku. Dokumentacja: [`docs/`](docs/README.md) (architektura arc42, decyzje ADR, model danych, kontrakt MQTT, plan iteracji).

## Struktura

| Katalog | Zawartość |
|---|---|
| `apps/api` | Backend: NestJS 12 z Fastify, REST i dokumentacja OpenAPI |
| `apps/web` | Next.js: strona promocyjna i panel operatora (`/admin`) |
| `apps/mobile` | Aplikacja mobilna w Expo |
| `apps/simulator` | Symulator floty, klient MQTT |
| `packages/core` | Logika biznesowa bez frameworka: maszyna stanów przejazdu, reguły stref, uprawnienia, porty repozytoriów ([ADR 0025](docs/adr/0025-logika-biznesowa-packages-core.md)) |
| `packages/shared` | Schematy Zod kontraktu MQTT, formatowanie kwot |
| `packages/db` | Migracje SQL, schemat Drizzle, repozytoria (implementacje portów z core), dane startowe dla Rybnika |
| `infra/` | Docker Compose: PostGIS, Mosquitto, SeaweedFS (S3), OSRM (profil rowerowy i pieszy) |

## Wymagania

- Node 24 (`.nvmrc`; z nvm: `nvm install && nvm use`)
- pnpm 10 (`corepack enable` albo instalacja pnpm; wersję wskazuje `packageManager` w `package.json`)
- Docker Desktop, około 4 GB miejsca na dane tras OSRM (profil rowerowy i pieszy)

## Pierwsze uruchomienie

```bash
pnpm install
pnpm infra:up          # tworzy .env z sekretami; pierwsze uruchomienie pobiera wycinek OSM i przygotowuje trasy (kilka minut)
pnpm db:migrate        # schemat bazy i rola aplikacji hulajnogi_app
pnpm db:seed           # strefy Rybnika, cennik, flota, konta operatorów z linkami aktywacji
pnpm dev               # api :3001 (dokumentacja: /docs), web :3000, symulator
```

Aplikacja mobilna działa osobno: `pnpm --filter @hulajnogi/mobile dev`.

Plik `.env` czytają skrypty infrastruktury, API, symulator i polecenia bazy. Zmienne ustawione w powłoce mają pierwszeństwo przed plikiem.

### Sekrety, tryb i konta (ADR 0083, 0084)

- `pnpm infra:up` woła najpierw `pnpm infra:secrets`. Skrypt tworzy `.env` z `.env.example` i uzupełnia puste sekrety losowymi wartościami: hasła bazy, klucze S3, `MQTT_SECRET`, `JWT_SECRET`, `TOTP_ENCRYPTION_KEY`, `SITE_REVALIDATE_SECRET`. Ustawionych wartości nie zmienia. Konfigurację SeaweedFS zapisuje do `infra/.generated/` (poza repozytorium), a hasła ról bazy ustawia w działającym kontenerze. Potem `pnpm infra:mqtt-users` zakłada konta brokera MQTT: `backend`, `simulator`, `observer` i po jednym na hulajnogę (numer z tematu), z hasłami wyliczanymi z `MQTT_SECRET` i ACL, w którym hulajnoga publikuje tylko pod własnym numerem ([ADR 0078](docs/adr/0078-uwierzytelnianie-i-acl-brokera-mqtt.md)). Hulajnoga dodana w panelu połączy się z brokerem po ponownym `pnpm infra:mqtt-users`.
- Wszystkie usługi z Docker Compose słuchają tylko na `127.0.0.1`. API też (`API_HOST`). Development build na telefonie w tej samej sieci wymaga `API_HOST=0.0.0.0`, co wystawia API wszystkim w tej sieci.
- Bez `NODE_ENV` API, symulator i polecenia bazy działają jak w produkcji: wymagają sekretów i odrzucają atrapy. `.env.example` ma `NODE_ENV=development`. W tym trybie API wypisuje przy starcie listę wartości deweloperskich w użyciu.
- API łączy się z bazą rolą `hulajnogi_app` bez superużytkownika (`APP_DB_PASSWORD`). Migracje, seed i narzędzia używają `DATABASE_URL` właściciela schematu.
- `pnpm db:seed` zakłada konta operatorów bez hasła i wypisuje link aktywacji każdego nowego konta (`PANEL_URL`). Hasło i TOTP ustawia osoba, która otworzy link. Nowy link dla konta bez hasła: `pnpm db:staff:create --email <e-mail> --name "<imię i nazwisko>"`.
- Zmiana `TOTP_ENCRYPTION_KEY` wymaga przeszyfrowania sekretów TOTP: `pnpm db:totp:rekey` (domyślnie z klucza deweloperskiego).
- Inna baza tego samego klastra bez wpisywania hasła: `pnpm db:with <baza> <polecenie>`, np. `pnpm db:with hulajnogi_history pnpm db:migrate`.

### Zajęte porty

| Usługa | Port | Zmienne w `.env` |
|---|---|---|
| PostgreSQL | 5432 | `POSTGRES_PORT` i port w `DATABASE_URL` |
| OSRM | 5000 | `OSRM_PORT` i `OSRM_URL` (na macOS port 5000 zajmuje Odbiornik AirPlay) |
| OSRM pieszo | 5002 | `OSRM_FOOT_PORT` i `OSRM_FOOT_URL` (trasa do hulajnogi, [ADR 0048](docs/adr/0048-trasy-dla-klienta-z-osrm.md)) |
| Mosquitto | 1883 | konta i ACL (`pnpm infra:mqtt-users`), bez połączeń anonimowych |
| SeaweedFS (S3) | 8333 | `S3_ENDPOINT` |
| Next.js (web) | 3000 | zmienna powłoki `WEB_PORT`, np. `WEB_PORT=3002 pnpm dev` |
| API | 3001 | `API_PORT` |

Porty są dostępne tylko z komputera (`127.0.0.1`). Jeżeli inny projekt używa już portu 5432, ustaw `POSTGRES_PORT=5433` i ten sam port w `DATABASE_URL`, a potem uruchom `pnpm infra:up` ponownie.

## Sprawdzenie

```bash
curl http://localhost:3001/health
curl "http://localhost:3001/zones/lookup?lat=50.095541&lon=18.542034"
curl "http://localhost:3001/admin/scooters?facets=fleetStatus&pageSize=3"
```

Punkt na Rynku zwraca strefę parkowania `P-01`, strefę wolnej jazdy `S-01`, obszar działania i `"canPark": true`. Lista floty po uruchomieniu symulatora ma 40 hulajnóg online.

Panel operatora: `http://localhost:3000/admin` (mapa floty na żywo, flota, modele hulajnóg). Pierwsze logowanie: link aktywacji z `pnpm db:seed`, potem hasło i TOTP. Pełny scenariusz demo: [iteracja 1](docs/iteracje/iteracja-01-symulator-telemetria.md#scenariusz-demo).

### Symulator floty

Każda wirtualna hulajnoga ma własne połączenie MQTT i jeździ trasami rowerowymi z OSRM ([ADR 0034](docs/adr/0034-symulator-floty.md)). Ustawienia w `.env`: `SIM_FLEET_SIZE` (domyślnie 40, numery jak w danych startowych), `SIM_TELEMETRY_INTERVAL_MS` (5000), `SIM_RIDES_PER_HOUR` (przejazdy pokazowe, domyślnie 0), `SIM_KEEPALIVE_S` (keepalive połączenia, domyślnie 15 s). Hulajnoga łączy się z brokerem kontem o nazwie swojego numeru, a sterowanie kontem `simulator` (hasła z `MQTT_SECRET`). Od iteracji 3 hulajnoga odblokowana przez klienta sama jedzie trasą z OSRM do losowej strefy parkowania i tam czeka na blokadę ([ADR 0039](docs/adr/0039-symulator-w-trakcie-przejazdu.md)). Komendy po terminie `expiresAt` są odrzucane ([ADR 0038](docs/adr/0038-wygasanie-komend-mqtt.md)). Od iteracji 4 wirtualny klient czyta strefy z `GET /zones` (`SIM_API_URL`), jedzie do punktu wewnątrz losowej strefy parkowania, po zatrzymaniu w strefie zakazu prowadzi hulajnogę pieszo z powrotem i czeka na `release_stop`; `pnpm --filter @hulajnogi/simulator control goto <numer> <kod strefy | lat,lon>` wyznacza cel następnej trasy do demo ([ADR 0046](docs/adr/0046-symulator-a-strefy.md)). Stan hulajnóg zapisuje się w `apps/simulator/.state/fleet.json`; usunięcie pliku przywraca pozycje z danych startowych.

Awarie do demo: `pnpm --filter @hulajnogi/simulator control offline 0142` rozłącza hulajnogę (broker publikuje Last Will), `control silent 27` zostawia ją połączoną, ale bez potwierdzeń komend, `control online 0142 27` przywraca obie, a `control` bez argumentów wypisuje stan (plik `apps/simulator/.state/control.json`).

## Polecenia

| Polecenie | Działanie |
|---|---|
| `pnpm dev` | Wszystkie aplikacje w trybie deweloperskim |
| `pnpm lint`, `pnpm typecheck` | ESLint i kontrola typów w całym repozytorium |
| `pnpm test` | Testy; testy bazy i API wymagają `DATABASE_URL` i są bez niej pomijane |
| `pnpm build` | Build wszystkich pakietów |
| `pnpm infra:up`, `pnpm infra:down` | Start (z `infra:secrets`) i zatrzymanie kontenerów |
| `pnpm infra:secrets` | `.env` z sekretami, konfiguracja SeaweedFS w `infra/.generated/`, hasła ról bazy |
| `pnpm infra:mqtt-users` | Konta i ACL brokera MQTT w `infra/.generated/mosquitto/` z przeładowaniem brokera; po dodaniu hulajnogi w panelu |
| `pnpm db:migrate` | Migracje SQL z `packages/db/migrations` |
| `pnpm db:pull` | Regeneracja schematu Drizzle z bazy, po każdej nowej migracji ([ADR 0021](docs/adr/0021-migracje-sql-schemat-drizzle-z-bazy.md)) |
| `pnpm db:places [--force]` | Współrzędne miejsc z OpenStreetMap (Nominatim) do `packages/db/seed/rybnik-places.json`; sprawdź wypisane adresy |
| `pnpm db:seed` | Dane startowe i linki aktywacji nowych kont operatorów (nie działa przy `NODE_ENV=production`) |
| `pnpm db:staff:create --email … --name "…"` | Zaproszenie administratora albo nowy link dla konta bez hasła |
| `pnpm db:totp:rekey [--from <klucz>]` | Przeszyfrowanie sekretów TOTP po zmianie `TOTP_ENCRYPTION_KEY` |
| `pnpm db:with <baza> <polecenie>` | Polecenie z `DATABASE_URL` wskazującym inną bazę klastra |

## Testy

```bash
pnpm test
```

Testy bazy tworzą tymczasową bazę, wykonują na niej migracje i usuwają ją na końcu. Bazę wskazuje `DATABASE_URL` z `.env` albo ze zmiennej środowiskowej. Ten sam przebieg (lint, typy, migracje, testy, build) wykonuje CI w GitHub Actions na kontenerze `postgis/postgis:16-3.4` (`.github/workflows/ci.yml`).

# 7. Widok wdrożenia

## 7.1. Środowisko deweloperskie

Docker Compose uruchamia: PostgreSQL z PostGIS, Mosquitto, SeaweedFS (magazyn zgodny z S3), OSRM (wycinek województwa śląskiego z Geofabrik), od iteracji 7 Gotenberg. Backend, aplikacja webowa i symulator działają lokalnie w trybie deweloperskim. Aplikacja mobilna działa w Expo na telefonie lub emulatorze.

Od iteracji 9 ([ADR 0083](../adr/0083-infrastruktura-lokalna-i-rola-bazy.md), [ADR 0084](../adr/0084-konfiguracja-domyslnie-zamknieta.md)):
- każdy port kontenera i API (`API_HOST`) słucha tylko na `127.0.0.1`, a broker nie ma nasłuchu WebSocket 9001; development build na telefonie w sieci wymaga świadomego `API_HOST=0.0.0.0`;
- sekrety są tylko w `.env` poza repozytorium: `pnpm infra:secrets` (woła je `pnpm infra:up`) uzupełnia puste wartości losowymi, zapisuje tożsamość API dla SeaweedFS bez akcji `Admin` do `infra/.generated/` i ustawia hasła ról bazy w działającym kontenerze;
- API łączy się z bazą rolą `hulajnogi_app` bez superużytkownika, a migracje, seed i narzędzia rolą właściciela schematu; w produkcji superużytkownik zatrzymuje start API;
- bez `NODE_ENV` API i polecenia bazy działają jak w produkcji: brak sekretu, wartość deweloperska, atrapa albo `SMS_PROVIDER=log` zatrzymują start.

Broker MQTT ([ADR 0078](../adr/0078-uwierzytelnianie-i-acl-brokera-mqtt.md)):
- Mosquitto nie przyjmuje połączeń anonimowych. Konta: `backend` (API), `simulator` (sterowanie symulatorem), `observer` (narzędzia pomiarowe, tylko odczyt) i jedno na każdą hulajnogę o nazwie równej numerowi z tematu. Identyfikator klienta to nazwa konta (`use_username_as_clientid`).
- ACL: hulajnoga publikuje tylko `scooters/{własny numer}/telemetry|status|ack` i czyta tylko `scooters/{własny numer}/cmd`; `simulator/#` należy do backendu i symulatora.
- Hasła są wyliczane z `MQTT_SECRET` (HMAC-SHA256) jedną funkcją z `@hulajnogi/shared/mqtt-auth`. `pnpm infra:mqtt-users` (woła je `pnpm infra:up`) zapisuje plik haseł `$7$` (PBKDF2-SHA512) i ACL do `infra/.generated/mosquitto/`: hulajnogi ze wszystkich baz klastra oraz 1..`SIM_FLEET_SIZE`. Kontener kopiuje pliki do `/mosquitto/auth` z prawami `0600` przy starcie i przy przeładowaniu (SIGHUP), bez restartu brokera.
- Nowa hulajnoga dodana w panelu łączy się po ponownym `pnpm infra:mqtt-users`. TLS i certyfikaty urządzeń są kierunkiem rozwoju (ADR 0078, opcja 4).

Gotenberg ([ADR 0066](../adr/0066-silnik-dokumentow-gotenberg-i-zadania.md)):
- obraz budowany z `infra/gotenberg/Dockerfile` na `gotenberg/gotenberg:9.5.1` (przypięty skrótem `sha256`) z czcionką Inter 4.1 (`infra/gotenberg/fonts/inter/`); pierwszy `pnpm infra:up` buduje warstwę czcionek;
- port tylko na pętli zwrotnej: `127.0.0.1:${GOTENBERG_PORT:-3010}` → 3000 w kontenerze, bo API w środowisku deweloperskim działa poza Compose (`GOTENBERG_URL=http://localhost:3010`);
- `mem_limit` 1536 MB, limit żądania 30 s, healthcheck `/health`; zmienne blokują pobieranie i wysyłanie czegokolwiek przez silnik (`API_DISABLE_DOWNLOAD_FROM`, `WEBHOOK_DISABLE`, blokada adresów prywatnych i publicznych, Chromium bez JavaScriptu) i trasy przetwarzania PDF;
- API wybiera silnik zmienną `DOCUMENT_RENDERER`: `gotenberg` (domyślnie) albo `fake` (stały PDF w testach API; w produkcji zatrzymuje start). Stan silnika podaje operatorowi `GET /admin/health` (`documents: up|down`); publiczny `GET /health` od iteracji 9 zwraca tylko `{ status }` z pamięci ([ADR 0079](../adr/0079-limity-zadan-i-naglowki.md)).

Od iteracji 8 nie ma nowego kontenera. Raporty PDF idą przez tego samego Gotenberga (Chromium), a XLSX i CSV zapisuje proces API (ExcelJS 4.4.0, zależność `apps/api`). Dane do raportów daje generator `pnpm db:history` na osobnej, świeżej bazie w tym samym kontenerze PostgreSQL (np. `hulajnogi_history`), bo generator odmawia na bazie z przejazdami ([ADR 0075](../adr/0075-dane-historyczne-do-demonstracji.md)); `.claude/launch.json` ma do niej API `api-history` (3005) i panel `web-reports` (3007).

SMS-y w tym środowisku nie są wysyłane, kod trafia do logów backendu.

## 7.2. Środowisko demonstracyjne

```mermaid
flowchart TB
    subgraph VPS["Serwer VPS (Docker Compose)"]
        C["Caddy<br/>HTTPS"]
        API["Backend API"]
        WEB["Next.js"]
        SIM["Symulator"]
        DB[("PostgreSQL + PostGIS")]
        MQ["Mosquitto"]
        FS[("SeaweedFS (S3)")]
        OSRM["OSRM"]
        GOT["Gotenberg"]
    end
    Internet --> C
    C --> API
    C --> WEB
    API --> DB
    API --> MQ
    SIM --> MQ
    API --> FS
    API --> OSRM
    SIM --> OSRM
    API --> GOT
    API --> WEB
```

W środowisku demonstracyjnym Gotenberg jest tylko w sieci wewnętrznej Compose (bez portu na zewnątrz), a API woła `POST /api/revalidate` strony po adresie wewnętrznym (`SITE_REVALIDATE_URL`); strona czyta API po `API_INTERNAL_URL`.

## 7.3. Ciągła integracja

GitHub Actions dla każdej zmiany: lint, sprawdzenie typów, testy jednostkowe i integracyjne (Testcontainers), budowanie obrazów. Wdrożenie na VPS ręcznie lub po oznaczeniu wersji.

# ADR 0084: Konfiguracja domyślnie zamknięta i konta startowe

- **Status:** zaakceptowana
- **Data:** 2026-12-13

## Kontekst

Przegląd bezpieczeństwa ([`docs/obrona/bezpieczenstwo.md`](../obrona/bezpieczenstwo.md)) ma trzy ustalenia o konfiguracji i kontach startowych.

**S3 (wysokie):** bez `NODE_ENV` API startuje jako `development`.
- Wtedy podpisuje tokeny kluczem z repozytorium (`DEV_JWT_SECRET`), szyfruje TOTP stałym kluczem (`Buffer.alloc(32, 7)`) i przyjmuje webhooki atrapy podpisane jawnym sekretem.
- Nasłuchuje na `0.0.0.0`.
- Lokalny `.env` autora ma puste `JWT_SECRET` i `TOTP_ENCRYPTION_KEY`, więc tak działa także na obronie.

**S4 (wysokie):** seed tworzy trzech operatorów (Administrator, Dyspozytor, Serwisant).
- Wszyscy mają hasło `SEED_ADMIN_PASSWORD`, domyślnie `zmien-mnie`. To 10 znaków przy minimum 12.
- Kod TOTP zakłada pierwsza osoba, która zna hasło (`TOTP_SETUP`).
- Seed nie sprawdza `NODE_ENV`.

**S13 (średnie):** jedyna bramka SMS to `LoggingSmsGateway`, która zapisuje numer i kod w logu. Atrapa push też działa przy `NODE_ENV=production`. Inaczej jest przy płatnościach, plikach i dokumentach, gdzie atrapa w produkcji zatrzymuje start.

Decyzja autora z 13 grudnia 2026: poprawiamy wszystkie ustalenia wysokie i średnie.

Sprawdzone 13 grudnia 2026:
- **API:** `apps/api/src/config.ts` ma `NODE_ENV` domyślnie `development`. Wartości deweloperskie (`DEV_JWT_SECRET`, `DEV_TOTP_KEY`, `DEV_S3_KEYS`, `FAKE_WEBHOOK_SECRET`) zastępują puste zmienne w każdym trybie poza `production`. `main.ts` nasłuchuje na `0.0.0.0`.
- **Polecenia deweloperskie** (`nest start --watch`, konfiguracje `.claude/launch.json`) nie ustawiają `NODE_ENV`. Wartość pochodzi z `.env` albo z wartości domyślnej. Vitest ustawia `NODE_ENV=test`.
- **CLI i narzędzia:** `tools/load`, `tools/a11y` i generator historii odmawiają przy `NODE_ENV=production`. Seed i `db:staff:create` tego nie sprawdzają.
- **Zaproszenia:** `pnpm db:staff:create` tworzy konto przez zaproszenie: link aktywacji w terminalu, hasło i TOTP ustawia osoba z linkiem ([ADR 0035](0035-sesje-tokeny-i-straznik-uprawnien.md)).

## Rozważane opcje

1. **Ostrzeżenie w logu przy kluczach deweloperskich, bez zmian domyślnych.** Najmniej pracy, ale jedna brakująca zmienna przy wdrożeniu dalej otwiera system.
2. **Tryb domyślnie produkcyjny:** wartości deweloperskie tylko przy jawnym `NODE_ENV=development` albo `test`. Do tego odmowa startu przy atrapach i znanych sekretach w produkcji oraz konta startowe przez zaproszenia.

## Decyzja

Opcja 2.

### Tryb i sekrety

- **Tryb domyślny:** `NODE_ENV` domyślnie `production` w API, symulatorze i CLI bazy. `.env.example` ma jawne `NODE_ENV=development`, a `pnpm infra:secrets` ([ADR 0083](0083-infrastruktura-lokalna-i-rola-bazy.md)) wpisuje tę wartość do nowego `.env`.
- **Wartości deweloperskie** (klucz JWT, klucz TOTP, klucze S3, sekret webhooka atrapy) obowiązują tylko przy `development` i `test`. W każdym innym trybie brak zmiennej zatrzymuje start.
- **Odmowa startu w produkcji:**
  - sekret równy wartości deweloperskiej albo przykładowi z `.env.example`;
  - `JWT_SECRET` równy `TOTP_ENCRYPTION_KEY`;
  - `SMS_PROVIDER=log` albo `PUSH_PROVIDER=fake`;
  - rola bazy z `SUPERUSER` (ADR 0083);
  - brak `MQTT_SECRET` ([ADR 0078](0078-uwierzytelnianie-i-acl-brokera-mqtt.md)).
- **Ostrzeżenie w logu przy starcie:** w trybie deweloperskim API wypisuje (`warn`) listę wartości deweloperskich w użyciu, np. „JWT_SECRET: klucz deweloperski z repozytorium”. `infra:secrets` wypełnia puste sekrety w `.env` autora, więc na obronie lista jest pusta.

### Adres nasłuchu

`API_HOST` jest domyślnie `127.0.0.1`. Telefon w sieci lokalnej (development build na urządzeniu) wymaga `API_HOST=0.0.0.0`, opisanego w README razem z ryzykiem.

### Bramki SMS i push (S13)

- **SMS:** `SMS_PROVIDER` z jedną wartością `log` (dzisiejsza bramka). Produkcja nie wystartuje, dopóki projekt nie ma prawdziwej bramki SMS. To jawne ograniczenie zamiast cichego logowania kodów.
- **Kod SMS w logu:** tylko przy `development` i `LOG_LEVEL` co najmniej `info`, jak dziś.
- **Push:** `PUSH_PROVIDER=fake` w produkcji zatrzymuje start, tak jak atrapy płatności, plików i dokumentów.

### Konta startowe (S4)

- **Zaproszenia zamiast haseł:** seed tworzy operatorów deweloperskich przez zaproszenia, tą samą ścieżką co `db:staff:create`. Wypisuje link aktywacji każdego konta raz w terminalu (`PANEL_URL`). Hasło i TOTP ustawia osoba, która otworzy link, więc nie ma wspólnego hasła ani TOTP zakładanego przez pierwszą osobę.
- **Zmienne:** `SEED_ADMIN_PASSWORD` znika. `SEED_ADMIN_EMAIL` zostaje.
- **Istniejące konta:** seed nie zmienia ich hasła ani TOTP (jak dziś nie nadpisuje danych).
- **Produkcja:** seed, `db:staff:create` i generator historii odmawiają przy `NODE_ENV=production`.
- **Wymagania hasła:** sprawdza je ta sama reguła z core (`ensurePasswordAcceptable`) przy aktywacji zaproszenia.
- **Testy i narzędzia:** nie potrzebują haseł, bo zakładają sesje w bazie (`staffToken`, `tools/load`, `tools/a11y`).
- **Konta demonstracyjne** z TOTP (scenariusz obrony) tworzy `pnpm demo:prepare` (ADR 0082, pisany przed scenariuszem w kroku 8 [planu iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md)).

Bazy autora z kontami z hasłem `zmien-mnie`: przed obroną zmiana hasła i włączony TOTP na każdym koncie, a w bazie demonstracyjnej konta powstają od nowa.

## Konsekwencje

Pozytywne:

- Zapomniana zmienna w produkcji kończy się błędem startu, a nie systemem z kluczem z repozytorium.
- Kod SMS w logu i atrapy nie trafią do produkcji przez przypadek.
- Kont startowych nie da się przejąć znajomością hasła z repozytorium.

Negatywne i ryzyka:

- Uruchomienie bez `.env` (np. `node dist/main.js` w nowym środowisku) wymaga `NODE_ENV=development` albo kompletu sekretów. Komunikat błędu mówi, której zmiennej brakuje.
- Produkcja wymaga prawdziwej bramki SMS. To uczciwy opis stanu projektu, opisany w pracy jako kierunek rozwoju.
- Pierwsze logowanie do panelu po `pnpm db:seed` wymaga otwarcia linku z terminala. README opisuje ten krok.

## Powiązane

[ADR 0035](0035-sesje-tokeny-i-straznik-uprawnien.md), [ADR 0050](0050-integracja-stripe.md), [ADR 0057](0057-pliki-zdjecia.md), [ADR 0058](0058-powiadomienia-push-z-szablonow.md), [ADR 0066](0066-silnik-dokumentow-gotenberg-i-zadania.md), [ADR 0078](0078-uwierzytelnianie-i-acl-brokera-mqtt.md), [ADR 0083](0083-infrastruktura-lokalna-i-rola-bazy.md); przegląd bezpieczeństwa S3, S4, S13; [plan iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md).

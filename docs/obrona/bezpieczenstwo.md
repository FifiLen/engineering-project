# Przegląd bezpieczeństwa

Krok 4 [planu iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md), zakres z pytania 4. Przegląd z 27 listopada 2026, na commicie `b6bdb8f`. Na tym etapie spisujemy tylko ustalenia, bez poprawek: o poprawkach decyduje autor według D1.

**Metoda.**
- **Model zagrożeń:** STRIDE na pięciu granicach zaufania.
- **Lista kontrolna:** OWASP Top 10:2025, czyli aktualna edycja, sprawdzona na [top10.owasp.org](https://top10.owasp.org/2025/0x00_2025-Introduction/) 27 listopada 2026.
- **Przegląd kodu** w czterech obszarach:
  - kontrola dostępu;
  - uwierzytelnianie i kryptografia;
  - wstrzyknięcia, pliki i sytuacje wyjątkowe;
  - konfiguracja, łańcuch dostaw i logi.
- **Sprawdzenia automatyczne i doświadczenia:**
  - spis wszystkich 330 tras z deklaracją dostępu ([załącznik](bezpieczenstwo-trasy.md));
  - `pnpm audit`;
  - `docker ps`, `lsof` i `curl` na działającym API i panelu;
  - próba SSRF na lokalnym Gotenbergu;
  - zapis formuły w XLSX przez ExcelJS;
  - testy jednostkowe silnika dokumentów, parsera Markdown i list.
- **Bez skanerów spoza npm** (pytanie 4).

**Wagi** (D1):
- **krytyczna i wysoka:** poprawka w tej iteracji;
- **średnia:** decyduje autor;
- **niska:** opis w [arc42 §11](../arc42/11-ryzyka-i-dlug-techniczny.md).

Projekt działa lokalnie, ale oceniamy go tak, jakby był wdrożony, i zaznaczamy, kiedy ryzyko dotyczy tylko wdrożenia.

## Wynik w skrócie

| Waga | Liczba | Ustalenia |
|---|---|---|
| Krytyczna | 0 | |
| Wysoka | 5 | S1–S5 |
| Średnia | 11 | S6–S16 |
| Niska | 13 | S17–S29 |

**Mocne strony:**
- **Kontrola dostępu:**
  - każda z 330 tras ma deklarację dostępu, a strażnik działa domyślnie na odmowę;
  - tokeny klienta i operatora są rozdzielone;
  - w żadnym punkcie klienta nie ma IDOR;
  - maskowanie danych klienta działa w REST i w eksportach.
- **Wstrzyknięcia:**
  - SQL tylko z parametrów i białych list;
  - szablony DOCX z blokadą surowego XML;
  - Markdown bez HTML;
  - Gotenberg bez dostępu do sieci;
  - XLSX zapisuje formuły jako tekst.
- **Hasła i sekrety:**
  - argon2id;
  - TOTP szyfrowany AES-256-GCM;
  - tokeny odświeżające z rotacją i wykrywaniem ponownego użycia;
  - porównania podpisów w stałym czasie;
  - blokady startu w produkcji dla atrap.

**Słabe strony:**
- infrastruktura i broker MQTT otwarte w sieci lokalnej z poświadczeniami z repozytorium;
- domyślnie otwarta konfiguracja API;
- konta operatorów z danych startowych;
- wyścig w licznikach prób logowania.

## Granice zaufania i STRIDE

| Granica | Kto po drugiej stronie | S (podszycie) | T (zmiana danych) | R (wyparcie) | I (ujawnienie) | D (odmowa usługi) | E (podniesienie uprawnień) |
|---|---|---|---|---|---|---|---|
| G1. Aplikacja klienta ↔ API | dowolny internauta, klient | kod SMS: S5, S6 | Zod na każdym wejściu (bez ustaleń) | dziennik zdarzeń przejazdu | położenie zajętej hulajnogi S9, token w `localStorage` wersji web S27 | brak limitów S6 | tokeny rozdzielone (bez ustaleń) |
| G2. Panel w przeglądarce ↔ API | operator, obca strona w przeglądarce operatora | hasło startowe S4, wyścig blokady S5, CORS i CSRF w trybie deweloperskim S17 | clickjacking S7 | brak wpisów o nieudanym logowaniu S15, modyfikowalny dziennik S16 | `rentals.changed` S11, wpływ strefy S10, portfel S24, dziennik S25 | blokada konta przez obcego S6 | `staff.manage` S12, sesja i Socket.IO po unieważnieniu S8 |
| G3. Hulajnoga ↔ broker MQTT ↔ API | urządzenie, każdy klient sieci | anonimowy broker S2, potwierdzenie z cudzego tematu S21 | fałszywa telemetria S2, czas urządzenia S21 | brak tożsamości urządzenia S2 | odczyt wszystkich tematów S2 | przejęcie `MQTT_CLIENT_ID` backendu S2 | komenda `unlock` z pominięciem API S2 |
| G4. Operator płatności ↔ API (webhook) | Stripe, atrapa | podpis i tolerancja czasu (bez ustaleń) | stan z obiektu u operatora, nie z treści (bez ustaleń) | `payment_webhook_events` z licznikiem dostarczeń | sekret atrapy znany w trybie deweloperskim S3 | idempotencja i kolejka (bez ustaleń) | |
| G5. API ↔ usługi wewnętrzne i sieć lokalna | PostgreSQL, SeaweedFS, Gotenberg, OSRM, Photon | znane hasło bazy i klucz S3 S1, klucz JWT deweloperski S3 | superużytkownik bazy S1, S16 | | pliki z pominięciem podpisu przez S3 S1, kody i tokeny w logach S13, S14 | `/health` z zapytaniem do bazy i Gotenberga S6, S18 | `COPY … PROGRAM` superużytkownika S1 |

## Lista kontrolna OWASP Top 10:2025

| Kategoria | Ocena | Ustalenia | Co sprawdziliśmy bez ustaleń |
|---|---|---|---|
| A01 Broken Access Control | częściowo | S8, S9, S10, S11, S12, S24, S25 | 330 z 330 tras z deklaracją (`apps/api/src/auth/auth.guard.ts:46-51`); własność rekordu we wszystkich punktach klienta (przejazd `rentals.service.ts:434-438`, płatność `payments.service.ts:312-316`, zgłoszenie `tickets.repository.ts:345-371`, wydruk `packages/core/src/documents/prints.ts:193-211`); pokoje Socket.IO nadaje serwer (`fleet.gateway.ts:74-85`); podpisane adresy plików (`files.service.ts:143-170`); maskowanie bez `users.read` w przejazdach, płatnościach, zgłoszeniach, pulpicie, wydrukach i eksportach (`common/list-masking.ts:9-24`) |
| A02 Security Misconfiguration | słabo | S1, S2, S3, S6, S7, S17, S18, S28 | Gotenberg tylko na `127.0.0.1` bez sieci (`infra/docker-compose.yml:102-119`); błąd 500 bez stosu (`common/http-exception.filter.ts:202-205`); limity treści żądań (`files.controller.ts:38`); CORS w produkcji z listy (`bootstrap.ts:42`); brak map źródłowych panelu |
| A03 Software Supply Chain Failures | dobrze | S19, S20 | `minimumReleaseAge: 4320` i `onlyBuiltDependencies` (`pnpm-workspace.yaml:7-17`); lockfile z sumami `integrity`, bez zależności z git; `--frozen-lockfile` w CI; Gotenberg przypięty do skrótu obrazu; `pnpm audit`: 0 krytycznych i wysokich |
| A04 Cryptographic Failures | dobrze | S3, S26 | argon2id (m=19 MiB, t=2, `auth/crypto/secrets.ts:34-37`); AES-256-GCM dla TOTP (`secrets.ts:9-31`); JWT ze stałym nagłówkiem HS256 bez `alg=none` (`auth/crypto/jwt.ts:19-48`); HMAC kodów SMS, plików i webhooków z `timingSafeEqual`; tokeny 256-bitowe ze skrótem SHA-256 w bazie (`packages/db/src/tokens.ts`); brak `Math.random` w kodzie bezpieczeństwa |
| A05 Injection | dobrze | S23 (do potwierdzenia) | `sql.raw` tylko ze stałymi (`packages/db/src/admin/list-query.ts:38`); pola, operatory i sortowanie list z definicji zasobu (`packages/shared/src/admin/list.ts:139-205`); DOCX bez `{@…}` i zmiany ograniczników (`docx-engine.ts:36-50,121-136`, test `documents-engine.test.ts:168-200`); `escapeHtml` w HTML raportów i naklejek (`reports/chart-svg.ts`, `report-html.ts`); brak `dangerouslySetInnerHTML`; `isAllowedHref` w obu klientach |
| A06 Insecure Design | częściowo | S5, S12 | Spójność pilnowana w bazie (Q1, Q2 z [pomiarów](pomiary/README.md)); idempotencja komend, webhooków i powiadomień; reguły biznesowe w `packages/core` z testami |
| A07 Authentication Failures | słabo | S4, S5, S6, S8, S27 | kod SMS z `randomInt`, 5 min, 5 prób, odpowiedź bez wyliczania numerów (`customer-auth.service.ts:85-93`); stały czas dla nieistniejącego operatora (`staff-auth.service.ts:42,65`); ochrona przed powtórką TOTP (`staff-login.ts:102-104`); zaproszenie jednorazowe na 72 h; ciasteczko `hj_staff_refresh` z `HttpOnly`, `SameSite=Strict`, `Path=/admin/auth`, `Secure` w produkcji (`staff-auth.controller.ts:98-104`); token panelu tylko w pamięci (`apps/web/lib/api.ts:24-34`) |
| A08 Software or Data Integrity Failures | dobrze | S21, S22 | podpis webhooka przed zapisem (`webhook-signature.ts:16-39`, `stripe-payment-provider.ts:232-238`); stan płatności zawsze od operatora (`payments.service.ts:758-774`); typ pliku po sygnaturze, bez SVG (`packages/core/src/files/files.ts:32-48`); ochrona DOCX przed bombą ZIP i makrami (`docx-package.ts`) |
| A09 Security Logging & Alerting Failures | słabo | S13, S14, S15, S16, S29 | dziennik audytu w transakcji zmiany dla ról, operatorów, sesji, blokad i eksportów; maskowanie pól `password`, `secret`, `token` i `hash` w dzienniku (`packages/core/src/audit/audit.ts:24`); brak logowania `Authorization`, haseł i treści żądań |
| A10 Mishandling of Exceptional Conditions | dobrze | | globalny filtr `@Catch()` z białą listą kodów domeny (`packages/db/src/repositories/errors.ts`); `.catch` w obsłudze MQTT i kolejki telemetrii; ponowienia pg-boss; strażnik działa domyślnie na odmowę; SSRF: wszystkie adresy `fetch` z konfiguracji, Chromium i LibreOffice w Gotenbergu bez sieci (sprawdzone doświadczeniem) |

## Ustalenia

### Wysokie

**S1. Usługi infrastruktury na wszystkich interfejsach z poświadczeniami z repozytorium**
- **Kategoria:** A02; STRIDE S, T, I, D, E; granica G5.
- **Waga:** wysoka lokalnie (każdy w tej samej sieci, np. Wi-Fi na obronie), krytyczna po wdrożeniu.
- **Miejsce:**
  - `infra/docker-compose.yml` publikuje porty bez adresu:
    - PostgreSQL: `:11`;
    - Mosquitto 1883 i 9001: `:23-24`;
    - SeaweedFS 8333: `:36`;
    - OSRM: `:72`, `:93`.
  - `docker ps` pokazuje `0.0.0.0:5433`, `0.0.0.0:8333` i `0.0.0.0:1883`.
  - Hasło superużytkownika `hulajnogi` jest w `docker-compose.yml:7-8`; z tego samego konta korzysta API.
  - Klucz S3 z akcją `Admin` jest w `infra/seaweedfs/s3.json:5-6`.
- **Scenariusz:**
  - osoba w tej samej sieci łączy się z bazą znanym hasłem: czyta i zmienia dane klientów, a jako superużytkownik może wykonać polecenie w kontenerze przez `COPY … PROGRAM`;
  - przez S3 pobiera zdjęcia, paragony i eksporty „Moje dane” z pominięciem podpisu HMAC.
- **Rekomendacja:**
  - przed każdym portem `127.0.0.1:`, jak przy Gotenbergu; MQTT na sieć tylko dla telefonu i tylko z uwierzytelnianiem (S2);
  - rola aplikacji bez `SUPERUSER`;
  - hasło bazy i klucz S3 z `.env`.

**S2. Anonimowy broker MQTT bez ACL**
- **Kategoria:** A02, A07; STRIDE S, T, I, D, E; granica G3.
- **Waga:** wysoka. Backend ufa każdej wiadomości na temacie hulajnogi, a broker jest osiągalny z sieci (S1).
- **Miejsce:**
  - `infra/mosquitto/mosquitto.conf:7-20` (`allow_anonymous true`, brak `acl_file`, nasłuch websocket na 9001);
  - stały `MQTT_CLIENT_ID=hulajnogi-api` (`apps/api/src/config.ts:24`).
- **Scenariusz:**
  - fałszywa telemetria, stan albo potwierdzenie komendy jako dowolna hulajnoga;
  - `unlock` wysłany wprost do hulajnogi, z pominięciem API;
  - polecenia `simulator/control`;
  - połączenie z identyfikatorem klienta backendu rozłącza API i przejmuje jego sesję.
- **Rekomendacja:** ADR 0078 według pytania 6:
  - konta i ACL `%u`;
  - hasła hulajnóg z HMAC numeru;
  - konto backendu z przypiętym identyfikatorem klienta;
  - wyłączony port 9001, jeśli nie jest używany.

**S3. Konfiguracja domyślnie otwarta: bez `NODE_ENV` API startuje jako development ze znanymi sekretami**
- **Kategoria:** A02, A04; STRIDE S, E; granice G2, G4, G5.
- **Waga:** wysoka. Wystarczy zapomnieć jedną zmienną przy wdrożeniu, żeby można było podrobić token administratora. Na obronie API działa właśnie w tym trybie, na `0.0.0.0`.
- **Miejsce:**
  - `apps/api/src/config.ts:12` (`NODE_ENV` domyślnie `development`);
  - `config.ts:111-114` (`DEV_JWT_SECRET`, `DEV_TOTP_KEY = Buffer.alloc(32, 7)`, klucze S3 w kodzie);
  - `config.ts:60` (sekret webhooka atrapy);
  - `apps/api/src/main.ts:19` (`host: '0.0.0.0'`);
  - lokalny `.env` ma puste `JWT_SECRET` i `TOTP_ENCRYPTION_KEY`, więc działają klucze deweloperskie.
- **Scenariusz:** ktoś z sieci zna identyfikator operatora (np. z bazy z S1) i podpisuje kluczem z repozytorium token `typ: staff`. Wchodzi do panelu przez API, łącznie z `/admin/simulator/*`. Podrabia też webhooki atrapy, czyli doładowania bez płatności.
- **Rekomendacja:**
  - wartości deweloperskie tylko przy jawnym `NODE_ENV=development|test`, a domyślnie `production`;
  - odmowa startu, gdy sekret jest równy deweloperskiemu;
  - ostrzeżenie w logu przy kluczach deweloperskich;
  - losowe `JWT_SECRET` i `TOTP_ENCRYPTION_KEY` w `.env` autora;
  - API domyślnie na `127.0.0.1`, a `API_HOST` ustawiany świadomie dla telefonu.

**S4. Konta operatorów z danych startowych: wspólne słabe hasło i TOTP zakładany przez pierwszą osobę, która się zaloguje**
- **Kategoria:** A07; STRIDE S, E; granica G2.
- **Waga:** wysoka. Kto pierwszy zna hasło, ten trwale przejmuje konto Administratora, a prawowity operator traci dostęp.
- **Miejsce:**
  - `packages/db/src/cli/seed.ts:65` i `:75-82`: `SEED_ADMIN_PASSWORD` domyślnie `zmien-mnie`, to samo hasło dla administratora, dyspozytora i serwisanta; to 10 znaków wobec minimum 12 z `packages/core/src/accounts/staff-login.ts:11`;
  - `apps/api/src/auth/staff-auth.service.ts:205-217`: `TOTP_SETUP` zwraca nowy sekret każdemu, kto zna hasło;
  - seed nie sprawdza `NODE_ENV`.
- **Scenariusz:** po `pnpm db:seed` osoba w sieci loguje się jako `admin@hulajnogi.local` hasłem startowym i ustawia własny TOTP. Ma rolę Administrator.
- **Rekomendacja:**
  - seed bez hasła zastępczego: wymagana zmienna albo hasło losowane i wypisane raz; ewentualnie konta przez zaproszenie jak w `db:staff:create`;
  - `ensurePasswordAcceptable` w seedzie;
  - odmowa w produkcji;
  - przed obroną TOTP aktywny na wszystkich kontach startowych.

**S5. Limity prób do obejścia równoległymi żądaniami**
- **Kategoria:** A07, A06; STRIDE S; granice G1, G2.
- **Waga:** wysoka. Limit 5 prób na kod SMS i blokada operatora po 5 próbach to główna ochrona przed zgadywaniem (Q9 z [pomiarów](pomiary/README.md) sprawdza tylko próby po kolei).
- **Miejsce:**
  - **kod SMS:** `apps/api/src/auth/customer-auth.service.ts:99-104`: odczyt `attempts`, ocena kodu i osobny `countAttempt`; `packages/db/src/repositories/otp.repository.ts:48-53`: atomowe jest tylko `+1`, bez warunku `attempts < 5`;
  - **operator:** `staff-auth.service.ts:64-70` i `packages/db/src/repositories/staff.repository.ts:116-118` (`recordFailedLogin` zapisuje wartość wyliczoną z wcześniej odczytanego rekordu);
  - **powtórka TOTP:** `staff-auth.service.ts:88`, `staff.repository.ts:120-124` (bez warunku `totp_last_step < krok`).
- **Scenariusz:**
  - Napastnik wysyła setki równoległych `POST /auth/otp/verify` z różnymi kodami.
  - Wszystkie żądania, które odczytają licznik przed zapisem, są oceniane jak pierwsza próba, więc w jednym oknie sprawdza wiele kodów zamiast 5. Przy 5 kodach na godzinę na numer szansa przejęcia konta rośnie z pomijalnej do mierzalnej. Skalę trzeba potwierdzić testem, mechanizm wynika z kodu.
  - U operatora tak samo zgaduje się hasło, a po jego wycieku kod TOTP. Dwa równoległe żądania z tym samym kodem otwierają dwie sesje.
- **Rekomendacja:**
  - `UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1 AND attempts < 5 AND consumed_at IS NULL AND expires_at > now() RETURNING attempts` przed porównaniem kodu;
  - `failed_logins = failed_logins + 1` z blokadą liczoną w SQL;
  - `recordLogin … WHERE totp_last_step IS NULL OR totp_last_step < $krok`;
  - test równoległy w e2e i pomiar w `tools/load` (wariant Q9).

### Średnie

| ID | Ustalenie | Kategoria, STRIDE | Miejsce | Rekomendacja |
|---|---|---|---|---|
| S6 | **Brak limitów żądań na adres i limitu ogólnego.** Wysyłka SMS na dowolne numery E.164 (koszt i „SMS pumping” po podłączeniu bramki). Zalew logowania operatora, gdzie każde żądanie liczy argon2 z 19 MiB pamięci. Powtarzalne blokowanie konta dowolnego operatora na 15 min. Wyliczanie adresów operatorów, bo `ACCOUNT_LOCKED` dostaje tylko istniejące konto. `GET /health` przy każdym wywołaniu pyta bazę i Gotenberga. Wyścig `issuedSince`/`create` omija 60 s przerwy między kodami. | A02, A07; D, S, I; G1, G2 | brak `@fastify/rate-limit` w `apps/api`; `packages/core/src/accounts/otp.ts:17-51`; `staff-login.ts:36-43,62-68`; `health.controller.ts:22-24`; `customer-auth.service.ts:78-86` | ADR 0079 według pytania 7; `trustProxy` za serwerem pośredniczącym; jednakowa odpowiedź przy blokadzie i opóźnienie zamiast twardej blokady; lista dozwolonych prefiksów krajów dla SMS |
| S7 | **Brak nagłówków bezpieczeństwa, panel można osadzić w ramce.** API nie wysyła CSP, `Referrer-Policy`, CORP ani HSTS (`nosniff` tylko na plikach). Next.js nie ma `headers()`, a `curl /admin` pokazuje `X-Powered-By: Next.js` bez `X-Frame-Options`. Obca strona może osadzić `/admin` w niewidocznej ramce, a zalogowany operator kliknie „Zablokuj klienta” albo „Zwrot” (clickjacking). | A02; T, I; G2 | `apps/api/src/bootstrap.ts:21-54`; `apps/web/next.config.ts:10-18` | ADR 0079: CSP z `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `poweredByHeader: false`; na `/files` i `/media` `Content-Security-Policy: default-src 'none'; sandbox` |
| S8 | **Sesja operatora i połączenie Socket.IO nie są sprawdzane ponownie.** Wylogowanie i „Unieważnij sesje” zostawiają token dostępu ważny jeszcze 15 min. Gniazdo sprawdza token tylko przy połączeniu, więc działa po `exp`, po dezaktywacji i po odebraniu roli, potencjalnie godzinami. ADR 0035 zapowiada, że dezaktywacja odcina od razu. W API nie ma żadnego `disconnectSockets`. | A07, A01; S, E, I; G2 | `apps/api/src/auth/auth.guard.ts:58-68`; `packages/core/src/accounts/sessions.ts:10`; `apps/api/src/realtime/fleet.gateway.ts:68-90,119-127` | ADR 0080 według pytania 5; przy unieważnieniu, dezaktywacji i zmianie ról `disconnectSockets` w pokoju `staff:{id}`, zegar rozłączenia przy `exp`, sprawdzenie `active` przy połączeniu; to samo dla `user:{id}` przy blokadzie klienta |
| S9 | **Klient widzi bieżące położenie hulajnogi w cudzym przejeździe.** `GET /scooters/by-number/:number` zwraca `lat`/`lon` także przy `IN_USE` i `RESERVED`. Numery są kolejne, a limitu nie ma, więc da się śledzić przejazd osoby, której numer hulajnogi widać na naklejce. W innych miejscach projekt świadomie ukrywa położenie (`walkRoute`, `GET /public/scooters/{number}`). | A01; I; G1 | `apps/api/src/rentals/rentals.service.ts:183-203`; `rentals.controller.ts:40-44` | `lat`/`lon = null`, gdy hulajnoga nie jest wolna ani zarezerwowana przez pytającego; limit zapytań; test e2e „B nie widzi położenia przejazdu A” |
| S10 | **Imię i nazwisko klienta w analizie wpływu strefy bez `users.read`.** Serwisant (rola domyślna z `zones.read`, bez `users.read`) wysyła wielokąt całego miasta i dostaje listę trwających przejazdów z imieniem i nazwiskiem oraz numerem hulajnogi. Mapa floty daje do tego położenie. | A01; I; G2 | `packages/db/migrations/0006_zones.sql:187-203` (`fn_zone_change_impact`); `apps/api/src/zones/admin-zones.service.ts:61-83`; `GET /admin/zones/:id`, `POST /admin/zones/impact` | `userName: null` bez `users.read` (`withoutCustomerData`), jak w przejazdach; test z rolą Serwisant |
| S11 | **Zdarzenie `rentals.changed` z imieniem, nazwiskiem i telefonem klienta bez maskowania.** REST maskuje, a Socket.IO wysyła pełny wiersz do pokoju `rentals`. W rolach domyślnych `rentals.read` zawsze idzie w parze z `users.read`, więc problem pojawia się przy roli niestandardowej. | A01; I; G2 | `apps/api/src/rentals/rentals.service.ts:1106-1111`; `fleet.gateway.ts:139-141`; `packages/db/src/repositories/rentals.repository.ts:47-48` | wersja bez `userName`/`userPhone` albo osobny pokój dla `users.read`; `asyncapi-realtime.yaml` i test bramki |
| S12 | **Eskalacja przez `staff.manage`.** Zaproszenie i zmiana ról przyjmują dowolną rolę, także Administratora, bez porównania z uprawnieniami zlecającego. „Kierownik” z `staff.manage` zaprasza swój drugi adres z rolą Administrator, a link aktywacji wraca w odpowiedzi. Bez skutków w rolach domyślnych, ale macierz uprawnień wprost pozwala na takie role. | A01, A06; E; G2 | `apps/api/src/access/staff.service.ts:62-72,120-133` | reguła w core: nadawane uprawnienia muszą być podzbiorem uprawnień zlecającego (albo przydział ról wymaga `roles.manage`); test i zapis w ADR |
| S13 | **Kod SMS w logu i atrapa push dozwolone w produkcji.** Jedyna bramka SMS to `LoggingSmsGateway`, który zapisuje numer i kod, bez blokady startu (w odróżnieniu od płatności, plików i dokumentów). Każdy z dostępem do logów zaloguje się jako dowolny klient. | A09, A02; I, S; G1, G5 | `apps/api/src/auth/auth.module.ts:27-28`; `sms.gateway.ts:48-52`; `notifications/fake-push-gateway.ts:38`; `config.ts:81` | `SMS_PROVIDER` z odmową startu przy `log` w produkcji; to samo dla `PUSH_PROVIDER=fake` |
| S14 | **Tokeny w adresach i wartości z błędów bazy w logu.** Fastify loguje `url` każdego żądania, a w nim token zaproszenia (`/admin/auth/invitations/:token`, ważny 72 h, pozwala ustawić hasło operatora) i `?exp&sig` plików. Filtr loguje cały nieznany wyjątek, a błąd `pg` zawiera wartości, np. `Key (phone)=(+48…)`. `MqttService` loguje `MQTT_URL`, który po S2 będzie zawierał hasło. | A09; I; G5 | `bootstrap.ts:28`; `staff-auth.controller.ts:81-94`; `common/http-exception.filter.ts:202`; `mqtt/mqtt.service.ts:37` | serializer `req` w pino z redakcją; token zaproszenia w treści `POST`; w logu błędu bez `detail`; `MQTT_URL` bez części `user:pass` |
| S15 | **Brak wpisów o zdarzeniach bezpieczeństwa i brak alertów.** W dzienniku nie ma nieudanego logowania hasłem i TOTP, blokady konta, ponownego użycia tokenu odświeżającego (sygnału kradzieży), wylogowania operatora ani odmów 401 i 403. Przy `LOG_LEVEL=warn` znikają nawet logi żądań. | A09; R; G1, G2 | `staff-auth.service.ts:68-69,90-91,128`; `customer-auth.service.ts:126`; `auth.guard.ts:50-67` | wpisy `staff.sign_in_failed`, `staff.locked`, `session.reuse_detected`, `staff.signed_out`; `warn` przy 403 z uprawnieniem; próg 401 i 403 na minutę jako kafelek „Wymaga uwagi” na pulpicie |
| S16 | **Dziennik audytu można zmieniać, a API działa jako superużytkownik.** `audit_log` nie ma ochrony „tylko do dopisywania”, którą mają `wallet_ledger` i `scooter_status_history`. Po SQL injection albo przejęciu konta bazy ślady da się usunąć. | A09; R, T; G5 | `packages/db/migrations/0001_init.sql:375` | wyzwalacz `BEFORE UPDATE OR DELETE` z `RAISE` (retencja przez procedurę); rola aplikacji z `INSERT` i `SELECT` na `audit_log` (razem z S1) |

### Niskie (do arc42 §11, chyba że autor zdecyduje inaczej)

| ID | Ustalenie | Kategoria | Miejsce | Rekomendacja |
|---|---|---|---|---|
| S17 | W trybie deweloperskim CORS przyjmuje każdy `http://localhost:*` z poświadczeniami, a Socket.IO każde pochodzenie. `POST /admin/auth/refresh` nie sprawdza `Origin`, więc strona z innego portu localhost może odczytać token operatora (`SameSite=Strict` nie rozróżnia portów). W produkcji obowiązuje lista `CORS_ORIGINS`. | A02, A07 | `bootstrap.ts:42,45`; `fleet.gateway.ts:57`; `staff-auth.controller.ts:52-72` | sprawdzanie `Origin` na `refresh` i `logout`; w dev jawna lista portów; ta sama lista w gatewayu |
| S18 | Swagger UI i `/docs-json` są publiczne także w produkcji, a `/health` podaje wersję PostGIS i stan silnika dokumentów. | A02 | `bootstrap.ts:52`; `health.controller.ts:22-24` | `/docs` tylko poza produkcją; publicznie samo `{status}` |
| S19 | Obrazy kontenerów i CI nie są przypięte do skrótu: `eclipse-mosquitto:2` i `postgis/postgis:16-3.4` to ruchome tagi (także w CI). Seaweed, curl i OSRM mają tag bez skrótu, a dane OSM idą bez sumy kontrolnej. Akcje CI są przypięte do tagów, brakuje bloku `permissions`, Dependabota i `pnpm audit` w CI. | A03 | `infra/docker-compose.yml:5,21,31,44,52`; `.github/workflows/ci.yml:21,40-45` | D6: wersje ze `@sha256:`; `permissions: contents: read`; akcje po SHA; `dependabot.yml` z `cooldown` zgodnym z regułą 3 dni; `pnpm audit --audit-level high` w CI |
| S20 | `pnpm audit`: 4 średnie, żadna nieosiągalna w działaniu systemu (tabela niżej). | A03 | lockfile | D6: `pnpm.overrides` po testach albo opis nieosiągalności |
| S21 | Potwierdzenie komendy MQTT szuka komendy po `commandId` bez porównania z hulajnogą z tematu, a czas potwierdzenia i odczytów buforowanych przyjmuje z urządzenia bez ograniczenia w przeszłość. Po wprowadzeniu ACL (S2) to ostatnia luka w wiązaniu tożsamości; ogranicza ją losowy `commandId`. | A08 | `apps/api/src/fleet/commands.service.ts:67-70,146-156`; `rentals.service.ts:489-501`; `packages/core/src/telemetry/telemetry.ts:46-53` | numer z tematu w `handleAck` i odrzucenie cudzej komendy; ograniczenie `ts` |
| S22 | Zdjęcia parkowania i zgłoszeń nie mają usuwanych metadanych na serwerze (EXIF z GPS przy wysyłce z pominięciem aplikacji). Funkcja `stripImageMetadata` istnieje, ale działa tylko dla mediów. | A08 (prywatność) | `apps/api/src/files/files.service.ts:91-104` | `stripImageMetadata` dla wszystkich celów zdjęć |
| S23 | Do potwierdzenia: formuła w CSV przy separatorze listy „,” (Excel en-US), bo `protectFormula` sprawdza tylko pierwszy znak pola, a pole z przecinkiem nie jest cytowane. XLSX nie ma tego problemu. | A05 | `packages/core/src/reports/list-export.ts:59-61,133-138` | cytowanie każdego pola tekstowego albo opis „CSV dla polskich ustawień regionalnych” |
| S24 | `GET /admin/users/:id/wallet` z `payments.read` zwraca imię i telefon klienta w metodach płatności bez `users.read`. To samo zwracają korekta i wypłata. | A01 | `apps/api/src/payments/admin-payments.service.ts:143-160,245,287` | maskowanie `withoutCustomerData` |
| S25 | Dziennik audytu (`audit.read`) pokazuje dane klienta z `data.changes` bez `users.read`. To może być decyzja projektowa, ale nie jest opisana. | A01 | `apps/api/src/access/access.controllers.ts:222-246`; `users.service.ts:43-46` | zapis w ADR („`audit.read` obejmuje dane osobowe”) albo maskowanie wpisów o klientach |
| S26 | Klucze HMAC kodów SMS i adresów plików powstają z `JWT_SECRET` przez sklejenie napisów. Rotacja jednego klucza unieważnia też pozostałe. | A04 | `auth.module.ts:26`; `files.service.ts:61` | HKDF z etykietami albo osobne zmienne |
| S27 | W wersji web aplikacji token odświeżający klienta (30 dni) leży w `localStorage`; natywnie jest w SecureStore. | A07 | `apps/mobile/src/lib/storage.ts:11-21` | opis, że wersja web służy do podglądu, nie do użytku |
| S28 | Do 300 znaków odpowiedzi Gotenberga trafia do `details.detail` w odpowiedzi API (widzi to tylko operator). | A02 | `apps/api/src/documents/renderers.ts:21-22,88-90` | szczegóły tylko w logu |
| S29 | `redactSecrets` w dzienniku audytu maskuje tylko klucze pierwszego poziomu. Szyfrogram TOTP nie wiąże `staff.id` jako AAD. | A09, A04 | `packages/core/src/audit/audit.ts:24,44-45`; `auth/crypto/secrets.ts:17-21` | maskowanie rekurencyjne; AAD z identyfikatora |

### `pnpm audit` (27 listopada 2026)

0 krytycznych, 0 wysokich, 4 średnie, 0 niskich.

| Pakiet | Ścieżka | Runtime / dev | Poprawiona wersja | Osiągalność |
|---|---|---|---|---|
| esbuild 0.18.20 (GHSA-67mh-4wv8-2f99) | `packages/db > drizzle-kit > @esbuild-kit/core-utils` | dev | ≥ 0.25.0 | dotyczy serwera deweloperskiego esbuild, którego projekt nie uruchamia |
| uuid 8.3.2 (GHSA-w5hq-g745-h8pq) | `apps/api > exceljs 4.4.0` | runtime | ≥ 11.1.1 | ExcelJS używa tylko `v4` bez `buf`, więc luka nieosiągalna; nadpisanie wersji trzeba sprawdzić testami (ExcelJS to CJS) |
| glob 13.0.6 (GHSA-3g3m-2fjr-6pw4) | `apps/mobile > expo > @expo/cli` | narzędzie budowania | ≥ 14.0.2 | wejście lokalne, poza paczką aplikacji |
| minimatch 10.2.6 (GHSA-g3hv-75wg-m249) | `eslint` | dev | ≥ 11.0.1 | wzorce pochodzą z repozytorium |

## Uwagi

- Ciasteczko sesji panelu nazywa się `hj_staff_refresh` (`packages/shared/src/auth.ts:169`). `CLAUDE.md` i wcześniejsze opisy używają nazwy `admin_refresh`.
- Brakuje testu, który sprawdza deklarację dostępu na każdej trasie statycznie. Skrypt użyty w przeglądzie (drzewo składni TypeScript) może stać się testem API.
- Administrator widzi link zaproszenia, więc może sam aktywować konto zaproszonej osoby. Do czasu wysyłki e-maili tak jest zaprojektowane (ADR 0035), ale warto o tym powiedzieć na obronie.

## Propozycja poprawek (do decyzji autora, D1)

| Grupa | Ustalenia | ADR | Uwagi |
|---|---|---|---|
| Infrastruktura na pętli zwrotnej, sekrety z `.env`, rola aplikacji bez superużytkownika | S1, S16 | nowy ADR (infrastruktura lokalna) | rola aplikacji wymaga migracji z uprawnieniami |
| Broker MQTT z kontami i ACL | S2, S21 | 0078 | według pytania 6 |
| Konfiguracja domyślnie zamknięta, API na `127.0.0.1` | S3, S13 | nowy ADR albo część 0079 | blokady startu dla SMS i push |
| Konta startowe | S4 | bez ADR (zmiana seedu) | przed demo, razem z ADR 0082 |
| Atomowe limity prób | S5 | bez ADR (poprawka reguły) | test równoległy i wariant pomiaru Q9 |
| Limity żądań i nagłówki | S6, S7, S17, S18 | 0079 | według pytania 7 |
| Sesja operatora i Socket.IO | S8 | 0080 | według pytania 5 |
| Maskowanie i położenie | S9, S10, S11, S24 | bez ADR (zgodne z ADR 0068, 0073, 0076) | testy z rolą bez `users.read` |
| Przydział ról | S12 | nowy ADR do ADR 0035 | reguła w core |
| Logi i dziennik bezpieczeństwa | S14, S15, S29 | nowy ADR albo część 0080 | |

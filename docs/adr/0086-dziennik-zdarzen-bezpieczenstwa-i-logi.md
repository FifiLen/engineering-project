# ADR 0086: Zdarzenia bezpieczeństwa w dzienniku audytu i redakcja logów

- **Status:** zaakceptowana
- **Data:** 2026-12-13

## Kontekst

Przegląd bezpieczeństwa ([`docs/obrona/bezpieczenstwo.md`](../obrona/bezpieczenstwo.md)):
- **S14 (średnie):** tokeny w adresach i wartości z błędów bazy trafiają do logu.
  - Fastify loguje `url` każdego żądania, a w nim token zaproszenia (`GET /admin/auth/invitations/:token`). Token jest ważny 72 h i pozwala ustawić hasło operatora.
  - W adresach są też `?exp&sig` podpisanych plików.
  - Filtr wyjątków loguje cały nieznany błąd, a błąd `pg` zawiera wartości, np. `Key (phone)=(+48…)`.
  - `MqttService` loguje `MQTT_URL`, który po [ADR 0078](0078-uwierzytelnianie-i-acl-brokera-mqtt.md) mógłby zawierać hasło.
- **S15 (średnie):** dziennik audytu nie ma zdarzeń bezpieczeństwa: nieudanego logowania hasłem i TOTP, blokady konta, ponownego użycia tokenu odświeżającego (sygnału kradzieży), wylogowania operatora ani odmów 401 i 403. Przy `LOG_LEVEL=warn` znikają nawet logi żądań, a pulpit niczego nie sygnalizuje.
- **S29 (niskie):** `redactSecrets` maskuje tylko klucze pierwszego poziomu `data`. Szyfrogram TOTP nie wiąże identyfikatora operatora jako danych uwierzytelnionych (AAD), więc da się go przenieść na inne konto.

Decyzja autora z 13 grudnia 2026: poprawiamy wszystkie średnie, a S29 razem z nimi, bo to ten sam mechanizm.

Sprawdzone 13 grudnia 2026:
- **Dziennik audytu:** `audit_log` ma `actor` (`STAFF` albo `SYSTEM`, migracja 0008) i `staff_id` wymagany tylko dla `STAFF`. Wpisy powstają w transakcji zmiany przez `AuditScope`, a wpisy systemu przez `AuditScope.system`.
- **Zaproszenie:**
  - link ma postać `{PANEL_URL}/admin/aktywacja?token=…` (`staff.service.ts:213`);
  - panel czyta zaproszenie przez `GET /admin/auth/invitations/:token`;
  - przyjmuje je `POST /admin/auth/invitations/:token/accept`.
- **Logi:** logger Fastify (pino) zapisuje `req.url` i `res.statusCode` na poziomie `info`.
- **Pulpit:** katalog kafelków ([ADR 0076](0076-domkniecie-macierzy-operacji.md), makieta `33-panel-pulpit`) pokazuje rolę tylko kafelki z dozwolonymi uprawnieniami.

## Rozważane opcje

Zdarzenia bezpieczeństwa:

1. **Tylko log aplikacji (`warn`).** Prosty, ale ginie przy rotacji logów, nie ma go w panelu ani w raportach, a operator nic nie widzi.
2. **Wpisy w dzienniku audytu dla zdarzeń o niskiej częstości i log `warn` dla odmów 403.** Zdarzenia logowania i sesji są rzadkie i ważne, więc trafiają do dziennika z listą, filtrami i eksportem ([ADR 0073](0073-eksport-list-do-xlsx-i-csv.md)). Odmowy 403 mogą być częste (np. panel z nieaktualnym menu), więc idą do logu.

Token zaproszenia:

1. **Redakcja ścieżki w serializerze logu.** Token zostaje w adresie, a więc w historii przeglądarki i w nagłówku `Referer`.
2. **Token poza adresem żądania.** Panel czyta token z fragmentu adresu (`#token=…`), którego przeglądarka nie wysyła do serwera, i przekazuje go w treści `POST`.

## Decyzja

Opcja 2 w obu przypadkach.

### Zdarzenia w dzienniku audytu

| Akcja | Kiedy | Aktor | Dane |
|---|---|---|---|
| `staff.sign_in_failed` | błędne hasło albo kod TOTP | `SYSTEM` | `staffId` (jeśli konto istnieje), etap `password`/`totp`, licznik prób, adres IP |
| `staff.locked` | blokada po 5 próbach | `SYSTEM` | `staffId`, `lockedUntil`, adres IP |
| `staff.signed_out` | wylogowanie | `STAFF` | `sessionId` |
| `staff.session_extended` | przedłużenie sesji z okna ([ADR 0080](0080-sesja-operatora-przy-kazdym-zadaniu.md)) | `STAFF` | stara i nowa sesja |
| `session.reuse_detected` | ponowne użycie unieważnionego tokenu odświeżającego (operator albo klient) | `SYSTEM` | rodzaj konta, identyfikator, `familyId`, adres IP |
| `customer.otp_exhausted` | piąta błędna próba kodu SMS | `SYSTEM` | `userId` (jeśli konto istnieje), ostatnie 3 cyfry numeru, adres IP |

- **Zapis po odmowie:** wpisy o nieudanych próbach powstają w osobnej transakcji, bo odpowiedzią jest błąd, a nie zmiana danych.
- **Nieistniejące konto:** wpis nie zawiera adresu e-mail ani numeru. Dziennik nie wylicza kont, a zawiera tylko ślad prób na adres IP.
- **Odmowy 401 i 403:** log `warn` z identyfikatorem operatora, wymaganym uprawnieniem i trasą, bez treści żądania.
- **Kafelek pulpitu:** „Zdarzenia bezpieczeństwa” (uprawnienie `audit.read`) liczy wpisy z tabeli wyżej z ostatnich 24 h i prowadzi do dziennika audytu z filtrem tych akcji. Pojawia się w grupie „Wymaga uwagi”, gdy liczba przekroczy próg (domyślnie 20, w definicji kafelka).

### Redakcja logów (S14)

- **Serializer żądania (pino):** zapisuje metodę, trasę z parametrami w postaci wzorca (`/files/:id`) i kod odpowiedzi. Nie zapisuje adresu z zapytaniem ani nagłówków `authorization` i `cookie`.
- **Zaproszenie:**
  - link ma postać `/admin/aktywacja#token=…`;
  - API dostaje `POST /admin/auth/invitations/inspect` i `POST /admin/auth/invitations/accept` z tokenem w treści;
  - stare trasy z tokenem w ścieżce znikają;
  - zmiana trafia do `openapi.json`.
- **Błędy bazy:** filtr wyjątków loguje błąd `pg` tylko z `code`, `constraint`, `table` i `routine`, bez `detail`, `where` i parametrów. Odpowiedź dla klienta się nie zmienia.
- **Adres MQTT:** `MqttService` loguje adres brokera bez części `user:pass`. Po ADR 0078 hasło i tak jest w osobnej zmiennej.

### Dziennik i szyfrogram TOTP (S29)

- **Maskowanie:** `redactSecrets` w `packages/core/src/audit/audit.ts` działa rekurencyjnie na obiektach i tablicach, z tą samą listą kluczy (`password`, `token`, `secret`, `code`…).
- **AAD w szyfrogramie TOTP:**
  - nowy format `v2:` szyfruje AES-256-GCM z AAD = `staff:{id}`;
  - odczyt przyjmuje stary format bez prefiksu i przy następnym udanym logowaniu zapisuje sekret w `v2`;
  - po migracji wszystkich kont stary format można usunąć w kolejnej wersji, czego dziennik nie wymaga.

## Konsekwencje

Pozytywne:

- Próby przejęcia konta i kradzież tokenu odświeżającego zostawiają ślad w panelu, z filtrami i eksportem. Kafelek na pulpicie zwraca na nie uwagę.
- Log aplikacji nie zawiera tokenów, podpisów plików ani danych osobowych z błędów bazy.

Negatywne i ryzyka:

- Zalew nieudanych logowań to zalew wpisów w dzienniku. Ogranicza go limit na adres ([ADR 0079](0079-limity-zadan-i-naglowki.md)): najwyżej 10 wpisów na minutę z jednego adresu.
- Zmiana tras zaproszenia wymaga zmiany panelu i linków. Stare linki z terminala przestaną działać, ale zaproszenie można ponowić.
- Log bez adresu z zapytaniem utrudnia debugowanie filtrów list. Na poziomie `debug` serializer może dopisać zapytanie bez parametrów `sig` i `token`.

## Powiązane

[ADR 0028](0028-uzytkownicy-role-uprawnienia.md), [ADR 0035](0035-sesje-tokeny-i-straznik-uprawnien.md), [ADR 0057](0057-pliki-zdjecia.md), [ADR 0076](0076-domkniecie-macierzy-operacji.md), [ADR 0078](0078-uwierzytelnianie-i-acl-brokera-mqtt.md), [ADR 0079](0079-limity-zadan-i-naglowki.md), [ADR 0080](0080-sesja-operatora-przy-kazdym-zadaniu.md); przegląd bezpieczeństwa S14, S15, S29; [plan iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md).

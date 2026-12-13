# ADR 0079: Limity żądań i nagłówki bezpieczeństwa

- **Status:** zaakceptowana
- **Data:** 2026-12-13

## Kontekst

Przegląd bezpieczeństwa ([`docs/obrona/bezpieczenstwo.md`](../obrona/bezpieczenstwo.md)):
- **S6 (średnie):** API nie ma limitów na adres.
  - **SMS:** wysyłka kodów na dowolne numery to koszt po podłączeniu bramki i „SMS pumping”.
  - **Logowanie operatora:** każde żądanie liczy argon2 z 19 MiB pamięci.
  - **Blokada konta:** każdy może zablokować konto dowolnego operatora na 15 min.
  - **Wyliczanie kont:** `ACCOUNT_LOCKED` zdradza, że adres istnieje.
  - **`GET /health`:** pyta bazę i Gotenberga przy każdym wywołaniu.
- **S7 (średnie):** API i Next.js nie wysyłają nagłówków bezpieczeństwa.
  - Panel można osadzić w ramce obcej strony (clickjacking „Zablokuj klienta”, „Zwrot”).
  - Next.js zdradza się nagłówkiem `X-Powered-By`.
- **S17 (niskie):** w trybie deweloperskim CORS przyjmuje każdy `http://localhost:*` z poświadczeniami, a `POST /admin/auth/refresh` nie sprawdza `Origin`.
- **S18 (niskie):** Swagger UI jest publiczny w produkcji, a `/health` podaje wersję PostGIS.

Odpowiedź autora na pytanie 7 planu iteracji 9 (27 listopada 2026):
- `@fastify/rate-limit` z pamięcią w instancji;
- 10 żądań na minutę na adres dla logowania, kodów SMS i odświeżenia;
- 600 na minutę dla reszty;
- `429 RATE_LIMITED` z `Retry-After`;
- nagłówki w API, CSP w panelu i na stronie;
- wersja web aplikacji bez CSP.

Decyzja z 13 grudnia 2026: poprawiamy S6, S7 i razem z nimi S17 i S18.

Sprawdzone 13 grudnia 2026:
- **`@fastify/rate-limit`:** wersja 11.3.0 z 20 listopada 2026 (starsza niż 3 dni), `fastify ^5` w zależnościach deweloperskich. API ma Fastify 5.12.7 przez `@nestjs/platform-fastify`. Pamięć w instancji to `toad-cache` z biblioteki, bez Redisa.
- **Pomiar Q6** ([ADR 0077](0077-metoda-testow-wydajnosci.md)): 50 klientów z jednego adresu (`127.0.0.1`), 245 żądań/s, czyli około 14 700 na minutę z jednego adresu i około 5 żądań/s na użytkownika. Limit liczony tylko po adresie zatrzymałby pomiar i każdą sieć za wspólnym adresem (NAT operatora komórkowego).
- **Punkty logowania:**
  - klient: `POST /auth/otp`, `/auth/otp/verify`, `/auth/refresh`, `/auth/logout`;
  - operator: `POST /admin/auth/login`, `/totp`, `/refresh`, `/logout`, `/invitations/…`.

  Webhook płatności to `POST /payments/webhooks/stripe`.
- **Panel:**
  - łączy się z API (`NEXT_PUBLIC_API_URL`), z Socket.IO przez `websocket`;
  - pobiera kafelki i styl mapy z `https://tiles.openfreemap.org`;
  - uruchamia wątek MapLibre z `public/`.

  Strona (grupa `(marketing)`) jest odświeżana co 5 min i na żądanie (ISR, [ADR 0065](0065-strona-promocyjna-z-tresci.md)).
- **Next.js:** dokumentacja CSP z jednorazowym `nonce` wymaga renderowania dynamicznego każdej strony, czego ISR strony nie dopuszcza. Bez `nonce` skrypty startowe App Routera wymagają `'unsafe-inline'`.

## Rozważane opcje

Klucz limitu:

1. **Tylko adres IP** (rekomendacja z pytania 7). Prosty, ale zatrzymuje pomiar Q6 i użytkowników za wspólnym adresem.
2. **Adres IP dla żądań bez tokenu, tożsamość z tokenu dla zalogowanych.** Limit ogólny liczy się na operatora albo klienta, a punkty logowania na adres. Wymaga sprawdzenia podpisu tokenu przed strażnikiem dostępu (HS256, koszt pomijalny).

Nagłówki:

1. **`@fastify/helmet`.** Gotowe ustawienia, ale nowa zależność. Większość nagłówków dotyczy stron HTML, a API zwraca JSON i pliki.
2. **Własny hak `onSend` z kilkoma nagłówkami** w API i `headers()` w `next.config.ts`. Kilka linii, pełna kontrola, bez zależności.

## Decyzja

Opcja 2 w obu przypadkach.

### Limity w API

- **Wtyczka:** `@fastify/rate-limit` 11.3.0, rejestrowana globalnie w `bootstrap.ts` z pamięcią w instancji.
- **Klucz:**
  - poprawny token dostępu daje `staff:{id}` albo `user:{id}`;
  - bez tokenu albo z niepoprawnym tokenem kluczem jest adres IP.
- **Zaufanie do serwera pośredniczącego:** `TRUST_PROXY` (domyślnie puste, czyli adres z gniazda) ustawia `trustProxy` Fastify, gdy API działa za serwerem pośredniczącym.

| Grupa | Punkty | Limit (zmienna) |
|---|---|---|
| Logowanie | `POST /auth/otp`, `/auth/otp/verify`, `/auth/refresh`, `/admin/auth/login`, `/admin/auth/totp`, `/admin/auth/refresh`, `/admin/auth/invitations/*` | 10 na minutę na adres (`RATE_LIMIT_AUTH_PER_MIN`) |
| Ogólny | pozostałe | 600 na minutę na klucz (`RATE_LIMIT_PER_MIN`) |
| Bez limitu | `POST /payments/webhooks/stripe` (podpis), `GET /health` (po zmianie poniżej odpowiedź bez zapytań) | |

- **Odpowiedź po przekroczeniu:** `429` z `Retry-After` i treścią `{ code: 'RATE_LIMITED', message, details: { retryAfterSeconds } }`. Kod `RATE_LIMITED` trafia do tłumaczeń panelu i aplikacji ([ADR 0087](0087-dostepnosc-i-uzytecznosc-interfejsu.md), U6).
- **Testy API:** działają z `RATE_LIMIT_ENABLED=false`. Osobny test e2e sprawdza 11. logowanie w minucie, nagłówek i format błędu.
- **Pomiary:** ponowny pomiar Q6 przy włączonym limicie. Q9 wraca w wariancie równoległym (razem z S5).

### Logowanie i kody SMS (S6)

- **Blokada operatora:** zablokowane konto dostaje tę samą odpowiedź co błędne hasło, czyli `INVALID_CREDENTIALS`. Ekran logowania mówi ogólnie, że po 5 nieudanych próbach konto jest zablokowane na 15 min. Blokada zostaje, ale limit na adres podnosi koszt blokowania cudzych kont.
- **Prefiksy numerów:** `SMS_ALLOWED_PREFIXES` (domyślnie `+48`) to lista prefiksów, na które API wysyła kody. Inny numer dostaje `400 PHONE_NOT_SUPPORTED`.
- **Przerwa między kodami:** 60 s, sprawdzane atomowo w bazie razem z poprawką S5 (warunek w `INSERT … SELECT`, nie osobny odczyt).

### Nagłówki API (S7, S18)

- **Wszystkie odpowiedzi** (hak `onSend`):
  - `X-Content-Type-Options: nosniff`;
  - `Referrer-Policy: no-referrer`;
  - `Cross-Origin-Resource-Policy: same-site`, a na `/media/*` `cross-origin`, bo obrazy strony i aplikacji web są z innego portu;
  - `X-Frame-Options: DENY`.

  W produkcji dodatkowo `Strict-Transport-Security: max-age=31536000`.
- **Pliki:** `GET /files/*` i `/media/*` mają `Content-Security-Policy: default-src 'none'; sandbox`. Otwarty w przeglądarce plik nie wykona skryptu, nawet gdy ktoś przemyci SVG albo HTML.
- **`/health`:** publicznie tylko `{ status }` z pamięci (stan ostatniego sprawdzenia co 30 s). Szczegóły (baza, PostGIS, silnik dokumentów, broker) dostaje operator z `GET /admin/health`.
- **Dokumentacja OpenAPI:** `/docs` i `/docs-json` tylko poza produkcją. Plik `docs/kontrakty/openapi.json` zostaje źródłem kontraktu.

### CORS i pochodzenie (S17)

- **Lista adresów:** w trybie deweloperskim dopuszczamy porty z listy (`CORS_ORIGINS`; `.env.example` wymienia porty panelu, strony i aplikacji web z `.claude/launch.json`), a nie każdy `localhost:*`. Bramka Socket.IO używa tej samej listy.
- **Odświeżenie i wylogowanie operatora:** `POST /admin/auth/refresh` i `/admin/auth/logout` sprawdzają nagłówek `Origin`. Brak nagłówka albo adres spoza listy kończy się `403 ORIGIN_NOT_ALLOWED`. `SameSite=Strict` ciasteczka nie rozróżnia portów, a sprawdzenie pochodzenia rozróżnia.

### Panel i strona (S7)

`headers()` w `apps/web/next.config.ts` dla wszystkich ścieżek oraz `poweredByHeader: false`. Polityka CSP:

```
default-src 'self';
script-src 'self' 'unsafe-inline';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: {API} https://tiles.openfreemap.org;
font-src 'self';
connect-src 'self' {API} {API jako ws/wss} https://tiles.openfreemap.org;
worker-src 'self' blob:;
object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

- **Źródło adresów:** adresy API i kafelków pochodzą z konfiguracji w czasie budowania. Nazwa hosta mapy jest w jednej stałej, wspólnej dla mapy i polityki.
- **Pozostałe nagłówki:** `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` i `Permissions-Policy` z wyłączonymi `camera`, `microphone` i `geolocation` (panel ich nie używa; strona też nie).
- **`'unsafe-inline'` w skryptach:** zostaje, bo ISR strony wyklucza `nonce`. Przed XSS chronią React i Markdown bez HTML ([ADR 0063](0063-markdown-w-tresciach.md)). CSP i tak blokuje osadzenie w ramce, wtyczki, zmianę `<base>` i wysyłkę danych na obce adresy. Polityka z `nonce` dla samego panelu to kierunek rozwoju.
- **Sprawdzenie:** w przeglądarce na każdej trasie z mapą (mapa floty, strefy, przejazd) i na stronie, bez naruszeń CSP w konsoli. `pnpm a11y:scan` przechodzi wszystkie trasy, więc naruszenie wyjdzie też w jego logu konsoli.

Wersja web aplikacji Expo zostaje bez CSP: to podgląd do przeglądu, nie produkt. Opis jest w pracy.

## Konsekwencje

Pozytywne:

- Zgadywanie kodów i haseł, zalew SMS i blokowanie cudzych kont wymagają wielu adresów. Panel nie da się osadzić w ramce.
- Limit na tożsamość nie zatrzymuje pomiaru Q6 ani sieci za wspólnym adresem.

Negatywne i ryzyka:

- Pamięć limitów w instancji: przy kilku instancjach limit mnoży się przez ich liczbę. To spójne z pamięcią uprawnień i sesji, a do skalowania służy wspólny magazyn (Redis).
- Limit logowania 10 na minutę na adres może zatrzymać wielu klientów za jednym NAT-em operatora. Wartości są w zmiennych środowiskowych.
- `'unsafe-inline'` w `script-src` słabi CSP wobec wstrzyknięcia skryptu w samym HTML.

## Powiązane

[ADR 0035](0035-sesje-tokeny-i-straznik-uprawnien.md), [ADR 0057](0057-pliki-zdjecia.md), [ADR 0064](0064-biblioteka-mediow.md), [ADR 0065](0065-strona-promocyjna-z-tresci.md), [ADR 0077](0077-metoda-testow-wydajnosci.md), [ADR 0080](0080-sesja-operatora-przy-kazdym-zadaniu.md); przegląd bezpieczeństwa S6, S7, S17, S18; [plan iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md), pytanie 7.

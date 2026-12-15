# 8. Koncepcje przekrojowe

## 8.1. Uwierzytelnianie i autoryzacja
Użytkownicy logują się kodem SMS i dostają krótki token dostępowy (15 min) oraz długi token odświeżający (30 dni), przechowywany w bazie jako skrót; w aplikacji leży w `expo-secure-store`. Każde odświeżenie wydaje nowy token, a ponowne użycie zastąpionego unieważnia całą rodzinę sesji. Operatorzy logują się e-mailem, hasłem (argon2) i kodem TOTP (sekret szyfrowany AES-256-GCM); token odświeżający panelu jest w ciasteczku `httpOnly` `SameSite=Strict`. Uprawnienia operatora wynikają z ról zarządzanych w panelu (RBAC, [ADR 0028](../adr/0028-uzytkownicy-role-uprawnienia.md)); każdy punkt API deklaruje dostęp (`@Public`, `@CustomerAuth`, `@StaffAuth`, `@RequirePermission`), a punkt bez deklaracji jest odrzucany. Każdy zapis operatora trafia do `audit_log` w tej samej transakcji. Szczegóły: [ADR 0019](../adr/0019-uwierzytelnianie.md), [ADR 0035](../adr/0035-sesje-tokeny-i-straznik-uprawnien.md).

**Limity żądań, nagłówki i pochodzenie (od iteracji 9, [ADR 0079](../adr/0079-limity-zadan-i-naglowki.md)):**
- **Limity:** `@fastify/rate-limit` z pamięcią w instancji i własnym hakiem `onRequest` po CORS. Punkty logowania (kod SMS, potwierdzenie, odświeżenie, logowanie i TOTP operatora, zaproszenia) liczą się na adres: `RATE_LIMIT_AUTH_PER_MIN`, domyślnie 10 na minutę. Reszta liczy się na operatora albo klienta z poprawnego tokenu (bez tokenu na adres): `RATE_LIMIT_PER_MIN`, domyślnie 600. Webhook płatności i `/health` są bez limitu. Przekroczenie: `429 RATE_LIMITED` z `Retry-After` i `details.retryAfterSeconds`. Za serwerem pośredniczącym adres daje `TRUST_PROXY`.
- **Logowanie operatora:** na kroku hasła zablokowane konto dostaje `INVALID_CREDENTIALS` w tym samym czasie co złe hasło (argon2 na skrócie zastępczym), więc odpowiedź nie zdradza, które adresy mają konto. Czas blokady (`ACCOUNT_LOCKED`) widzi dopiero ktoś, kto zna hasło (krok TOTP).
- **Kody SMS:** tylko na numery z `SMS_ALLOWED_PREFIXES` (domyślnie `+48`, inaczej `400 PHONE_NOT_SUPPORTED`). Przerwę 60 s i limit 5 kodów na godzinę sprawdza też `fn_otp_issue` pod blokadą doradczą numeru (migracja 0017), więc z równoległych żądań SMS wysyła jedno.
- **Nagłówki API:** `nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Cross-Origin-Resource-Policy` (`same-site`, na `/media/*` `cross-origin`), w produkcji HSTS. Pliki i media mają `Content-Security-Policy: default-src 'none'; sandbox`.
- **Panel i strona:** CSP z `frame-ancestors 'none'`, adresem API (`http`, `ws`) i kafelkami map z jednej stałej (`apps/web/lib/security-headers.ts`), `X-Frame-Options`, `Permissions-Policy`, bez `X-Powered-By`. `'unsafe-inline'` w skryptach zostaje, bo ISR strony wyklucza `nonce`. Pod `/admin` `object-src` i `frame-src` dopuszczają `blob:` dla podglądu PDF szablonu. Wersja web aplikacji Expo jest bez CSP.
- **Pochodzenie:** CORS i Socket.IO tylko z `CORS_ORIGINS` (poza produkcją porty z `.claude/launch.json`); klient bez `Origin` (aplikacja natywna) albo z adresem API (WebSocket na iOS) przechodzi. `POST /admin/auth/refresh` i `/logout` wymagają `Origin` z listy (`403 ORIGIN_NOT_ALLOWED`).
- **Stan i dokumentacja:** `GET /health` zwraca tylko `{ status }` z ostatniego sprawdzenia bazy (co 30 s). Bazę, PostGIS, silnik dokumentów i broker operator widzi w `GET /admin/health`. `/docs` tylko poza produkcją.

**Sesja operatora przy każdym żądaniu (od iteracji 9, [ADR 0080](../adr/0080-sesja-operatora-przy-kazdym-zadaniu.md)):**
- **Strażnik:** przed uprawnieniami sprawdza stan rodziny sesji z `sid` tokenu (`familyState` w repozytorium sesji, zapytanie po indeksie częściowym sesji nieunieważnionych). Pamięć w instancji trzyma wynik 10 s, jak uprawnienia. Sesja unieważniona albo wygasła daje `401 SESSION_REVOKED` (zachowanie panelu po tym kodzie: „Koniec i przedłużenie sesji w panelu” niżej).
- **Rodzina, nie wiersz:** rotacja tokenu odświeżającego unieważnia wiersz poprzednika, a druga karta panelu ma jeszcze token sprzed rotacji. Dlatego liczy się rodzina: aktywna, gdy ma wiersz nieunieważniony i niewygasły.
- **Koniec sesji od razu:** wylogowanie, „Unieważnij sesje”, unieważnienie z listy, reset TOTP, nowy e-mail, dezaktywacja i ponowne użycie tokenu odświeżającego wołają po zatwierdzeniu `SessionRevocations.ended`. Usługa czyści pamięć w instancji i rozłącza gniazda. Inne instancje widzą zmianę najpóźniej po 10 s, a ich gniazda rozłącza zegar tokenu.
- **Klient:** token REST bez zmian (pytanie 5 planu iteracji 9); sesję klienta sprawdza tylko bramka Socket.IO przy połączeniu.
- **Koniec i przedłużenie sesji w panelu** (grupa 14, ICK U16):
  - Pasek `SessionExpiry` ostrzega 5 min przed `sessionExpiresAt`, a okno przedłużenia loguje hasłem i TOTP przez `POST /admin/auth/reauth`.
  - Punkt jest publiczny (ciasteczko wygasa razem z sesją), ze sprawdzeniem `Origin` i limitem logowania. W jednej transakcji tworzy nową rodzinę, unieważnia rodzinę z ciasteczka tego samego operatora i zapisuje `staff.session_extended`. Potem `SessionRevocations.ended` z powodem `session_extended`.
  - Po `SESSION_REVOKED` panel najpierw próbuje odświeżyć token (inna karta mogła przedłużyć sesję i ogłosić to przez `BroadcastChannel`). Gdy sesja minęła, żądania czekają na ponowne zalogowanie w oknie i ponawiają się, więc stan ekranu zostaje.

**Przydział ról w granicach uprawnień zlecającego (od iteracji 9, [ADR 0085](../adr/0085-przydzial-rol-w-granicach-uprawnien.md)):**
- **Reguła:** `ensureWithinActorPermissions` w core. Uprawnienia spoza zbioru zlecającego dają `403 PERMISSION_ESCALATION` z `details.missing`.
- **Zaproszenie i zmiana ról:** suma uprawnień nadawanych ról musi być podzbiorem uprawnień zlecającego.
- **Konto innego operatora:** dane, role, dezaktywacja, reset TOTP, sesje (także z listy sesji) i zaproszenia (także z listy zaproszeń) tylko wtedy, gdy uprawnienia z jego ról, liczone także przy koncie zaproszonym i nieaktywnym, mieszczą się w uprawnieniach zlecającego.
- **Rola:** nowa rola i dodane uprawnienia tylko z uprawnień zlecającego; odebrać można każde.
- **Panel:** lista ról ma kody uprawnień, a karta operatora jego uprawnienia z ról. Formularz wyłącza role spoza zakresu, karta operatora o szerszych uprawnieniach jest tylko do odczytu z ostrzeżeniem, a macierz roli nie pozwala dodać uprawnienia, którego zlecający nie ma.
- **Ostatni `roles.manage`:** przez API nie da się już dezaktywować ostatniego operatora z `roles.manage` (zlecający sam musiałby je mieć). Reguła w bazie zostaje jako druga linia obrony.

**Zdarzenia bezpieczeństwa (od iteracji 9, [ADR 0086](../adr/0086-dziennik-zdarzen-bezpieczenstwa-i-logi.md)):**
- **Wpisy w dzienniku audytu:** `staff.sign_in_failed` (krok hasła albo TOTP, numer próby, powód, adres), `staff.locked`, `session.reuse_detected` (operator i klient) i `customer.otp_exhausted` (trzy ostatnie cyfry numeru) zapisuje system (`SecurityEvents.system`) osobno od żądania, bo odpowiedzią jest błąd. `staff.signed_out` zapisuje operator w transakcji wylogowania. Konto, którego nie ma, nie zostawia w dzienniku adresu e-mail ani numeru telefonu.
- **Lista akcji:** `SECURITY_AUDIT_ACTIONS` w core i ta sama lista w `fn_audit_is_security` (migracja 0018, zgodność pilnuje test bazy). Widok `v_audit_log` ma kolumnę `security`, a dziennik w panelu filtr „Zdarzenie bezpieczeństwa”.
- **Pulpit:** grupa „Zdarzenia bezpieczeństwa” tylko z `audit.read`. Liczy ostatnie 24 h i trafia do „Wymaga uwagi” ponad progiem 20, z linkiem do dziennika z filtrem.
- **Odmowy dostępu:** strażnik loguje `401` i `403` jako `warn` z kodem, metodą, wzorcem trasy, identyfikatorem operatora i brakującym uprawnieniem albo powodem, bez tokenu i treści żądania.
- **Sekret TOTP:** format `v2.<iv>.<tag>.<szyfrogram>` z AAD `staff:{id}`, więc szyfrogramu nie da się przenieść na inne konto. Stary `v1` API odczytuje i zapisuje w `v2` przy następnym udanym logowaniu; `pnpm db:totp:rekey` zawsze zapisuje `v2`.

**Dane klienta i położenie (od iteracji 9, poprawki S9, S10, S11, S24):**
- **Położenie hulajnogi dla klienta:** `GET /scooters/by-number/{numer}` podaje `lat`/`lon` zajętej hulajnogi (`RESERVED`, `IN_USE`) tylko klientowi z jej rezerwacją albo przejazdem (`customerSeesScooterPosition` w core). Numer jest na naklejce, a numery są kolejne, więc inaczej dałoby się śledzić cudzy przejazd.
- **Bez `users.read`** w panelu nie ma imienia, nazwiska ani telefonu klienta także w analizie wpływu strefy (`GET /admin/zones/{id}`, `POST /admin/zones/impact`), w karcie portfela (`GET /admin/users/{id}/wallet`, karty) i w wyniku zwrotu salda. Tak samo działa zdarzenie `rentals.changed`: pełny wiersz trafia tylko do pokoju `rentals:customer-data`, do którego gniazdo z `users.read` dołącza przy subskrypcji przejazdów.

**Aktor systemu w dzienniku audytu (od iteracji 6, [ADR 0055](../adr/0055-zgloszenia-i-proces-serwisowy.md)):** zmiany bez operatora zapisuje system z `actor = SYSTEM` i `staff_id = NULL` (`CHECK ((actor = 'STAFF') = (staff_id IS NOT NULL))`). Tak zapisują się:
- zgłoszenia automatyczne i ich automatyczne zamknięcie;
- automatyczne `MAINTENANCE` po przejeździe (wyzwalacz `scooters_status`, wpis `scooter.sent_to_service`);
- powrót do floty po ostatnim zadaniu.

W API wpis systemu idzie przez `AuditScope.system` w tej samej transakcji. Panel pokazuje „System” z pliku tłumaczeń, a dziennik ma filtr po aktorze. Komendy systemu do hulajnóg (`lock` hulajnogi bez przejazdu, `battery_swapped`) nie mają wpisu w dzienniku, tylko wiersz w `scooter_commands`. Bez `users.read` widoki zgłoszeń i powiadomień nie podają imienia ani telefonu klienta (Serwisant widzi „Klient”), a filtr albo sortowanie po tych polach kończy się `403`. Od iteracji 8 tak samo działają listy, eksporty i szczegóły przejazdów, płatności, księgi, portfeli, paragonów, kart, webhooków i zwrotów oraz pulpit „Wymaga uwagi” (wcześniej luka, poprawka po przeglądzie): pola oznaczone w definicji zasobu jako `personal` wracają jako `null` (`listWithCustomerData`), a w pliku eksportu są puste.

## 8.2. Idempotencja
Każde działanie, które może zostać powtórzone, ma unikalny klucz: `commandId` dla komend MQTT, `idempotency_key` dla płatności, `provider_event_id` dla webhooków. Powtórzenie nie zmienia stanu. Ponowione żądanie startu albo rezerwacji tej samej hulajnogi zwraca otwarty przejazd zamiast drugiego (indeksy jednego otwartego przejazdu, [ADR 0036](../adr/0036-proces-wypozyczenia-w-api.md)). Komenda ma termin `expiresAt` (kontrakt MQTT 1.1.0), po którym hulajnoga jej nie wykona, a potwierdzenie zmienia stan tylko komendy w statusie `SENT` ([ADR 0038](../adr/0038-wygasanie-komend-mqtt.md)). Zadania pg-boss są dostarczane co najmniej raz, więc ich obsługa sprawdza stan po zablokowaniu wiersza ([ADR 0037](../adr/0037-pg-boss-konfiguracja-i-zadania.md)). Od iteracji 6:
- powiadomienie ma unikalny `dedupe_key` (np. `ride_ended:{rentalId}`), więc to samo zdarzenie nie da drugiego powiadomienia;
- zgłoszenie automatyczne wstawia się przez `ON CONFLICT (scooter_id, auto_kind) WHERE status <> 'RESOLVED' DO NOTHING`;
- symulator pamięta wyniki po `commandId` polecenia, bo QoS 1 może je dostarczyć ponownie.

## 8.3. Spójność danych
Reguły biznesowe, które muszą być zawsze prawdziwe, są pilnowane przez bazę: indeksy częściowe (jeden otwarty przejazd na hulajnogę i użytkownika, jedno obciążenie za przejazd), klucze obce i ograniczenia `CHECK`. Logika aplikacji ich nie zastępuje, tylko uzupełnia.

## 8.4. Pieniądze
Kwoty to liczby całkowite w groszach. Ruch środków to wpis w księdze portfela ([ADR 0014](../adr/0014-kwoty-w-groszach-portfel-ksiega.md)). Przejazd pamięta wersję cennika z chwili startu ([ADR 0015](../adr/0015-wersjonowany-cennik.md)); wersji nie edytuje się, zmiana cen to nowa wersja od teraz albo od daty ([ADR 0053](../adr/0053-wersje-cennika-w-panelu.md)).

Od iteracji 5:
- **Księga:** każdy wpis przechodzi przez `sp_wallet_post` z blokadą wiersza portfela; wyzwalacz `trg_wallet_ledger_rules` sprawdza, że saldo po operacji to poprzednie saldo z księgi plus kwota, i nie pozwala zmienić ani usunąć wpisu. Typy wpisów: `TOPUP`, `RIDE_CHARGE`, `REFUND`, `ADJUSTMENT` (z powodem z listy), `PAYOUT` (zwrot salda na kartę), od iteracji 6 `TOWING_FEE` (opłata za odholowanie, najwyżej jedna na przejazd, `wallet_ledger_one_fee_per_rental`).
- **Operator płatności:** środki trafiają do portfela tylko po wyniku od operatora (webhook albo sprawdzenie statusu); klucz idempotencji u operatora to identyfikator płatności w bazie ([ADR 0050](../adr/0050-integracja-stripe.md)). Konfiguracja odrzuca klucze `live`, bo projekt nie obsługuje prawdziwych pieniędzy.
- **Paragony:** dokument niefiskalny (potwierdzenie sprzedaży) za rozliczony przejazd, z pozycjami z wyceny i VAT liczonym od sumy brutto metodą „w stu” z zaokrągleniem połowy w górę (`vatFromGross` w core i `fn_vat_from_gross` w bazie). Stawka VAT jest polem wersji cennika (robocza 23%). Zwrot nie zmienia paragonu, tylko dodaje dokument korygujący ([ADR 0052](../adr/0052-paragony.md)).
- **Wiele stawek na paragonie (od migracji 0010, [ADR 0061](../adr/0061-oplata-za-odholowanie-jako-kara-umowna.md)):** pozycja ze stawką `NULL` nie podlega VAT (w dokumencie „np.”). VAT dokumentu to suma VAT liczonego osobno dla każdej stawki od sumy brutto grupy (`receiptVatGroups` i `receiptTotals` w core, `v_receipt_list` w bazie); paragon w panelu i w aplikacji pokazuje VAT każdej stawki i kwotę poza VAT (`vatGroups` w widoku paragonu). Korekta dzieli zwrot między grupy stawek proporcjonalnie do kwot pozostałych do zwrotu po wcześniejszych korektach, zaokrąglenie do grosza, reszta do ostatniej grupy; każda grupa to osobna pozycja `REFUND` ze swoją stawką (`correctionItems`). Baza odrzuca korektę, po której któraś grupa byłaby ujemna (`sp_issue_receipt`).
- **Paragon fiskalny w produkcji:** prawdziwy system musiałby ewidencjonować sprzedaż usług osobom fizycznym zgodnie z przepisami, np. przez kasę fiskalną online (usługę integrowaną przez API), a dokument w aplikacji byłby wtedy potwierdzeniem albo kopią. Wymóg i stawkę VAT sprawdza autor; projekt tego nie rozstrzyga.
- **Zwroty:** suma zwrotów przejazdu albo doładowania nie przekracza zapłaconej kwoty (`sp_record_refund` z blokadą); zwrot z portfela działa od razu, na kartę po wyniku od operatora ([ADR 0054](../adr/0054-zwroty-i-korekty-salda.md)). Od iteracji 6 zwrot może wskazywać zgłoszenie (`refunds.ticket_id`, reklamacja „Rozliczenie”).
- **Opłata za odholowanie (od iteracji 6, [ADR 0060](../adr/0060-oplata-za-odholowanie.md)):** część rozliczenia przejazdu (`rentals.towing_fee`), nie osobna płatność. Portfel dostaje `TOWING_FEE` w tej samej transakcji co `RIDE_CHARGE`, karta jedną płatność na sumę, a paragon `SALE` osobną pozycję. Zapłacona kwota i limit zwrotu obejmują opłatę. Opłata jest karą umowną (art. 483 Kodeksu cywilnego) poza VAT: pozycja paragonu ma stawkę `NULL`, a VAT przejazdu liczy się tylko od usługi ([ADR 0061](../adr/0061-oplata-za-odholowanie-jako-kara-umowna.md), decyzja autora z 18 listopada 2026). Regulamin musi nazywać opłatę karą umowną za pozostawienie hulajnogi poza strefą; ostateczną ocenę podatkową zostawiamy księgowości.

## 8.5. Czas
Czas zapisujemy w UTC (`timestamptz`), prezentujemy w strefie Europe/Warsaw. Czas przejazdu liczymy od potwierdzenia odblokowania przez hulajnogę do żądania zakończenia, z osi czasu przejazdu ([ADR 0042](../adr/0042-wycena-przejazdu.md)); od iteracji 6 każdy odcinek bez łączności liczy się najwyżej 30 min ([ADR 0056](../adr/0056-przejazd-bez-lacznosci-i-niska-bateria.md)). Czas zdarzeń i komend pochodzi z zegara bazy (`now()` transakcji), żeby kolejność na osi czasu była jednoznaczna.

## 8.6. Geometria
Układ WGS 84 (SRID 4326). Pozycje jako `Point`, strefy jako `MultiPolygon` z indeksem GiST; edytor w panelu pracuje na jednym wielokącie (`Polygon`) z dokładnością 6 miejsc po przecinku ([ADR 0047](../adr/0047-edytor-geometrii-w-panelu.md)). Reguły geometrii mają trzy poziomy, a rozstrzyga baza: panel nie pozwala zamknąć wielokąta, który przecina sam siebie; core sprawdza liczbę punktów, samoprzecięcia i najmniejszą powierzchnię 100 m²; baza pilnuje `ST_IsValid`, położenia w jedynym aktywnym obszarze działania, rozłączności stref parkowania i niezmiennego typu (wyzwalacz `zones_rules`, migracja 0006). Strefy w punkcie zwracają funkcje bazy (`fn_zones_at_point`, `fn_zones_near_point` z promieniem histerezy), a reguły pozycji (`canRide`, `canPark`, limit) liczy core (`evaluatePosition`).

## 8.7. Zdarzenia na żywo
Socket.IO z pokojami: `user:{id}` dla aplikacji klienta (dołącza od razu po połączeniu z tokenem klienta), `fleet` i `rentals` dla panelu (po sprawdzeniu uprawnienia). Pokój `rental:{id}` z ADR 0012 okazał się zbędny ([kontrakt Socket.IO 1.1.0](../kontrakty/asyncapi-realtime.yaml)). Format zdarzeń opisuje pakiet `shared` (`realtime.ts`). Od iteracji 3: `rental.updated` (pełny widok przejazdu klienta z licznikami na chwilę `asOf`) i `rentals.changed` (wiersz listy przejazdów w panelu). Od iteracji 1: `fleet.updates` (paczka zmian pozycji, baterii i statusu floty z jednego okna telemetrii) i `fleet.command` (wysłanie i każda zmiana statusu komendy). Panel pobiera stan początkowy przez REST (`GET /admin/fleet/map`) i po każdym ponownym połączeniu pobiera go od nowa. Od iteracji 6 ([kontrakt Socket.IO 1.4.0](../kontrakty/asyncapi-realtime.yaml)):
- pokoje panelu `tickets` (`tickets.read`), `service` (`service.read`) i `simulator` (`simulator.manage`, tylko przy włączonym sterowaniu symulatorem);
- zdarzenia `ticket.updated` (panel i zgłaszający klient), `service-task.updated`, `simulator.status`, `simulator.result`, a w pokoju klienta `notification.created`;
- panel trzyma jedno połączenie na kartę i dołącza do pokoi potrzebnych na ekranie (`apps/web/lib/realtime.ts`).

Od iteracji 7 ([kontrakt Socket.IO 1.6.1](../kontrakty/asyncapi-realtime.yaml)):
- `content.updated` do wszystkich połączonych po zatwierdzeniu zmiany treści i na granicy publikacji aktualności; klient po nim zawsze pyta warunkowo (`If-None-Match`), bo o świeżości decyduje skrót treści, nie rewizja;
- pokój operatora `staff:{id}` (dołączenie przy połączeniu, bez subskrypcji) z `document.ready`; ten sam `document.ready` i `data-export.ready` w pokoju `user:{id}`.

Od iteracji 8 ([kontrakt Socket.IO 1.7.0](../kontrakty/asyncapi-realtime.yaml)) `report.ready` w pokoju `staff:{id}` zlecającego po stanie końcowym uruchomienia raportu. Pulpit odświeża się co 60 s i po zdarzeniach `fleet`.

Od iteracji 9 ([kontrakt Socket.IO 1.8.0](../kontrakty/asyncapi-realtime.yaml), [ADR 0080](../adr/0080-sesja-operatora-przy-kazdym-zadaniu.md)):
- **Połączenie i subskrypcja:** połączenie wymaga aktywnej sesji z tokenu (operator także aktywnego konta), a subskrypcja pokoju sprawdza sesję jak REST i czeka na wynik uwierzytelnienia gniazda;
- **Dane klienta w `rentals.changed`** (kontrakt 1.8.1, S11): bez `users.read` wiersz przychodzi z `userName` i `userPhone` równymi `null`, a gniazdo z `users.read` jest też w pokoju `rentals:customer-data` i dostaje pełny wiersz jeden raz (`except`);
- **Pokój sesji:** gniazdo dołącza do `session:{familyId}`, więc unieważnienie jednej sesji rozłącza tylko jej gniazda;
- **Rozłączanie:** serwer rozłącza gniazdo po `exp` tokenu (`token_expired`), po końcu sesji (`session_revoked`), dezaktywacji (`account_inactive`), zmianie ról albo odebraniu uprawnienia roli (`permissions_changed`), blokadzie klienta (`account_blocked`) i przedłużeniu sesji panelu nową rodziną (`session_extended`, kontrakt 1.9.0). Powód przychodzi w `session.ended` tuż przed rozłączeniem;
- **Klienci:** panel obsługuje rozłączenie w jednym miejscu dla każdego gniazda (`followServerDisconnects` w `apps/web/lib/realtime.ts`, także mapa floty). Aplikacja po rozłączeniu odświeża token jak dotąd, a po końcu sesji odświeżenie się nie udaje.
- **Płatności** (kontrakt 1.10.0, grupa 16): pokój panelu `payments` (`payments.read`) z `payment.updated` po zatwierdzeniu nowej płatności albo zmiany jej statusu. Ładunek nie ma kwoty ani danych klienta, więc jest jeden dla całego pokoju, a lista płatności, licznik dnia i szczegóły pobierają wiersz przez REST z maskowaniem (seria zdarzeń daje jedno pobranie po 400 ms).

## 8.8. Obsługa błędów
API zwraca błędy w jednym formacie: kod maszynowy (np. `OUTSIDE_PARKING`), komunikat i szczegóły. Klienci reagują na kod, nie na treść komunikatu.

## 8.9. Logowanie i obserwowalność
Logi strukturalne w JSON z identyfikatorem żądania, przejazdu i komendy. Metryki symulatora i brokera (wiadomości na sekundę, opóźnienie komend) są widoczne w panelu.

**Redakcja logów (od iteracji 9, [ADR 0086](../adr/0086-dziennik-zdarzen-bezpieczenstwa-i-logi.md)):** `apps/api/src/common/log-redaction.ts`.
- **Żądanie:** serializer pino zapisuje metodę, wzorzec trasy (`/files/:id`), adres klienta i kod odpowiedzi, bez zapytania (`?exp&sig`) i nagłówków `authorization` i `cookie`.
- **Błąd bazy:** tylko SQLSTATE, ograniczenie, tabela i procedura (`describeError`); błąd zapytania Drizzle bez parametrów. Komunikat `pg` i pole `detail` zawierają wartości z wiersza, np. numer telefonu. Logi modułów i zapisane przyczyny błędów (wydruki, raporty, webhooki) przechodzą przez `safeMessage`.
- **Token zaproszenia:** link ma postać `/admin/aktywacja#token=…` (fragmentu przeglądarka nie wysyła), a API przyjmuje token w treści `POST /admin/auth/invitations/inspect` i `…/accept`.
- **MQTT:** adres brokera w logu bez konta i hasła (`redactMqttUrl`, od grupy 3).
- **Dane w dzienniku audytu:** `redactSecrets` ukrywa pola z `password`, `secret`, `token` i `hash` na każdym poziomie obiektów i tablic.

## 8.10. Prywatność
Pełne numery kart nie trafiają do systemu. Usunięcie konta anonimizuje dane osobowe, przejazdy i płatności zostają ze względów księgowych. Telemetria starsza niż 90 dni jest usuwana razem z partycjami, a wygasłe sesje, zaproszenia i kody SMS 30 dni po wygaśnięciu (zadania pg-boss, [ADR 0037](../adr/0037-pg-boss-konfiguracja-i-zadania.md)). Usunięcie konta wymaga braku otwartego przejazdu i salda 0. Od iteracji 6 zdjęcia parkowania są usuwane z magazynu po 30 dniach, chyba że są w zgłoszeniu (§8.12), a tokeny push znikają z sesją klienta (wylogowanie, usunięcie wygasłej rodziny sesji). Od iteracji 7:
- klient pobiera swoje dane jako JSON („Pobierz moje dane”, raz na 24 h, plik ważny 7 dni, zdjęcia tylko jako metadane, [ADR 0069](../adr/0069-eksport-danych-klienta.md));
- grafiki biblioteki tracą przy wysyłce metadane (EXIF z położeniem, XMP, komentarze), bo są publiczne (§8.15);
- pliki wydruków znikają po 30 dniach, a wiersz `generated_documents` zostaje jako ślad (kto, kiedy, z której wersji szablonu).

Od iteracji 8:
- raporty nie zawierają danych osobowych (użytkownicy i portfel to same liczby), a pliki raportów znikają po 30 dniach;
- eksport listy maskuje dane klienta jak lista, okno eksportu ostrzega przed danymi osobowymi przy kolumnach `personal`, a każdy eksport zapisuje wpis `list.exported` z filtrami i liczbą wierszy;
- listy sesji i kodów SMS nie pokazują skrótów tokenów ani kodów, numer telefonu w kodach SMS ma tylko trzy ostatnie cyfry, a aplikacja wysyła model urządzenia bez nazwy nadanej przez właściciela.

## 8.11. Język interfejsu
Interfejs po polsku. Etykiety interfejsu (przyciski, pola, menu, komunikaty błędów) są wydzielone do plików tłumaczeń, żeby dodanie kolejnego języka nie wymagało zmian w kodzie; w komponentach są tylko klucze. Mechanizm: wspólny tłumacz z `packages/shared` na `intl-messageformat` (format ICU, polskie liczebniki), pliki `apps/web/messages/pl.json` i `apps/mobile/src/i18n/pl.json`, reguła lintera zakazująca tekstów w JSX ([ADR 0032](../adr/0032-etykiety-w-plikach-tlumaczen.md)). Treści merytoryczne (regulamin, FAQ, aktualności, bloki strony i ekranów powitalnych, szablony powiadomień, grafiki) są w bazie i edytuje je operator w panelu ([ADR 0027](../adr/0027-tresci-sterowane-z-panelu.md)). Od iteracji 6 w bazie są też wszystkie teksty powiadomień push i kodu SMS (§8.13), więc API nie ma tekstów dla klienta na sztywno. Od iteracji 7 z bazy są też bloki strony i ekranów aplikacji (ekran startowy, zasady przed jazdą, Pomoc), FAQ, aktualności, grafiki (także rendery hulajnogi), dane firmy (kontakt pomocy, dane sprzedawcy) i teksty wydruków z szablonów DOCX (§8.14–8.17); w plikach tłumaczeń zostają etykiety.

## 8.12. Pliki
Od iteracji 6 ([ADR 0057](../adr/0057-pliki-zdjecia.md), zmienia podpisany adres z [ADR 0024](../adr/0024-magazyn-plikow-seaweedfs.md)):
- **Wysyłka przez API:** `POST /files` (`multipart/form-data`, pole `purpose`: `PARKING_PHOTO` albo `TICKET_PHOTO`) wysyła klient albo operator z uprawnieniem celu (`rentals.manage`, `tickets.manage`). API rozpoznaje JPEG, PNG i WebP po sygnaturze (`FILE_TYPE_NOT_ALLOWED`, 415), pilnuje 10 MB (`FILE_TOO_LARGE`, 413), liczy SHA-256 i wybiera klucz obiektu.
- **Magazyn za portem `FileStorage`:** SeaweedFS przez API S3 (`FILE_STORAGE=s3`, `forcePathStyle`) albo pamięć procesu w testach (`memory`, w produkcji zatrzymuje start). Magazyn jest tylko w sieci wewnętrznej, bez CORS.
- **Przypięcie:** plik `READY` jest niczyj, dopóki nie trafi do przejazdu (`POST /rentals/{id}/parking-photo`) albo zgłoszenia (`photoIds`, najwyżej 3, `ticket_photos.position`). API sprawdza właściciela, cel i to, że plik nie jest przypięty gdzie indziej.
- **Odczyt:** widoki API podają adres `/files/{id}?exp=…&sig=…` z podpisem HMAC na 10 min, wystawiony tylko temu, kto ma dostęp do rekordu (właściciel, `rentals.read`, `tickets.read`). Klienci doklejają adres API; `<img>` i `Image` działają bez nagłówków.
- **Wyjątek od iteracji 7:** grafiki biblioteki (`MEDIA`) mają publiczny adres z sumą SHA-256 (§8.15); szablony, wydruki i eksport danych zostają przy podpisie, z nazwą pliku w `Content-Disposition`.
- **Retencja:** `files.cleanup` co godzinę usuwa pliki nieprzypięte po 24 h, a `files.retention` raz na dobę zdjęcia parkowania po 30 dniach spoza zgłoszeń. Wiersz zostaje ze stanem `DELETED`, więc klucze obce przejazdów i zgłoszeń są nienaruszone.

## 8.13. Powiadomienia
Od iteracji 6 ([ADR 0058](../adr/0058-powiadomienia-push-z-szablonow.md)):
- **Szablony:** kody, kanały i parametry wyznacza rejestr `NOTIFICATION_TEMPLATES` w `packages/shared`; panel tylko edytuje treść (`content.write`, podgląd `content.read`). Walidacja ICU w core przy każdej zmianie i zapisie (`TEMPLATE_SYNTAX_ERROR` z wierszem i znakiem, `TEMPLATE_UNKNOWN_PARAM`, `TEMPLATE_TOO_LONG`: tytuł 50, push 240, SMS 160 znaków). Każdy zapis to nowa wersja w `notification_template_versions` (wyzwalacz), przywrócenie też.
- **Wysyłka:** wpis `QUEUED` i zadanie `notification.send` w transakcji zdarzenia (§6.10). Kwoty i daty formatuje API przed renderowaniem (`formatPln` z `packages/shared`), a renderuje `intl-messageformat` z lokalizacją `pl`.
- **Bramka:** port `PushGateway`; `PUSH_PROVIDER=fake` (domyślnie) zapisuje `SENT` i wypisuje treść w logu API, `expo` używa `expo-server-sdk` z opcjonalnym `EXPO_ACCESS_TOKEN`, partiami do 100.
- **Preferencje:** `notify_reservation_end` dotyczy `reservation_ending`, `notify_receipts` dotyczy `ride_ended`; niska bateria, nieudana płatność i zgłoszenia idą zawsze. Wynik bez wysyłki to `SKIPPED` z powodem.
- **Tokeny:** `POST /me/push-tokens` robi upsert po tokenie z sesją i `last_seen_at` (token z innego konta przechodzi do nowego), wylogowanie usuwa tokeny rodziny sesji, `DeviceNotRegistered` usuwa token.
- **Aplikacja:** zgoda raz, przy pierwszej rezerwacji albo starcie; dotknięcie otwiera ekran z `data.path` (także po zimnym starcie); na ekranie jazdy powiadomienie jest ukryte. Wersja web nie ma tokenu, więc pokazuje baner z `notification.created`.

## 8.14. Treści i Markdown
Od iteracji 7 ([ADR 0062](../adr/0062-modul-tresci-sekcje-publikacja-dane-firmy.md), [ADR 0063](../adr/0063-markdown-w-tresciach.md)):
- **Rejestr sekcji** (`CONTENT_SECTIONS` w `packages/shared`, 16 sekcji) wyznacza klucze, klienta, rodzaj (blok albo sekcja-lista z limitem elementów), profil Markdown i minimalną szerokość grafiki (hero 760 px, [ADR 0070](../adr/0070-minimalna-szerokosc-grafiki-hero.md)). Panel edytuje treść i elementy, nie tworzy sekcji, bo kod renderuje konkretne miejsca.
- **Publikacja:** bloki, FAQ i aktualności mają szkic, publikację i archiwum; zmiana opublikowanego wpisu działa od zapisu, a historia jest w dzienniku audytu (pełny stan przed i po) z „Przywróć”. Stan aktualności (zaplanowana, opublikowana, wygasła) liczą core (`newsState`) i baza (`fn_news_state`) tą samą regułą.
- **Markdown bez HTML:** jeden własny parser podzbioru (`parseMarkdown` w `packages/shared`, profile `inline`, `faq`, `document`) daje drzewo węzłów, a panel, strona i aplikacja renderują je komponentami React i React Native, bez `dangerouslySetInnerHTML`, więc bez sanityzacji. HTML, obrazy, tabele, kod i zagnieżdżone listy to błąd zapisu z wierszem i kolumną.
- **Odnośniki** tylko `https:`, `mailto:`, `tel:`, ścieżka `/…` i kotwica `#…` (`isAllowedHref`); baza ma ten sam wzorzec w `CHECK` adresu przycisku, a strona pokazuje przycisk tylko przy `isAllowedHref`.
- **Odczyt:** `GET /content/{client}` zwraca wszystkie opublikowane treści klienta jedną odpowiedzią (sekcje, FAQ, dane firmy, grafiki systemowe, na stronie modele) z `ETag` ze skrótu SHA-256 i `Cache-Control: no-cache`. Strona trzyma ją w Data Cache Next.js z tagami (`content`, `tariff`, `scooters`), a aplikacja w Async Storage; bez sieci przy pierwszym uruchomieniu aplikacja pokazuje „Brak internetu”, a rendery hulajnogi bierze z kopii w paczce.

## 8.15. Media publiczne
Od iteracji 7 ([ADR 0064](../adr/0064-biblioteka-mediow.md), zmienia [ADR 0057](../adr/0057-pliki-zdjecia.md) dla celu `MEDIA`):
- wysyłka `POST /files` z celem `MEDIA` tylko z `content.write`: JPEG, PNG, WebP do 5 MB i 8000 px (ostrzeżenie powyżej 2560 px), wymiary z nagłówka w core, bez skalowania na serwerze; core usuwa metadane (`stripImageMetadata`), a suma SHA-256 i rozmiar liczą się z oczyszczonego pliku;
- adres `GET /media/{id}/{sha256}.{ext}` z `Cache-Control: public, max-age=31536000, immutable`; „Zastąp plik” zachowuje identyfikator grafiki i jej użycia, ale daje nowy adres, a starszy skrót odpowiada `308` na bieżący;
- grafiki systemowe (`scooter.*`) są tylko do odczytu i nie da się ich usunąć; użytą grafikę chronią klucze obce `RESTRICT` (`MEDIA_IN_USE` z listą miejsc z `v_media_usages`);
- grafiki są dostępne dla każdego, kto zna adres, bo są publikowane na stronie; w bibliotece nie trzyma się materiałów wewnętrznych.

## 8.16. Wydruki i dane klienta
Od iteracji 7 ([ADR 0068](../adr/0068-wydruki-w-procesach.md)):
- **Dane wydruku** pochodzą z widoków `v_doc_*` (wiersz na obiekt, kwoty w groszach, czas UTC), a buduje je katalog rodzajów w core (`DOCUMENT_CATALOG`, `buildDocumentData`) z formatowaniem kwot i dat przed wstawieniem. Stopka `{document.footer}` podaje identyfikator wydruku, szablon z wersją, datę i operatora; dokument nosi numer obiektu, bez własnej numeracji.
- **Maskowanie:** zlecający bez `users.read` dostaje w pliku „Klient” zamiast imienia, nazwiska i telefonu. Maskowanie jest wypalone w pliku, więc wiersz pamięta `customer_data_visible` (migracja 0012). Szczegóły z adresami plików, pobranie i ponowienie takiego wiersza wymagają `users.read` od każdego operatora, także zlecającego; lista pokazuje go bez „Pobierz”.
- **Klient** pobiera tylko własny paragon (`POST /me/receipts/{id}/pdf`, `GET /me/documents/{id}`); gotowy PDF tej samej wersji szablonu jest używany ponownie.
- **Widoczność:** „Wydruki” w panelu z `templates.read` albo `documents.generate`; bez `templates.read` operator widzi tylko Wygenerowane i rodzaje, które może drukować.

## 8.17. Szablony DOCX
Od iteracji 7 ([ADR 0067](../adr/0067-szablony-wydrukow-docx.md)):
- **Składnia:** docxtemplater 3.71.1 z `paragraphLoop` i własnym parserem ścieżek z kropką bez wyrażeń: pola `{task.number}`, pętle `{#parts}…{/parts}`, warunki `{#hasParts}…{/hasParts}` i `{^…}`. Nowa potrzeba formatowania to zmiana katalogu w core, nie wyrażenie w szablonie.
- **Wgranie:** core rozpoznaje DOCX po zawartości (ZIP z `word/document.xml`, bez `.docm` i makr), pilnuje rozmiaru pliku i rozmiaru po rozpakowaniu (API rozpakowuje z `maxOutputLength`, ochrona przed bombą ZIP). Inspekcja czyta wszystkie części, które docxtemplater szablonuje (także komentarze, ustawienia, `docProps`, diagramy), i wszystkie elementy tekstu (`w:t`, `m:t`, `a:t`…), a znaczniki porównuje z katalogiem pól (nieznane pole, pętla, pole poza pętlą, zły typ).
- **Ochrona przy wypełnianiu:** `{@…}` (surowy XML) i zmiana ograniczników są zabronione także przy wydruku: moduł `templateGuardModule` kończy wydruk błędem `TEMPLATE_RENDER_FAILED`, a zmiana ograniczników jest wyłączona, więc i wersja wgrana wcześniej nie wstawi surowego XML.
- **Wersje:** wersji się nie zmienia; stany `PENDING` (do aktywacji, można usunąć), `ACTIVE` i `ARCHIVED` (kiedyś aktywna). Aktywacja i „Przywróć” to `sp_document_template_activate` z blokadą szablonu, bez kopiowania pliku; wydruki wskazują swoją wersję.
- **Szablony startowe** (`packages/db/seed/templates/*.docx`) odtwarza powtarzalnie `build.mjs`, a `manifest.json` zapisuje pola w tym samym formacie co inspekcja API (`parts[].sku`). Seed podmienia aktywną wersję startową, gdy suma pliku się zmieni, a wersji wgranych przez operatora nie rusza. Nota firmy jest w stopce, żeby wydruk z danymi przykładowymi mieścił się na jednej stronie.

## 8.18. Raporty i wykresy
Od iteracji 8 ([ADR 0071](../adr/0071-modul-raportow.md), [ADR 0072](../adr/0072-wykresy-w-panelu-i-w-pdf.md)):
- **Katalog w kodzie:** `REPORT_CATALOG` w core wyznacza kod, uprawnienie, parametry, formaty, orientację PDF, kafelki, wykresy i tabele raportu. `report_definitions` trzyma tylko to, co zmienia operator (nazwa, opis, aktywność, kolejność); seed wstawia brakujące wiersze i synchronizuje parametry i formaty, a wpis systemu w dzienniku audytu ma `data.source = 'catalog'`.
- **Dane:** funkcje `fn_report_*` z okresem w Europe/Warsaw (doba zmiany czasu ma 23 albo 25 godzin), kwoty w groszach, czas w sekundach. Wszystkie zapytania raportu idą w jednej transakcji `REPEATABLE READ READ ONLY`, więc liczby w kafelkach i tabelach są z tej samej chwili (`data_as_of` w nagłówku). JIT jest wyłączony w transakcji (`SET LOCAL jit = off`), bo kompilacja trwała dłużej niż samo zapytanie.
- **Limity** (`REPORT_LIMITS`): okres do 366 dni, podgląd 15 s i 200 wierszy tabeli, PDF 50 wierszy z dopiskiem o pełnych danych w XLSX, zadanie 120 s (migawka do 45 s, render do 60 s).
- **Przychód:** sprzedaż z paragonów (brutto, netto, VAT według stawek, korekty ujemne, odholowanie poza VAT) i wpływy z płatności minus zwroty na kartę; zwrot do portfela nie jest wypływem.
- **Porównanie:** z poprzednim okresem tej samej długości, a okres od pierwszego do ostatniego dnia miesiąca z całym poprzednim miesiącem.
- **Wykresy:** geometria w `packages/shared/src/charts` (skale, podziałki, słupki, mapa ciepła, pasek udziałów) daje kształty jako dane. Panel rysuje je komponentem React SVG (`components/admin/charts/chart.tsx`), a API zamienia na tekst SVG w HTML raportu (`chart-svg.ts`), więc wykres w panelu i w PDF wygląda tak samo, bez biblioteki wykresów i bez `dangerouslySetInnerHTML`. Kolory z `docs/projekt/tokens.json` (`color.chart`): słupki szare, poprzedni okres w betonie, kobalt tylko dla bieżącej wartości; przy każdym wykresie „Pokaż jako tabelę”.
- **PDF:** HTML z ucieczką znaków składany w API (`report-html.ts`), A4 pionowo albo poziomo według katalogu, pełny nagłówek na pierwszej stronie, powtarzany nagłówek tabeli, stopka „Strona X z N” w osobnym `footer.html`.

## 8.19. Eksport list
Od iteracji 8 ([ADR 0073](../adr/0073-eksport-list-do-xlsx-i-csv.md)): „Eksportuj” na każdej liście wzorca wysyła `POST /admin/{zasób}/export` z bieżącymi filtrami, wyszukiwaniem i sortowaniem oraz kolumnami z etykietami z `pl.json` panelu (API nie trzyma kopii etykiet).
- **Synchronicznie strumieniem:** bez zadania i pliku w magazynie; limit 50 000 wierszy (`422 LIST_EXPORT_LIMIT`, panel wyłącza przycisk przy większym `total`), telemetria 17 280.
- **Zasoby bazy:** eksport trzyma jedno połączenie z puli (wpis w dzienniku i liczba wierszy przed transakcją odczytu), najwyżej 3 eksporty naraz na instancję (`429 LIST_EXPORT_BUSY`), kolejne partie po 1000 bez `count(*)`.
- **Ochrona przed formułami:** tekst zaczynający się od `=`, `+`, `-`, `@`, tabulatora albo powrotu karetki dostaje apostrof, więc arkusz nie wykona wstrzykniętej formuły.
- **Formaty:** XLSX z typami komórek (kwoty z pól `money` jako liczby w złotych, daty Excela w czasie polskim, zamrożony nagłówek, autofiltr), CSV w UTF-8 z BOM, ze średnikiem i przecinkiem dziesiętnym.

## 8.20. Historia stanów hulajnogi
Od iteracji 8 ([ADR 0074](../adr/0074-historia-stanow-hulajnogi.md)): `scooter_status_history` zapisuje przedziały stanu i łączności. Wyzwalacz AFTER na `scooters` działa po wyzwalaczu `scooters_status` (więc widzi stan po automatycznym `MAINTENANCE`), zamyka otwarty przedział i otwiera nowy tylko przy faktycznej zmianie; powtórzony stan łączności z wiadomości `status` nie tworzy wiersza. Baza pilnuje jednego otwartego przedziału i braku nakładania (`EXCLUDE USING gist`).
- **Przyczyna przedziału** (przejazd, rezerwacja, zadanie, zgłoszenie, wpis operatora, brak telemetrii, system) i kategoria czasu (`fn_scooter_time_category`: brak łączności przykrywa stan) są w widoku `v_scooter_status_history`, nie w tabeli.
- **Wskaźniki:** wykorzystanie i dostępność liczą się względem czasu z historią poza wyłączeniem z ruchu; okres bez historii dostaje adnotację w opisie tabeli, a czas przejazdów sprzed historii wchodzi tylko do MTBF.

## 8.21. Dane historyczne
Od iteracji 8 ([ADR 0075](../adr/0075-dane-historyczne-do-demonstracji.md)): `pnpm db:history` generuje deterministycznie z ziarna 90 dób (ok. 200 przejazdów na dobę z rytmem dobowym i tygodniowym) na świeżej bazie po `SEED_SAMPLE_RENTALS=0 pnpm db:seed`. Wiersze mają jawne czasy, a kwoty, pozycje paragonów i salda liczy core, więc wyzwalacze bazy (ciągłość salda, tylko do dopisywania, geometria, stany) działają bez zmian. Generator nie przechodzi przez API ani procedury `sp_wallet_post` i `sp_issue_receipt`, dlatego na końcu 17 kontroli spójności sprawdza salda, paragony, płatności, zwroty, magazyn i historię stanów. Usunięcie danych to nowa baza.

## 8.22. Wydajność list panelu
Od iteracji 9 (grupa 11 poprawek, migracja 0020). Mechanizm list ([ADR 0031](../adr/0031-wzorzec-widoku-tabeli-w-panelu.md)) sortuje `pole desc nulls last` z kluczem `id` na końcu i liczy `total` tym samym warunkiem co stronę.
- **Indeks w porządku listy:** lista na dużej tabeli dostaje indeks zgodny z sortowaniem domyślnym, np. `(created_at DESC NULLS LAST, id)`. Indeks `DESC` bez `NULLS LAST` i bez `id` nie pasuje, więc baza wylicza widok listy dla wszystkich wierszy i dopiero sortuje (przejazdy 2,3 s, historia stanów 51 s na danych z 366 dni). Z pasującym indeksem czyta tylko jedną stronę.
- **Licznik z tabeli:** `ListSource.count` wskazuje tabelę główną widoku z kolumnami, które ma ona sama. Licznik idzie tamtędy, gdy każde pole filtra i wyszukiwania ma tam kolumnę. Wolno go podać tylko wtedy, gdy złączenia widoku nie zmieniają liczby wierszy: klucz obcy `NOT NULL` albo złączenie z co najwyżej jednym wierszem. Test w `db.test.ts` porównuje licznik listy z `count(*)` widoku.
- **Liczniki szybkich filtrów** (`facets`) dalej idą po widoku, bo grupują po polach wyliczanych.

## 8.23. Dostępność interfejsu
Od iteracji 9 ([ADR 0087](../adr/0087-dostepnosc-i-uzytecznosc-interfejsu.md), grupy 12–15 poprawek):
- **Kolory:** jedno źródło w `packages/shared/src/theme.ts` z testem kontrastu par w obu trybach (szczegóły w `CLAUDE.md`, „Kolory”).
- **Aplikacja:**
  - Stany ról przez atrybuty `aria-*`, bo react-native-web 0.21 pomija `accessibilityState`. Każdy wskaźnik ładowania ma nazwę, a cele dotykowe mają co najmniej 44 pt.
  - Duży tekst systemowy przełącza układ na kolumny i przewijanie (`useLargeText`), a animacje respektują ograniczenie ruchu (`useReducedMotion`).
  - Tekst rośnie najwyżej do 200%, a duże liczby nie rosną: `Text` i `TextInput` z `components/text`, import z `react-native` blokuje linter ([ADR 0088](../adr/0088-duzy-tekst-i-liczba-mnoga-w-aplikacji-natywnej.md)). Teksty z liczbą mnogą działają na iOS dzięki polyfillowi `Intl.PluralRules`.
  - Zmiany stanu przejazdu i komunikaty stref idą do czytnika przez `announce`.
  - Ekrany wymagające sesji czekają na jej odtworzenie (`useSessionGate`).
- **Łączność w aplikacji:** `lib/connection.ts` łączy nieudane żądania i zerwane gniazdo w jeden stan. Pasek „Brak połączenia” wyłącza działania wymagające serwera, a powrót połączenia odświeża dane ekranów.
- **Panel:**
  - Szuflady i okna to natywny `<dialog>` z zarządzaniem fokusem.
  - Grupy wyboru działają według wzorca `radiogroup` ze strzałkami.
  - Wynik zadań w tle (raport, wydruk) pokazuje region komunikatów w rogu, a stan gniazda opisuje tekst, nie sam kolor.
- **Pilnowanie:** `apps/web/test/quality.test.ts` (tłumaczenia, etykiety, tytuły, role i nazwy w aplikacji) i `pnpm a11y:scan` (axe-core w trzech klientach).

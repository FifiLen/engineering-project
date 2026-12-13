# ADR 0080: Sesja operatora przy każdym żądaniu

- **Status:** zaakceptowana
- **Data:** 2026-12-13

## Kontekst

[ADR 0035](0035-sesje-tokeny-i-straznik-uprawnien.md) wydaje token dostępu na 15 min z identyfikatorem sesji `sid`. Strażnik sprawdza podpis tokenu, a dla operatora także stan konta i uprawnienia z pamięci w instancji (`StaffPermissionsService`, 10 s). Nie sprawdza, czy sesja nadal istnieje.

Przegląd bezpieczeństwa (S8, średnie):
- **Token po wylogowaniu:** wylogowanie i „Unieważnij sesje” zostawiają token dostępu ważny jeszcze do 15 min.
- **Socket.IO:** bramka sprawdza token tylko przy połączeniu. Gniazdo działa więc po wygaśnięciu tokenu, po dezaktywacji konta i po odebraniu roli, potencjalnie godzinami. W API nie ma żadnego `disconnectSockets`.
- **Rozbieżność z ADR 0035:** ADR zapowiada, że dezaktywacja odcina od razu.

Odpowiedź autora na pytanie 5 planu iteracji 9 (27 listopada 2026):
- **operator:** sesja sprawdzana przy każdym żądaniu i przy połączeniu Socket.IO, z pamięcią podręczną czyszczoną przy unieważnieniu i dezaktywacji;
- **klient:** bez zmian.

Przegląd ICK (U16) dodaje: sesja panelu kończy się po 12 h (7 dni z „Zapamiętaj”) bez ostrzeżenia.

Sprawdzone 13 grudnia 2026:
- **Sesja w bazie:** `staff_sessions` ma `expires_at` (bezwzględny koniec sesji), `revoked_at` i `family_id`. Indeks `staff_sessions_staff_active_idx` obejmuje sesje nieunieważnione.
- **Pamięć uprawnień:** `StaffPermissionsService` trzyma stan 10 s (`TTL_MS`), a `invalidate(staffId)` czyści go po zmianie ról i dezaktywacji w tej instancji.
- **Bramka Socket.IO:** po połączeniu dołącza gniazdo do pokoju `staff:{id}` albo `user:{id}`. Pokoje `fleet`, `rentals`, `tickets`, `service` i `simulator` sprawdzają uprawnienie tylko przy subskrypcji.
- **Panel:** przy każdym ponownym połączeniu podaje bieżący token (`auth: (cb) => cb({ token: getAccessToken() })` w `apps/web/lib/realtime.ts`), a odświeża go po `401` z REST.
- **Pomiar Q6:** w ruchu operatorów najwięcej żądań idzie z mapy i list, kilka na sekundę na operatora.

## Rozważane opcje

1. **Krótszy token dostępu** (np. 2 min). Bez zmian w strażniku, ale więcej odświeżeń, a okno po wylogowaniu zostaje.
2. **Lista unieważnionych sesji w pamięci** (zdarzenie przy wylogowaniu). Szybka, ale nie widzi unieważnień z innej instancji ani sprzed restartu.
3. **Stan sesji z bazy przy każdym żądaniu, z pamięcią w instancji na 10 s i czyszczeniem przy zmianie.** Jedno zapytanie po kluczu głównym na sesję co 10 s. Unieważnienie w tej instancji działa od razu, w innych najpóźniej po 10 s, jak uprawnienia.

## Decyzja

Opcja 3.

### Żądania REST

- **Odczyt:** `StaffSessionStateService` czyta `revoked_at` i `expires_at` sesji `sid` (zapytanie po kluczu głównym) i trzyma wynik 10 s w tej samej pamięci co uprawnienia operatora.
- **Odmowa:** sesja unieważniona albo wygasła daje `401 SESSION_REVOKED`. Panel reaguje na ten kod jak na wylogowanie: przenosi na logowanie z adresem powrotu i komunikatem „Sesja została zakończona”.
- **Czyszczenie pamięci:** od razu w tej instancji przy:
  - wylogowaniu;
  - „Unieważnij sesje” (jedna albo wszystkie);
  - dezaktywacji;
  - zmianie adresu e-mail;
  - wykryciu ponownego użycia tokenu odświeżającego (unieważnienie rodziny).
- **Kolejność w strażniku:** sprawdzenie sesji idzie przed sprawdzeniem uprawnień.
- **Klient:** jego token zostaje bez sprawdzania sesji przy każdym żądaniu, według odpowiedzi na pytanie 5. Blokada klienta już wylogowuje, a aplikacja nie pokazuje cudzych danych.

### Socket.IO

- **Przy połączeniu:** bramka sprawdza ważność tokenu, stan konta (`active`) i sesję tak jak REST.
- **Zegar wygaśnięcia:** po połączeniu bramka ustawia zegar na `exp` tokenu. Po jego upływie rozłącza gniazdo z powodem `token_expired`, a panel łączy się ponownie z odświeżonym tokenem.
- **Rozłączanie od razu:** `server.in('staff:{id}').disconnectSockets(true)` przy:
  - unieważnieniu sesji (gniazda tej sesji);
  - dezaktywacji (wszystkie gniazda operatora);
  - zmianie ról (wszystkie, bo pokoje subskrypcji zależą od uprawnień).

  Panel łączy się ponownie i subskrybuje pokoje od nowa; brak uprawnienia daje odmowę subskrypcji jak dziś.
- **Pokój sesji:** gniazdo dołącza też do pokoju `session:{sid}`, żeby unieważnienie jednej sesji rozłączało tylko jej gniazda.
- **Klient:** blokada klienta rozłącza `user:{id}` (S8). Zegar wygaśnięcia dotyczy także gniazd klienta.
- **Kontrakt:** `asyncapi-realtime.yaml` w wersji 1.8.0 opisuje powody rozłączenia.

### Koniec sesji w panelu (U16)

- **Czas końca w odpowiedzi:** logowanie (`POST /admin/auth/totp`) i odświeżenie (`POST /admin/auth/refresh`) zwracają `sessionExpiresAt`.
- **Ostrzeżenie:** panel pokazuje je 5 min przed końcem z przyciskiem „Przedłuż sesję” (makieta `35-poprawki-jakosci/panel-sesja-wygasa`). Przycisk otwiera okno logowania z hasłem i kodem TOTP bez opuszczania strony.
- **Przedłużenie:** nowy punkt `POST /admin/auth/reauth` (zalogowany operator, hasło i kod TOTP, grupa limitu logowania z [ADR 0079](0079-limity-zadan-i-naglowki.md), ta sama blokada po 5 próbach) tworzy nową sesję na 12 h. W tej samej transakcji unieważnia starą i zapisuje wpis `staff.session_extended` w dzienniku. Jedno kliknięcie nie wystarczy, bo 12 h to granica zmiany operatora.
- **Po wygaśnięciu:** okno zostaje jako „Sesja wygasła” z tymi samymi polami zamiast przekierowania na logowanie. Żądania z `401` czekają, a dane formularzy zostają w pamięci strony.
- **Kilka kart:** ostrzeżenie i przedłużenie są uzgadniane przez `BroadcastChannel`. Odliczanie nie jest ogłaszane na bieżąco (`aria-live="off"`), a czytnik słyszy komunikat przy 5:00, 1:00 i po wygaśnięciu.
- **Niezapisane zmiany:** formularze nie tracą danych, bo stan strony zostaje. Gdy sesja jednak wygaśnie, strażnik niezapisanych zmian (ADR 0087) ostrzega przed przejściem do logowania.

### Lista sesji

Na liście sesji operatora bieżąca sesja ma oznaczenie „Ta sesja” i nie da się jej unieważnić przyciskiem z listy, tylko „Wyloguj”. To odłożona zmiana z pytania 10.

## Konsekwencje

Pozytywne:

- Wylogowanie, unieważnienie sesji i dezaktywacja działają od razu w tej instancji, także dla otwartych gniazd. Znika ryzyko „Unieważniona sesja działa do wygaśnięcia tokenu dostępu” z [arc42 §11](../arc42/11-ryzyka-i-dlug-techniczny.md) dla panelu.
- Gniazdo nie żyje dłużej niż token, więc odebrana rola przestaje działać po rozłączeniu.

Negatywne i ryzyka:

- Jedno zapytanie po kluczu głównym na operatora co 10 s. Ponowny pomiar Q6 pokaże, czy p95 się zmienia.
- Przy kilku instancjach unieważnienie w innej instancji działa po 10 s, a gniazda w innych instancjach rozłącza dopiero zegar `exp`. Do skalowania potrzebny jest adapter Socket.IO z magazynem wspólnym (Redis), opisany w ADR 0033.
- Panel łączy się ponownie co najwyżej raz na 15 min na gniazdo. To krótka przerwa w zdarzeniach, którą lista nadrabia ponownym pobraniem po połączeniu.

## Powiązane

[ADR 0035](0035-sesje-tokeny-i-straznik-uprawnien.md), [ADR 0076](0076-domkniecie-macierzy-operacji.md), [ADR 0079](0079-limity-zadan-i-naglowki.md), [ADR 0086](0086-dziennik-zdarzen-bezpieczenstwa-i-logi.md), [ADR 0087](0087-dostepnosc-i-uzytecznosc-interfejsu.md); przegląd bezpieczeństwa S8; przegląd ICK U16; [plan iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md), pytania 5 i 10.

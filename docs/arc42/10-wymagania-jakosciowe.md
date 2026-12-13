# 10. Wymagania jakościowe

Cele potwierdzamy pomiarem według [ADR 0077](../adr/0077-metoda-testow-wydajnosci.md):
- pakiet `tools/load` na bazie `hulajnogi_load` (501 hulajnóg, 366 dni po 400 przejazdów);
- API z buildu, a w tle 500 hulajnóg z symulatora;
- każdy scenariusz 3 razy, w tabeli mediana przebiegów;
- wyniki przebiegów w [`docs/obrona/pomiary/`](../obrona/pomiary/README.md).

Generator obciążenia, symulator i API działają na jednym komputerze (Apple M1 Pro, 32 GB), więc wyniki są zachowawcze. Nieosiągnięty cel zostaje w tabeli z wynikiem, a działanie opisuje [§11](11-ryzyka-i-dlug-techniczny.md).

| ID | Cecha | Scenariusz | Cel | Wynik | Metoda | Data |
|---|---|---|---|---|---|---|
| Q1 | Spójność | Dwóch użytkowników jednocześnie próbuje wypożyczyć tę samą hulajnogę | Dokładnie jeden przejazd zostaje utworzony | Osiągnięty: 50 z 50 rund z jedną rezerwacją, pozostałe 950 żądań `409 SCOOTER_UNAVAILABLE`, bez `5xx` | `load:run q1`: 20 równoczesnych rezerwacji tej samej hulajnogi, 50 rund | 2026-11-27 |
| Q2 | Spójność | Stripe dostarcza ten sam webhook trzy razy | Saldo zwiększone tylko raz | Osiągnięty: 50 z 50 płatności z jednym wpisem księgi, powtórzenia przyjęte (`200`) i policzone w `deliveries` | `load:run q2`: 50 doładowań BLIK na atrapie operatora, każde zdarzenie wysłane jeszcze 2 razy z podpisem | 2026-11-27 |
| Q3 | Responsywność | Użytkownik zatwierdza odblokowanie | Stan `ACTIVE` w aplikacji w czasie poniżej 2 s (p95) | Osiągnięty: p95 77 ms | `load:run q3`: 30 przejazdów, czas od `POST /rentals` do `rental.updated` z `ACTIVE` (komenda `unlock` i potwierdzenie z symulatora) | 2026-11-27 |
| Q4 | Responsywność | Hulajnoga zmienia pozycję | Pozycja widoczna na mapie panelu w czasie poniżej 2 s | Osiągnięty: p95 1095 ms, w tym okno zbierania telemetrii 1 s (`TELEMETRY_FLUSH_MS`) | `load:run q4`: opóźnienie `fleet.updates` w pokoju `fleet` względem czasu odczytu, 500 hulajnóg | 2026-11-27 |
| Q5 | Wydajność | 500 hulajnóg wysyła telemetrię co 5 s | Brak rosnącego opóźnienia przetwarzania przez 30 min | Osiągnięty: p95 ostatniego okna 1095 ms (zmiana wobec pierwszego −1%), brakujące odczyty 0,02%, pamięć API bez wzrostu | `load:run q5`: 30 min w oknach po 5 min; progi: wzrost p95 ≤ 20%, braki ≤ 0,1%, RSS ≤ +25% | 2026-11-27 |
| Q6 | Wydajność | Główne zapytania REST | Czas odpowiedzi poniżej 300 ms (p95) | Nieosiągnięty: p95 427 ms łącznie przy 241 żądaniach/s z limitem żądań (ADR 0079) i sesją operatora sprawdzaną przy każdym żądaniu (ADR 0080); bez odpowiedzi `429` i `5xx`. Wcześniej 421 ms (sam limit, 248 żądań/s) i 443 ms (bez obu, 245 żądań/s). Najwolniejsze `GET /admin/dashboard/summary` 598 ms, `GET /me/wallet` 536 ms, `GET /admin/rentals` 526 ms | `load:run q6`: autocannon, 50 połączeń przez 3 min, 70% klient (50 kont) / 30% panel (10 operatorów), przy tle Q5 | 2026-12-13 |
| Q7 | Odporność | Hulajnoga traci łączność w trakcie jazdy | Status offline w panelu w czasie poniżej 30 s, trasa uzupełniona po powrocie | Częściowo: zamknięte gniazdo 113 ms; zerwanie sieci 88 s przy keepalive 60 s (cel wymaga keepalive 15 s z pytania 3 planu iteracji 9). Uzupełnienie trasy: odczyty `buffered` w teście `telemetry-admin.e2e` | `load:run q7`: hulajnoga pomiarowa w osobnym procesie, zamknięcie gniazda i `SIGSTOP` | 2026-11-27 |
| Q8 | Odporność | Hulajnoga nie potwierdza odblokowania | Przejazd przechodzi do `UNLOCK_FAILED` po 10 s, bez opłaty | Osiągnięty: 30 z 30 przejazdów, najdłużej 11,2 s (limit 12 s z odpytywaniem kolejki), 0 opłat | `load:run q8`: 30 odblokowań przy `control silent` | 2026-11-27 |
| Q9 | Bezpieczeństwo | Próba zgadywania kodu SMS, po kolei i równolegle | Blokada po 5 nieudanych próbach, także przy równoległych żądaniach | Osiągnięty: piąta i szósta próba `401 OTP_ATTEMPTS_EXCEEDED`; z 50 równoległych kodów ocenione 4 (`OTP_INVALID`), reszta `OTP_ATTEMPTS_EXCEEDED`, licznik w bazie 5 (od iteracji 9, migracja 0016) | `load:run q9 [--parallel 50]` | 2026-12-13 |
| R1 | Wydajność | Podgląd raportu za 366 dni (D4 iteracji 9) | p95 poniżej 3 s | Nieosiągnięty dla 2 z 6 raportów: `users` 7,5 s, `fleet_usage` 3,1 s; pozostałe 0,3–2,7 s | `load:run reports`: każdy raport 10 razy za 30 i 366 dni z porównaniem okresu | 2026-11-27 |
| R2 | Wydajność | Migawka zadania eksportu raportu (D4) | Poniżej 45 s | Osiągnięty: najdłużej 7,7 s (`users`), PDF i XLSX bez błędów | `load:run reports`: eksport PDF i XLSX każdego raportu za 366 dni | 2026-11-27 |
| R3 | Wydajność | Równoległe eksporty list (ADR 0073) | 3 pliki, czwarty `429 LIST_EXPORT_BUSY`, bez `5xx` | Osiągnięty: 3 pliki po 43 302 wiersze w 56 s, lista panelu w trakcie p95 78 ms | `load:run exports`: 4 eksporty przejazdów z 100 dni naraz | 2026-11-27 |

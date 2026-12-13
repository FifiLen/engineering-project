# Pomiary wydajności i jakości

Metoda: [ADR 0077](../../adr/0077-metoda-testow-wydajnosci.md). Plik generuje `pnpm load:report` z wyników w tym katalogu; nie edytować ręcznie.

Środowisko: Apple M1 Pro (8 rdzeni), 32 GB, macOS 27.0.1, Node v24.22.2, Docker 28.5.1. Generator obciążenia, symulator i API na tym samym komputerze.

| Scenariusz | Ocena | Wynik (mediana) | Cel | Zaliczone przebiegi | Commit, data |
|---|---|---|---|---|---|
| Q1 równoległa rezerwacja | rundy z dokładnie jedną rezerwacją | 50 | = 50 | 3/3 | 72a01ff (zmiany), 2026-11-27 |
|  | odrzucenia inne niż SCOOTER_UNAVAILABLE | brak | brak |  |  |
|  | odpowiedzi 5xx | 0 | = 0 |  |  |
| Q2 powtórzony webhook | płatności z dokładnie jednym wpisem księgi | 50 | = 50 | 3/3 | 72a01ff (zmiany), 2026-11-27 |
|  | doładowania bez SUCCEEDED | 0 | = 0 |  |  |
|  | błędy ponownych webhooków | 0 | = 0 |  |  |
| Q3 czas odblokowania | p95 odblokowania [ms] | 76.7 | < 2000 | 3/3 | 72a01ff (zmiany), 2026-11-27 |
|  | przejazdy bez ACTIVE | 0 | = 0 |  |  |
| Q4 opóźnienie pozycji w panelu | p95 opóźnienia pozycji [ms] | 1095 | < 2000 | 3/3 | 72a01ff (zmiany), 2026-11-27 |
| Q5 telemetria 500 hulajnóg przez 30 min | flota wysyłająca telemetrię | 500 | ≥ 500 | 3/3 | 72a01ff (zmiany), 2026-11-27 |
|  | p95 ostatniego okna [ms] | 1095 | < 2000 |  |  |
|  | wzrost p95 ostatniego okna wobec pierwszego | -1% | ≤ 20% |  |  |
|  | brakujące odczyty | 0.02% | ≤ 0,1% |  |  |
|  | wzrost pamięci API (ostatnie 5 min wobec pierwszych) | -19% | ≤ +25% |  |  |
| Q6 czasy odpowiedzi REST | p95 wszystkich żądań [ms] | 426.8 | < 300 | 0/3 | 074886f (zmiany), 2026-12-13 |
|  | p95 najwolniejszego punktu (GET /admin/dashboard/summary) [ms] | 598.4 | < 300 |  |  |
|  | odpowiedzi 5xx | 0 | = 0 |  |  |
|  | odpowiedzi 429 (limit żądań) | 0 | = 0 |  |  |
|  | błędy połączeń i przekroczenia czasu | 0 | = 0 |  |  |
| Q7 wykrycie utraty łączności | zamknięte gniazdo → offline [ms] | 113 | < 30000 | 0/3 | 72a01ff (zmiany), 2026-11-27 |
|  | zerwanie sieci (SIGSTOP) → offline [ms] | 88275 | < 30000 |  |  |
| Q8 brak potwierdzenia odblokowania | przejazdy zakończone UNLOCK_FAILED | 30 | = 30 | 3/3 | 72a01ff (zmiany), 2026-11-27 |
|  | najdłuższy czas do UNLOCK_FAILED [ms] | 11199.8 | ≤ 12000 |  |  |
|  | opłaty za nieudane odblokowania | 0 | = 0 |  |  |
| Q9 zgadywanie kodu SMS | piąta błędna próba | 401 OTP_ATTEMPTS_EXCEEDED | OTP_ATTEMPTS_EXCEEDED | 3/3 | 9e0c942 (zmiany), 2026-12-13 |
|  | szósta próba | 401 OTP_ATTEMPTS_EXCEEDED | bez sukcesu (4xx) |  |  |
|  | ocenione kody z 50 równoległych (OTP_INVALID) | 4 | ≤ 4 |  |  |
|  | udane próby w serii równoległej | 0 | = 0 |  |  |
|  | licznik prób kodu w bazie | 5 | = 5 |  |  |
| Raporty na 366 dniach | p95 podglądu za 366 dni, najwolniejszy (revenue) [ms] | 2734.6 | < 3000 | 2/3 | 584b6f4 (zmiany), 2026-12-13 |
|  | błędy podglądu | 0 | = 0 |  |  |
|  | eksporty bez SUCCEEDED | brak | brak |  |  |
|  | najdłuższe zadanie eksportu [ms] | 2765 | < 45000 (limit migawki) |  |  |
| Równoległe eksporty list | wiersze w eksporcie | 43302 | ≤ 50 000 | 3/3 | 72a01ff (zmiany), 2026-11-27 |
|  | pliki XLSX | 3 | = 3 |  |  |
|  | odpowiedzi 429 LIST_EXPORT_BUSY | 1 | = 1 |  |  |
|  | odpowiedzi 5xx | 0 | = 0 |  |  |

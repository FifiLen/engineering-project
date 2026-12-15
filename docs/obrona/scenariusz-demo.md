# Scenariusz demo na obronę (szkic)

Szkic z [planu iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md) (sekcja „Scenariusz demo”) z instrukcją uruchomienia bazy demonstracyjnej ([ADR 0082](../adr/0082-baza-demonstracyjna.md)). Ostateczną kolejność i czasy autor ustala po próbie generalnej.

## 1. Przygotowanie (dzień albo dwa przed obroną)

Historia z generatora kończy się w dniu przygotowania bazy, a pulpit i raporty liczą okresy od dziś. Dlatego bazę tworzymy krótko przed obroną, a nie tygodnie wcześniej.

1. Uruchom infrastrukturę i przygotuj bazę (około 30 s; `--force` usuwa poprzednią bazę demonstracyjną):

   ```bash
   pnpm infra:up
   ```

   ```bash
   pnpm demo:prepare --force
   ```

   Polecenie robi kolejno:
   - zakłada `hulajnogi_demo` i wykonuje migracje;
   - wgrywa dane startowe z 40 hulajnogami;
   - generuje 90 dób historii z ziarnem 2026 i sprawdza spójność (17 kontroli);
   - zakłada klienta pokazowego i odświeża konta brokera MQTT;
   - wypisuje cztery linki aktywacji.

   Baza robocza `hulajnogi` zostaje nietknięta.

2. Zbuduj API i panel (panel z adresem API `http://localhost:3001`, domyślnym):

   ```bash
   pnpm --filter @hulajnogi/api build
   ```

   ```bash
   pnpm --filter @hulajnogi/web build
   ```

3. Uruchom konfiguracje z `.claude/launch.json` w tej kolejności:

   | Konfiguracja | Adres | Co robi |
   |---|---|---|
   | `demo-api` | http://localhost:3001 | API z MQTT i kolejką zadań na `hulajnogi_demo` |
   | `demo-simulator` | | 40 hulajnóg z własnym plikiem stanu (`apps/simulator/.state/fleet-demo.json`) |
   | `demo-web` | http://localhost:3002 | panel `/admin` i strona promocyjna |
   | `demo-mobile-web` | http://localhost:8082 | wersja web aplikacji (zapasowo) |
   | `mobile-metro` | 8081 | Metro dla development build w symulatorze iOS |

   Na tym samym porcie nie mogą działać naraz `api` i `api-local` (konto MQTT `backend`) ani `simulator` (te same numery hulajnóg).

   Linki do sprawdzenia:
   - panel: http://localhost:3002/admin
   - strona: http://localhost:3002
   - aplikacja web: http://localhost:8082

4. Aktywuj konta operatorów z linków z kroku 1 (hasło i TOTP w aplikacji uwierzytelniającej). Link działa raz i jest ważny 72 h. Nowe linki dla kont jeszcze bez hasła daje:

   ```bash
   pnpm demo:prepare --links
   ```

   | Rola | Konto |
   |---|---|
   | Administrator | Katarzyna Wójcik, `administrator@demo.hulajnogi.local` |
   | Dyspozytor | Marta Wiśniewska, `dyspozytor@demo.hulajnogi.local` |
   | Serwisant | Tomasz Nowak, `serwisant@demo.hulajnogi.local` |
   | Redaktor | Joanna Lis, `redaktor@demo.hulajnogi.local` |

5. Zaloguj Administratora i Dyspozytora przed obroną, każdego w osobnym profilu przeglądarki. Ciasteczko odświeżania panelu jest wspólne dla portów `localhost`, więc dwie sesje w jednym profilu się mieszają. Wtedy na obronie nie liczą się logowania operatorów do limitu 10 na minutę.

6. Klient pokazowy: Aleksandra Nowicka, `+48 199 000 001`, 50 zł w portfelu, zgody na obowiązujące dokumenty. Kod SMS jest w logu `demo-api` (tryb deweloperski). Do pokazu rejestracji użyj nowego numeru z prefiksem `+48`.

7. Położenie symulatora iOS na Rynku:

   ```bash
   xcrun simctl location booted set 50.09554,18.54203
   ```

Sprawdzenie przed wejściem na salę:
- mapa floty pokazuje 40 hulajnóg online;
- pulpit ma wykresy z 90 dni;
- raport przychodów za październik ma dane;
- aplikacja widzi hulajnogi „W pobliżu”.

## 2. Klient (4 min)

W development build iOS (zapasowo w wersji web na 8082):

1. Rejestracja kodem SMS (nowy numer) ze zgodą na regulamin i potwierdzeniem wieku.
2. Doładowanie portfela BLIK-iem na atrapie operatora płatności.
3. Rezerwacja hulajnogi przy Rynku i odblokowanie (komenda MQTT z potwierdzeniem z tematu hulajnogi).
4. Jazda przez strefę wolnej jazdy „Okolice Rynku” (S-01, 10 km/h): komunikat strefy i ograniczenie prędkości.
5. Zakończenie w strefie parkowania (np. P-01 Rynek albo P-02 Dworzec PKP).
6. Paragon w aplikacji i jako PDF.

## 3. Dyspozytor (4 min)

W panelu jako Marta Wiśniewska:

1. Pulpit i mapa floty na żywo (hulajnoga klienta z kroku 2 w ruchu).
2. Symulator → `control silent` na wybranej hulajnodze: po czasie bez łączności pojawia się zgłoszenie automatyczne `OFFLINE`.
3. „Zakończ zdalnie” przejazdu (potwierdzenie w oknie).
4. Zgłoszenie klienta ze zdjęciem (z aplikacji: „Zgłoś problem”), zadanie serwisowe z częścią z magazynu (jako Serwisant albo Administrator).
5. Zamknięcie zadania i powrót hulajnogi do floty (`AVAILABLE`).

## 4. Administrator (4 min)

W panelu jako Katarzyna Wójcik:

1. Zmiana uprawnień roli Dyspozytor na żywo: odebranie uprawnienia sprawia, że w drugim profilu przeglądarki panel Dyspozytora ukrywa pozycję, a API odpowiada `403`.
2. Nowa wersja cennika. Przejazd rozpoczęty wcześniej zostaje na starej wersji.
3. Zmiana treści strony (Treści → bloki) i odświeżenie strony promocyjnej.
4. Nowa wersja szablonu wydruku w Wordzie (DOCX z katalogu znaczników), aktywacja i wydruk karty hulajnogi.

## 5. Analityka (3 min)

1. Analiza → Raporty: raport przychodów za październik z porównaniem z poprzednim okresem.
2. Eksport PDF i XLSX (powiadomienie `report.ready`).
3. Eksport listy z filtrami (np. przejazdy z ostatnich 7 dni).
4. Dziennik audytu: wpisy z kroków 3–5, w tym zmiana roli i eksport.

## 6. Jakość (na pytania komisji)

- Wyniki pomiarów: `docs/obrona/pomiary/` i arc42 §10.
- Odrzucenie fałszywej telemetrii przez broker: konto hulajnogi nie może publikować na temat innej hulajnogi (ADR 0078, `mqtt-acl.integration.test.ts`).
- `429` po serii logowań: kilkanaście prób kodu SMS albo logowania operatora w ciągu minuty (ADR 0079).
- Przegląd dostępności: `docs/obrona/ick.md`.
- Spis widoków (po nazwie marki, krok 7 planu).

## Po obronie

Zatrzymaj konfiguracje `demo-*`. Baza `hulajnogi_demo` i plik stanu symulatora mogą zostać; następne `pnpm demo:prepare --force` tworzy je od nowa.

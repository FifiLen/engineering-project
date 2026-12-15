# Przegląd dostępności axe-core: podsumowanie

Wygenerowane przez `pnpm a11y:scan` (2026-12-15 11:28 UTC), commit `07e1bca` ze zmianami w katalogu roboczym, axe-core 4.14.1, Chrome 159.0.8154.59. Szczegóły i przykłady elementów w pliku JSON obok; opis i ocena w [zestawieniu ICK](../../ick.md).

## Trasy

| Klient | Tryb | Sprawdzone | Pominięte | Błąd | Bez naruszeń |
|---|---|---|---|---|---|
| panel | light | 77 | 0 | 0 | 74 |
| panel | dark | 77 | 0 | 0 | 74 |
| site | light | 6 | 0 | 0 | 6 |
| site | dark | 6 | 0 | 0 | 6 |
| mobile | light | 38 | 0 | 0 | 0 |
| mobile | dark | 38 | 0 | 0 | 0 |

## Naruszenia według reguły

| Reguła | Wpływ | Kryteria | Trasy | Elementy | Tryby |
|---|---|---|---|---|---|
| [`target-size`](https://dequeuniversity.com/rules/axe/4.14/target-size?application=axeAPI) | serious | wcag22aa, wcag258 | 1 | 4 | light, dark |
| [`label-content-name-mismatch`](https://dequeuniversity.com/rules/axe/4.14/label-content-name-mismatch?application=axeAPI) | serious | wcag21a, wcag253 | 1 | 2 | light, dark |
| [`region`](https://dequeuniversity.com/rules/axe/4.14/region?application=axeAPI) | moderate | best-practice | 40 | 322 | light, dark |
| [`landmark-one-main`](https://dequeuniversity.com/rules/axe/4.14/landmark-one-main?application=axeAPI) | moderate | best-practice | 2 | 4 | light, dark |
| [`page-has-heading-one`](https://dequeuniversity.com/rules/axe/4.14/page-has-heading-one?application=axeAPI) | moderate | best-practice | 1 | 2 | light, dark |
| [`aria-allowed-role`](https://dequeuniversity.com/rules/axe/4.14/aria-allowed-role?application=axeAPI) | minor | best-practice | 1 | 2 | light, dark |

## Trasy z naruszeniami

| Klient | Trasa | Tryb | Reguły (elementy) |
|---|---|---|---|
| mobile | `/` | light | `region` (1) |
| mobile | `/` | dark | `region` (1) |
| mobile | `/cennik` | light | `region` (4) |
| mobile | `/cennik` | dark | `region` (4) |
| mobile | `/dane` | light | `region` (5) |
| mobile | `/dane` | dark | `region` (5) |
| mobile | `/dokument/[slug]` | light | `region` (3) |
| mobile | `/dokument/[slug]` | dark | `region` (3) |
| mobile | `/hulajnoga/[number]` | light | `region` (2) |
| mobile | `/hulajnoga/[number]` | dark | `region` (2) |
| mobile | `/kod` | light | `region` (5) |
| mobile | `/kod` | dark | `region` (5) |
| mobile | `/lokalizacja` | light | `region` (2) |
| mobile | `/lokalizacja` | dark | `region` (2) |
| mobile | `/mapa` | light | `region` (1) |
| mobile | `/mapa` | dark | `region` (1) |
| mobile | `/numer` | light | `region` (3) |
| mobile | `/numer` | dark | `region` (3) |
| mobile | `/paragon/[id]` | light | `region` (3) |
| mobile | `/paragon/[id]` | dark | `region` (3) |
| mobile | `/platnosc/[id]` | light | `region` (5) |
| mobile | `/platnosc/[id]` | dark | `region` (5) |
| mobile | `/podsumowanie/[id]` | light | `region` (9) |
| mobile | `/podsumowanie/[id]` | dark | `region` (9) |
| mobile | `/pomoc` | light | `region` (9) |
| mobile | `/pomoc` | dark | `region` (9) |
| mobile | `/portfel` | light | `region` (13) |
| mobile | `/portfel` | dark | `region` (13) |
| mobile | `/portfel/doladowanie` | light | `region` (5) |
| mobile | `/portfel/doladowanie` | dark | `region` (5) |
| mobile | `/portfel/karta` | light | `region` (5) |
| mobile | `/portfel/karta` | dark | `region` (5) |
| mobile | `/powiadomienia` | light | `region` (1) |
| mobile | `/powiadomienia` | dark | `region` (1) |
| mobile | `/profil` | light | `region` (3) |
| mobile | `/profil` | dark | `region` (3) |
| mobile | `/profil/dane` | light | `region` (3) |
| mobile | `/profil/dane` | dark | `region` (3) |
| mobile | `/profil/historia` | light | `region` (4) |
| mobile | `/profil/historia` | dark | `region` (4) |
| mobile | `/profil/moje-dane` | light | `region` (9) |
| mobile | `/profil/moje-dane` | dark | `region` (9) |
| mobile | `/profil/platnosci` | light | `region` (4) |
| mobile | `/profil/platnosci` | dark | `region` (4) |
| mobile | `/profil/ustawienia` | light | `region` (7) |
| mobile | `/profil/ustawienia` | dark | `region` (7) |
| mobile | `/profil/usun` | light | `region` (4) |
| mobile | `/profil/usun` | dark | `region` (4) |
| mobile | `/przejazd` | light | `region` (1) |
| mobile | `/przejazd` | dark | `region` (1) |
| mobile | `/skan` | light | `region` (2) |
| mobile | `/skan` | dark | `region` (2) |
| mobile | `/szukaj` | light | `region` (1) |
| mobile | `/szukaj` | dark | `region` (1) |
| mobile | `/telefon` | light | `region` (5) |
| mobile | `/telefon` | dark | `region` (5) |
| mobile | `/witaj` | light | `region` (1) |
| mobile | `/witaj` | dark | `region` (1) |
| mobile | `/zablokowane` | light | `region` (1) |
| mobile | `/zablokowane` | dark | `region` (1) |
| mobile | `/zaleglosc/[id]` | light | `region` (2) |
| mobile | `/zaleglosc/[id]` | dark | `region` (2) |
| mobile | `/zasady` | light | `region` (6) |
| mobile | `/zasady` | dark | `region` (6) |
| mobile | `/zdjecie/[id]` | light | `region` (3) |
| mobile | `/zdjecie/[id]` | dark | `region` (3) |
| mobile | `/zglos` | light | `region` (6) |
| mobile | `/zglos` | dark | `region` (6) |
| mobile | `/zglos/wyslane` | light | `region` (5) |
| mobile | `/zglos/wyslane` | dark | `region` (5) |
| mobile | `/zgloszenia` | light | `label-content-name-mismatch` (1), `region` (2) |
| mobile | `/zgloszenia` | dark | `label-content-name-mismatch` (1), `region` (2) |
| mobile | `/zgloszenie/[id]` | light | `region` (10) |
| mobile | `/zgloszenie/[id]` | dark | `region` (10) |
| mobile | `/zgody` | light | `region` (2) |
| mobile | `/zgody` | dark | `region` (2) |
| panel | `/admin/mapa` | light | `landmark-one-main` (1), `page-has-heading-one` (1), `region` (2) |
| panel | `/admin/mapa` | dark | `landmark-one-main` (1), `page-has-heading-one` (1), `region` (2) |
| panel | `/admin/strefy` | light | `landmark-one-main` (1), `region` (2), `target-size` (2) |
| panel | `/admin/strefy` | dark | `landmark-one-main` (1), `region` (2), `target-size` (2) |
| panel | `/admin/tresci` | light | `aria-allowed-role` (1) |
| panel | `/admin/tresci` | dark | `aria-allowed-role` (1) |

## Klawiatura (panel i strona, tryb jasny)

Przejście klawiszem Tab, najwyżej 80 przystanków na trasę. Trasy: 83; pierwszy przystanek to odnośnik do treści: 0.

| Klient | Trasa | Przystanki | Bez widocznego fokusu | Bez nazwy | Pierwszy przystanek |
|---|---|---|---|---|---|
| panel | `/admin` | 35 | 0 | 0 | a: Pulpit |
| panel | `/admin/aktywacja` | 0+ | 0 | 0 |  |
| panel | `/admin/cennik` | 24 | 0 | 0 | a: Pulpit |
| panel | `/admin/cennik/nowa` | 39 | 0 | 0 | a: Pulpit |
| panel | `/admin/czesci` | 63 | 0 | 0 | a: Pulpit |
| panel | `/admin/czesci/[id]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/czesci/nowy` | 29 | 0 | 0 | a: Pulpit |
| panel | `/admin/czesci/ruchy` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/dziennik` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/dziennik/[id]` | 20 | 0 | 0 | a: Pulpit |
| panel | `/admin/flota` | 80+ | 0 | 0 | a: Pulpit |
| panel | `/admin/flota/[id]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/flota/komendy` | 80+ | 0 | 0 | a: Pulpit |
| panel | `/admin/flota/nowy` | 28 | 0 | 0 | a: Pulpit |
| panel | `/admin/flota/telemetria` | 30 | 0 | 0 | a: Pulpit |
| panel | `/admin/klienci` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/klienci/[id]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/klienci/[id]/portfel` | 35 | 0 | 0 | a: Pulpit |
| panel | `/admin/klienci/kody-sms` | 42 | 0 | 0 | a: Pulpit |
| panel | `/admin/klienci/sesje` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/klienci/zgody` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/logowanie` | 3 | 0 | 0 | input: Hasło |
| panel | `/admin/mapa` | 33 | 0 | 0 | a: Pulpit |
| panel | `/admin/modele` | 37 | 0 | 0 | a: Pulpit |
| panel | `/admin/modele/[id]` | 33 | 0 | 0 | a: Pulpit |
| panel | `/admin/modele/nowy` | 32 | 0 | 0 | a: Pulpit |
| panel | `/admin/operatorzy` | 47 | 0 | 0 | a: Pulpit |
| panel | `/admin/operatorzy/[id]` | 24 | 0 | 0 | a: Pulpit |
| panel | `/admin/operatorzy/nowy` | 27 | 0 | 0 | a: Pulpit |
| panel | `/admin/operatorzy/sesje` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/operatorzy/zaproszenia` | 41 | 0 | 0 | a: Pulpit |
| panel | `/admin/platnosci` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/platnosci/[id]` | 22 | 0 | 0 | a: Pulpit |
| panel | `/admin/platnosci/klienci-operatora` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/platnosci/ksiega` | 80+ | 0 | 0 | a: Pulpit |
| panel | `/admin/platnosci/metody` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/platnosci/paragony` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/platnosci/paragony/[id]` | 23 | 0 | 0 | a: Pulpit |
| panel | `/admin/platnosci/portfele` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/platnosci/webhooki` | 40 | 0 | 0 | a: Pulpit |
| panel | `/admin/platnosci/zwroty` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/powiadomienia` | 39 | 0 | 0 | a: Pulpit |
| panel | `/admin/powiadomienia/tokeny` | 31 | 0 | 0 | a: Pulpit |
| panel | `/admin/powiadomienia/wyslane` | 34 | 0 | 0 | a: Pulpit |
| panel | `/admin/przejazdy` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/przejazdy/[id]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/przejazdy/zdarzenia` | 80+ | 0 | 0 | a: Pulpit |
| panel | `/admin/raporty` | 38 | 0 | 0 | a: Pulpit |
| panel | `/admin/raporty/[kod]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/raporty/definicje` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/raporty/definicje/[kod]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/raporty/historia` | 42 | 0 | 0 | a: Pulpit |
| panel | `/admin/role` | 44 | 0 | 0 | a: Pulpit |
| panel | `/admin/role/[id]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/role/nowy` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/strefy` | 55 | 0 | 0 | a: Pulpit |
| panel | `/admin/strefy/obecnosc` | 35 | 0 | 0 | a: Pulpit |
| panel | `/admin/strefy/sterowanie` | 32 | 0 | 0 | a: Pulpit |
| panel | `/admin/symulator` | 22 | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci` | 31 | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/aktualnosci` | 43 | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/aktualnosci/nowy` | 68 | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/bloki` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/bloki/[key]` | 29 | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/faq` | 80+ | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/firma` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/media` | 37 | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/wersje/[id]` | 21 | 0 | 0 | a: Pulpit |
| panel | `/admin/uprawnienia` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/wydruki` | 38 | 0 | 0 | a: Pulpit |
| panel | `/admin/wydruki/szablony/[id]` | 30 | 0 | 0 | a: Pulpit |
| panel | `/admin/wydruki/wygenerowane` | 39 | 0 | 0 | a: Pulpit |
| panel | `/admin/zadania` | 41 | 0 | 0 | a: Pulpit |
| panel | `/admin/zadania/[id]` | 23 | 0 | 0 | a: Pulpit |
| panel | `/admin/zadania/nowy` | 12 | 0 | 0 | button: Znajdź |
| panel | `/admin/zgloszenia` | 46 | 0 | 0 | a: Pulpit |
| panel | `/admin/zgloszenia/[id]` | 29 | 0 | 0 | a: Pulpit |
| site | `/` | 35 | 0 | 0 | a: [nazwa] |
| site | `/[slug]` | 30 | 0 | 0 | a: [nazwa] |
| site | `/[slug]/wersja/[n]` | 30 | 0 | 0 | a: [nazwa] |
| site | `/aktualnosci` | 23 | 0 | 0 | a: [nazwa] |
| site | `/aktualnosci/[slug]` | 24 | 0 | 0 | a: [nazwa] |
| site | `/h/[number]` | 23 | 0 | 0 | a: [nazwa] |

## Cele dotykowe (aplikacja w wersji web, 390 × 844, tryb jasny)

Rozmiar widocznego elementu: wersja web pomija `hitSlop`, więc na telefonie cel może być większy.

| Trasa | Elementy | Poniżej 44 px | Poniżej 24 px | Przykłady |
|---|---|---|---|---|
| `/` | 2 | 0 | 0 |  |
| `/cennik` | 1 | 0 | 0 |  |
| `/dane` | 7 | 2 | 2 | Imię (308×20); E-mail (opcjonalnie) (308×20) |
| `/dokument/[slug]` | 1 | 0 | 0 |  |
| `/hulajnoga/[number]` | 2 | 0 | 0 |  |
| `/kod` | 4 | 0 | 0 |  |
| `/lokalizacja` | 2 | 0 | 0 |  |
| `/mapa` | 7 | 3 | 3 | OpenFreeMap (77×14); © OpenMapTiles (91×14); OpenStreetMap (85×14) |
| `/numer` | 4 | 1 | 1 | Numer hulajnogi (295×20) |
| `/paragon/[id]` | 2 | 0 | 0 |  |
| `/platnosc/[id]` | 2 | 0 | 0 |  |
| `/podsumowanie/[id]` | 6 | 3 | 3 | OpenFreeMap (77×14); © OpenMapTiles (91×14); OpenStreetMap (85×14) |
| `/pomoc` | 18 | 0 | 0 |  |
| `/portfel` | 26 | 1 | 0 | Cennik (64×34) |
| `/portfel/doladowanie` | 8 | 1 | 0 | Kwota doładowania w złotych (33×52) |
| `/portfel/karta` | 6 | 4 | 4 | Numer karty (316×20); Ważna do (166×20); CVC (104×20) |
| `/powiadomienia` | 7 | 3 | 3 | OpenFreeMap (77×14); © OpenMapTiles (91×14); OpenStreetMap (85×14) |
| `/profil` | 10 | 0 | 0 |  |
| `/profil/dane` | 4 | 2 | 2 | Imię (316×20); E-mail (opcjonalnie) (316×20) |
| `/profil/historia` | 101 | 0 | 0 |  |
| `/profil/moje-dane` | 2 | 0 | 0 |  |
| `/profil/platnosci` | 3 | 0 | 0 |  |
| `/profil/ustawienia` | 11 | 4 | 0 | Koniec rezerwacji (51×31); Paragony po przejeździe (51×31); Promocje (51×31) |
| `/profil/usun` | 2 | 0 | 0 |  |
| `/przejazd` | 7 | 3 | 3 | OpenFreeMap (77×14); © OpenMapTiles (91×14); OpenStreetMap (85×14) |
| `/skan` | 3 | 0 | 0 |  |
| `/szukaj` | 2 | 0 | 0 |  |
| `/telefon` | 6 | 3 | 3 | Numer telefonu (232×20); Regulamin (73×18); Politykę prywatności (145×18) |
| `/witaj` | 2 | 0 | 0 |  |
| `/zablokowane` | 4 | 0 | 0 |  |
| `/zaleglosc/[id]` | 2 | 0 | 0 |  |
| `/zasady` | 2 | 0 | 0 |  |
| `/zdjecie/[id]` | 3 | 0 | 0 |  |
| `/zglos` | 13 | 0 | 0 |  |
| `/zglos/wyslane` | 2 | 0 | 0 |  |
| `/zgloszenia` | 3 | 0 | 0 |  |
| `/zgloszenie/[id]` | 2 | 0 | 0 |  |
| `/zgody` | 3 | 0 | 0 |  |

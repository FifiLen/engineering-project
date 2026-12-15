# Przegląd dostępności axe-core: podsumowanie

Wygenerowane przez `pnpm a11y:scan` (2026-12-13 14:11 UTC), commit `a866799` ze zmianami w katalogu roboczym, axe-core 4.14.1, Chrome 158.0.8127.108. Szczegóły i przykłady elementów w pliku JSON obok; opis i ocena w [zestawieniu ICK](../../ick.md).

## Trasy

| Klient | Tryb | Sprawdzone | Pominięte | Błąd | Bez naruszeń |
|---|---|---|---|---|---|
| panel | light | 77 | 0 | 0 | 35 |
| panel | dark | 77 | 0 | 0 | 3 |
| site | light | 6 | 0 | 0 | 4 |
| site | dark | 6 | 0 | 0 | 0 |
| mobile | light | 38 | 0 | 0 | 0 |
| mobile | dark | 38 | 0 | 0 | 0 |

## Naruszenia według reguły

| Reguła | Wpływ | Kryteria | Trasy | Elementy | Tryby |
|---|---|---|---|---|---|
| [`aria-required-children`](https://dequeuniversity.com/rules/axe/4.14/aria-required-children?application=axeAPI) | critical | wcag2a, wcag131 | 10 | 66 | light, dark |
| [`aria-required-attr`](https://dequeuniversity.com/rules/axe/4.14/aria-required-attr?application=axeAPI) | critical | wcag2a, wcag412 | 7 | 62 | light, dark |
| [`aria-allowed-attr`](https://dequeuniversity.com/rules/axe/4.14/aria-allowed-attr?application=axeAPI) | critical | wcag2a, wcag412 | 2 | 22 | light, dark |
| [`color-contrast`](https://dequeuniversity.com/rules/axe/4.14/color-contrast?application=axeAPI) | serious | wcag2aa, wcag143 | 92 | 654 | light, dark |
| [`document-title`](https://dequeuniversity.com/rules/axe/4.14/document-title?application=axeAPI) | serious | wcag2a, wcag242 | 38 | 76 | light, dark |
| [`label-content-name-mismatch`](https://dequeuniversity.com/rules/axe/4.14/label-content-name-mismatch?application=axeAPI) | serious | wcag21a, wcag253 | 5 | 18 | light, dark |
| [`nested-interactive`](https://dequeuniversity.com/rules/axe/4.14/nested-interactive?application=axeAPI) | serious | wcag2a, wcag412 | 4 | 16 | light, dark |
| [`scrollable-region-focusable`](https://dequeuniversity.com/rules/axe/4.14/scrollable-region-focusable?application=axeAPI) | serious | wcag2a, wcag211, wcag213 | 2 | 8 | light, dark |
| [`target-size`](https://dequeuniversity.com/rules/axe/4.14/target-size?application=axeAPI) | serious | wcag22aa, wcag258 | 3 | 8 | light, dark |
| [`html-has-lang`](https://dequeuniversity.com/rules/axe/4.14/html-has-lang?application=axeAPI) | serious | wcag2a, wcag311 | 2 | 4 | light, dark |
| [`svg-img-alt`](https://dequeuniversity.com/rules/axe/4.14/svg-img-alt?application=axeAPI) | serious | wcag2a, wcag111 | 2 | 4 | light, dark |
| [`autocomplete-valid`](https://dequeuniversity.com/rules/axe/4.14/autocomplete-valid?application=axeAPI) | serious | wcag21aa, wcag135 | 1 | 2 | light, dark |
| [`region`](https://dequeuniversity.com/rules/axe/4.14/region?application=axeAPI) | moderate | best-practice | 40 | 350 | light, dark |
| [`landmark-one-main`](https://dequeuniversity.com/rules/axe/4.14/landmark-one-main?application=axeAPI) | moderate | best-practice | 4 | 8 | light, dark |
| [`page-has-heading-one`](https://dequeuniversity.com/rules/axe/4.14/page-has-heading-one?application=axeAPI) | moderate | best-practice | 3 | 6 | light, dark |
| [`heading-order`](https://dequeuniversity.com/rules/axe/4.14/heading-order?application=axeAPI) | moderate | best-practice | 1 | 2 | light, dark |
| [`empty-table-header`](https://dequeuniversity.com/rules/axe/4.14/empty-table-header?application=axeAPI) | minor | best-practice | 11 | 22 | light, dark |
| [`aria-allowed-role`](https://dequeuniversity.com/rules/axe/4.14/aria-allowed-role?application=axeAPI) | minor | best-practice | 1 | 2 | light, dark |

## Trasy z naruszeniami

| Klient | Trasa | Tryb | Reguły (elementy) |
|---|---|---|---|
| mobile | `/` | light | `document-title` (1), `region` (1) |
| mobile | `/` | dark | `document-title` (1), `region` (1) |
| mobile | `/cennik` | light | `document-title` (1), `region` (4) |
| mobile | `/cennik` | dark | `document-title` (1), `region` (4) |
| mobile | `/dane` | light | `aria-required-attr` (3), `document-title` (1), `region` (5) |
| mobile | `/dane` | dark | `aria-required-attr` (3), `document-title` (1), `region` (5) |
| mobile | `/dokument/[slug]` | light | `document-title` (1), `region` (3) |
| mobile | `/dokument/[slug]` | dark | `document-title` (1), `region` (3) |
| mobile | `/hulajnoga/[number]` | light | `color-contrast` (2), `document-title` (1), `region` (2) |
| mobile | `/hulajnoga/[number]` | dark | `document-title` (1), `region` (2) |
| mobile | `/kod` | light | `autocomplete-valid` (1), `document-title` (1), `region` (5) |
| mobile | `/kod` | dark | `autocomplete-valid` (1), `color-contrast` (1), `document-title` (1), `region` (5) |
| mobile | `/lokalizacja` | light | `document-title` (1), `region` (2) |
| mobile | `/lokalizacja` | dark | `document-title` (1), `region` (2) |
| mobile | `/mapa` | light | `color-contrast` (6), `document-title` (1), `html-has-lang` (1), `landmark-one-main` (1), `page-has-heading-one` (1), `region` (8), `scrollable-region-focusable` (2), `svg-img-alt` (1) |
| mobile | `/mapa` | dark | `color-contrast` (6), `document-title` (1), `html-has-lang` (1), `landmark-one-main` (1), `page-has-heading-one` (1), `region` (8), `scrollable-region-focusable` (2), `svg-img-alt` (1) |
| mobile | `/numer` | light | `document-title` (1), `region` (3) |
| mobile | `/numer` | dark | `document-title` (1), `region` (3) |
| mobile | `/paragon/[id]` | light | `document-title` (1), `region` (3) |
| mobile | `/paragon/[id]` | dark | `document-title` (1), `region` (3) |
| mobile | `/platnosc/[id]` | light | `document-title` (1), `region` (5) |
| mobile | `/platnosc/[id]` | dark | `document-title` (1), `region` (5) |
| mobile | `/podsumowanie/[id]` | light | `document-title` (1), `region` (9) |
| mobile | `/podsumowanie/[id]` | dark | `document-title` (1), `region` (9) |
| mobile | `/pomoc` | light | `document-title` (1), `region` (9) |
| mobile | `/pomoc` | dark | `document-title` (1), `region` (9) |
| mobile | `/portfel` | light | `aria-required-attr` (6), `document-title` (1), `region` (13) |
| mobile | `/portfel` | dark | `aria-required-attr` (6), `color-contrast` (1), `document-title` (1), `region` (13) |
| mobile | `/portfel/doladowanie` | light | `aria-required-attr` (5), `document-title` (1), `region` (5) |
| mobile | `/portfel/doladowanie` | dark | `aria-required-attr` (5), `document-title` (1), `region` (5) |
| mobile | `/portfel/karta` | light | `document-title` (1), `region` (5) |
| mobile | `/portfel/karta` | dark | `document-title` (1), `region` (5) |
| mobile | `/powiadomienia` | light | `document-title` (1), `label-content-name-mismatch` (1), `region` (1) |
| mobile | `/powiadomienia` | dark | `document-title` (1), `label-content-name-mismatch` (1), `region` (1) |
| mobile | `/profil` | light | `document-title` (1), `region` (3) |
| mobile | `/profil` | dark | `document-title` (1), `region` (3) |
| mobile | `/profil/dane` | light | `color-contrast` (1), `document-title` (1), `region` (3) |
| mobile | `/profil/dane` | dark | `document-title` (1), `region` (3) |
| mobile | `/profil/historia` | light | `document-title` (1), `region` (4) |
| mobile | `/profil/historia` | dark | `document-title` (1), `region` (4) |
| mobile | `/profil/moje-dane` | light | `document-title` (1), `region` (9) |
| mobile | `/profil/moje-dane` | dark | `document-title` (1), `region` (9) |
| mobile | `/profil/platnosci` | light | `document-title` (1), `region` (4) |
| mobile | `/profil/platnosci` | dark | `color-contrast` (1), `document-title` (1), `region` (4) |
| mobile | `/profil/ustawienia` | light | `aria-required-attr` (7), `document-title` (1), `region` (7) |
| mobile | `/profil/ustawienia` | dark | `aria-required-attr` (7), `document-title` (1), `region` (7) |
| mobile | `/profil/usun` | light | `document-title` (1), `region` (4) |
| mobile | `/profil/usun` | dark | `document-title` (1), `region` (4) |
| mobile | `/przejazd` | light | `document-title` (1), `label-content-name-mismatch` (1), `region` (1) |
| mobile | `/przejazd` | dark | `document-title` (1), `label-content-name-mismatch` (1), `region` (1) |
| mobile | `/skan` | light | `color-contrast` (1), `document-title` (1), `region` (2) |
| mobile | `/skan` | dark | `color-contrast` (1), `document-title` (1), `region` (2) |
| mobile | `/szukaj` | light | `document-title` (1), `region` (1) |
| mobile | `/szukaj` | dark | `color-contrast` (1), `document-title` (1), `region` (1) |
| mobile | `/telefon` | light | `aria-required-attr` (1), `document-title` (1), `nested-interactive` (1), `region` (5), `target-size` (1) |
| mobile | `/telefon` | dark | `aria-required-attr` (1), `color-contrast` (2), `document-title` (1), `nested-interactive` (1), `region` (5), `target-size` (1) |
| mobile | `/witaj` | light | `document-title` (1), `region` (1) |
| mobile | `/witaj` | dark | `document-title` (1), `region` (1) |
| mobile | `/zablokowane` | light | `color-contrast` (6), `document-title` (1), `html-has-lang` (1), `landmark-one-main` (1), `page-has-heading-one` (1), `region` (8), `scrollable-region-focusable` (2), `svg-img-alt` (1) |
| mobile | `/zablokowane` | dark | `color-contrast` (6), `document-title` (1), `html-has-lang` (1), `landmark-one-main` (1), `page-has-heading-one` (1), `region` (8), `scrollable-region-focusable` (2), `svg-img-alt` (1) |
| mobile | `/zaleglosc/[id]` | light | `document-title` (1), `region` (2) |
| mobile | `/zaleglosc/[id]` | dark | `document-title` (1), `region` (2) |
| mobile | `/zasady` | light | `document-title` (1), `region` (6) |
| mobile | `/zasady` | dark | `document-title` (1), `region` (6) |
| mobile | `/zdjecie/[id]` | light | `color-contrast` (2), `document-title` (1), `region` (3) |
| mobile | `/zdjecie/[id]` | dark | `document-title` (1), `region` (3) |
| mobile | `/zglos` | light | `aria-required-attr` (8), `document-title` (1), `region` (6) |
| mobile | `/zglos` | dark | `aria-required-attr` (8), `color-contrast` (1), `document-title` (1), `region` (6) |
| mobile | `/zglos/wyslane` | light | `document-title` (1), `region` (5) |
| mobile | `/zglos/wyslane` | dark | `document-title` (1), `region` (5) |
| mobile | `/zgloszenia` | light | `document-title` (1), `label-content-name-mismatch` (1), `region` (2) |
| mobile | `/zgloszenia` | dark | `document-title` (1), `label-content-name-mismatch` (1), `region` (2) |
| mobile | `/zgloszenie/[id]` | light | `document-title` (1), `region` (10) |
| mobile | `/zgloszenie/[id]` | dark | `document-title` (1), `region` (10) |
| mobile | `/zgody` | light | `aria-required-attr` (1), `document-title` (1), `region` (2) |
| mobile | `/zgody` | dark | `aria-required-attr` (1), `document-title` (1), `region` (2) |
| panel | `/admin` | dark | `color-contrast` (7) |
| panel | `/admin/cennik` | dark | `color-contrast` (4) |
| panel | `/admin/cennik/nowa` | light | `color-contrast` (9) |
| panel | `/admin/cennik/nowa` | dark | `color-contrast` (3) |
| panel | `/admin/czesci` | light | `empty-table-header` (1) |
| panel | `/admin/czesci` | dark | `color-contrast` (1), `empty-table-header` (1) |
| panel | `/admin/czesci/[id]` | dark | `color-contrast` (20) |
| panel | `/admin/czesci/nowy` | dark | `color-contrast` (2) |
| panel | `/admin/czesci/ruchy` | dark | `color-contrast` (10) |
| panel | `/admin/dziennik` | light | `empty-table-header` (1) |
| panel | `/admin/dziennik` | dark | `color-contrast` (1), `empty-table-header` (1) |
| panel | `/admin/dziennik/[id]` | dark | `color-contrast` (3) |
| panel | `/admin/flota` | light | `color-contrast` (25) |
| panel | `/admin/flota` | dark | `color-contrast` (1) |
| panel | `/admin/flota/[id]` | light | `aria-allowed-attr` (6), `color-contrast` (2) |
| panel | `/admin/flota/[id]` | dark | `aria-allowed-attr` (6), `color-contrast` (2) |
| panel | `/admin/flota/komendy` | dark | `color-contrast` (76) |
| panel | `/admin/flota/nowy` | light | `aria-allowed-attr` (5) |
| panel | `/admin/flota/nowy` | dark | `aria-allowed-attr` (5), `color-contrast` (2) |
| panel | `/admin/flota/telemetria` | dark | `color-contrast` (1), `nested-interactive` (10) |
| panel | `/admin/klienci` | light | `empty-table-header` (1) |
| panel | `/admin/klienci` | dark | `color-contrast` (26), `empty-table-header` (1) |
| panel | `/admin/klienci/[id]` | light | `empty-table-header` (1) |
| panel | `/admin/klienci/[id]` | dark | `color-contrast` (5), `empty-table-header` (1) |
| panel | `/admin/klienci/[id]/portfel` | dark | `color-contrast` (10) |
| panel | `/admin/klienci/kody-sms` | light | `aria-required-children` (1) |
| panel | `/admin/klienci/kody-sms` | dark | `aria-required-children` (1), `color-contrast` (1) |
| panel | `/admin/klienci/sesje` | light | `color-contrast` (12), `empty-table-header` (1) |
| panel | `/admin/klienci/sesje` | dark | `color-contrast` (17), `empty-table-header` (1) |
| panel | `/admin/klienci/zgody` | light | `color-contrast` (1), `empty-table-header` (1) |
| panel | `/admin/klienci/zgody` | dark | `color-contrast` (43), `empty-table-header` (1) |
| panel | `/admin/mapa` | light | `landmark-one-main` (1), `page-has-heading-one` (1), `region` (2) |
| panel | `/admin/mapa` | dark | `color-contrast` (1), `landmark-one-main` (1), `page-has-heading-one` (1), `region` (2) |
| panel | `/admin/modele` | dark | `color-contrast` (1) |
| panel | `/admin/modele/[id]` | dark | `color-contrast` (2) |
| panel | `/admin/modele/nowy` | dark | `color-contrast` (2) |
| panel | `/admin/operatorzy` | dark | `color-contrast` (5) |
| panel | `/admin/operatorzy/[id]` | dark | `color-contrast` (2) |
| panel | `/admin/operatorzy/nowy` | light | `color-contrast` (1) |
| panel | `/admin/operatorzy/nowy` | dark | `color-contrast` (2) |
| panel | `/admin/operatorzy/sesje` | light | `color-contrast` (9), `empty-table-header` (1) |
| panel | `/admin/operatorzy/sesje` | dark | `color-contrast` (3), `empty-table-header` (1) |
| panel | `/admin/operatorzy/zaproszenia` | light | `empty-table-header` (1) |
| panel | `/admin/operatorzy/zaproszenia` | dark | `color-contrast` (2), `empty-table-header` (1) |
| panel | `/admin/platnosci` | light | `color-contrast` (1) |
| panel | `/admin/platnosci` | dark | `color-contrast` (1) |
| panel | `/admin/platnosci/[id]` | light | `heading-order` (1) |
| panel | `/admin/platnosci/[id]` | dark | `color-contrast` (2), `heading-order` (1) |
| panel | `/admin/platnosci/klienci-operatora` | dark | `color-contrast` (1) |
| panel | `/admin/platnosci/ksiega` | dark | `color-contrast` (20) |
| panel | `/admin/platnosci/metody` | dark | `color-contrast` (26) |
| panel | `/admin/platnosci/paragony` | light | `color-contrast` (1) |
| panel | `/admin/platnosci/paragony` | dark | `color-contrast` (1) |
| panel | `/admin/platnosci/paragony/[id]` | dark | `color-contrast` (3) |
| panel | `/admin/platnosci/portfele` | light | `color-contrast` (25) |
| panel | `/admin/platnosci/portfele` | dark | `color-contrast` (1) |
| panel | `/admin/platnosci/webhooki` | light | `aria-required-children` (1) |
| panel | `/admin/platnosci/webhooki` | dark | `aria-required-children` (1), `color-contrast` (1) |
| panel | `/admin/platnosci/zwroty` | dark | `color-contrast` (1) |
| panel | `/admin/powiadomienia` | light | `color-contrast` (1) |
| panel | `/admin/powiadomienia` | dark | `color-contrast` (1) |
| panel | `/admin/powiadomienia/tokeny` | light | `aria-required-children` (1) |
| panel | `/admin/powiadomienia/tokeny` | dark | `aria-required-children` (1), `color-contrast` (1) |
| panel | `/admin/powiadomienia/wyslane` | light | `aria-required-children` (1) |
| panel | `/admin/powiadomienia/wyslane` | dark | `aria-required-children` (1), `color-contrast` (1) |
| panel | `/admin/przejazdy` | light | `color-contrast` (25) |
| panel | `/admin/przejazdy` | dark | `color-contrast` (1) |
| panel | `/admin/przejazdy/[id]` | light | `color-contrast` (1), `nested-interactive` (1) |
| panel | `/admin/przejazdy/[id]` | dark | `color-contrast` (5), `nested-interactive` (1) |
| panel | `/admin/przejazdy/zdarzenia` | dark | `color-contrast` (51) |
| panel | `/admin/raporty` | dark | `color-contrast` (8) |
| panel | `/admin/raporty/[kod]` | dark | `color-contrast` (2) |
| panel | `/admin/raporty/definicje` | light | `color-contrast` (1) |
| panel | `/admin/raporty/definicje` | dark | `color-contrast` (2) |
| panel | `/admin/raporty/definicje/[kod]` | light | `color-contrast` (1) |
| panel | `/admin/raporty/definicje/[kod]` | dark | `color-contrast` (2) |
| panel | `/admin/raporty/historia` | light | `aria-required-children` (1), `empty-table-header` (1) |
| panel | `/admin/raporty/historia` | dark | `aria-required-children` (1), `color-contrast` (1), `empty-table-header` (1) |
| panel | `/admin/role` | light | `color-contrast` (1) |
| panel | `/admin/role` | dark | `color-contrast` (1) |
| panel | `/admin/role/[id]` | dark | `color-contrast` (2) |
| panel | `/admin/role/nowy` | dark | `color-contrast` (2) |
| panel | `/admin/strefy` | light | `color-contrast` (1), `landmark-one-main` (1), `region` (2), `target-size` (2) |
| panel | `/admin/strefy` | dark | `color-contrast` (2), `landmark-one-main` (1), `region` (2), `target-size` (2) |
| panel | `/admin/strefy/obecnosc` | light | `aria-required-children` (1) |
| panel | `/admin/strefy/obecnosc` | dark | `aria-required-children` (1), `color-contrast` (1) |
| panel | `/admin/strefy/sterowanie` | light | `aria-required-children` (1) |
| panel | `/admin/strefy/sterowanie` | dark | `aria-required-children` (1), `color-contrast` (1) |
| panel | `/admin/symulator` | dark | `color-contrast` (3) |
| panel | `/admin/tresci` | light | `aria-allowed-role` (1) |
| panel | `/admin/tresci` | dark | `aria-allowed-role` (1), `color-contrast` (3) |
| panel | `/admin/tresci/aktualnosci` | dark | `color-contrast` (4) |
| panel | `/admin/tresci/aktualnosci/nowy` | dark | `color-contrast` (4) |
| panel | `/admin/tresci/bloki` | light | `color-contrast` (1) |
| panel | `/admin/tresci/bloki` | dark | `color-contrast` (11) |
| panel | `/admin/tresci/bloki/[key]` | dark | `color-contrast` (4) |
| panel | `/admin/tresci/faq` | light | `aria-required-children` (17), `color-contrast` (5) |
| panel | `/admin/tresci/faq` | dark | `aria-required-children` (17), `color-contrast` (19) |
| panel | `/admin/tresci/firma` | dark | `color-contrast` (2) |
| panel | `/admin/tresci/media` | dark | `color-contrast` (1) |
| panel | `/admin/tresci/wersje/[id]` | dark | `color-contrast` (3) |
| panel | `/admin/uprawnienia` | dark | `color-contrast` (1) |
| panel | `/admin/wydruki` | light | `aria-required-children` (8), `empty-table-header` (1) |
| panel | `/admin/wydruki` | dark | `aria-required-children` (8), `color-contrast` (7), `empty-table-header` (1) |
| panel | `/admin/wydruki/szablony/[id]` | light | `nested-interactive` (1), `target-size` (1) |
| panel | `/admin/wydruki/szablony/[id]` | dark | `color-contrast` (6), `nested-interactive` (1), `target-size` (1) |
| panel | `/admin/wydruki/wygenerowane` | light | `aria-required-children` (1) |
| panel | `/admin/wydruki/wygenerowane` | dark | `aria-required-children` (1), `color-contrast` (4) |
| panel | `/admin/zadania` | light | `color-contrast` (1) |
| panel | `/admin/zadania` | dark | `color-contrast` (1) |
| panel | `/admin/zadania/[id]` | light | `color-contrast` (1), `empty-table-header` (1) |
| panel | `/admin/zadania/[id]` | dark | `color-contrast` (4), `empty-table-header` (1) |
| panel | `/admin/zgloszenia` | light | `color-contrast` (1) |
| panel | `/admin/zgloszenia` | dark | `color-contrast` (3) |
| panel | `/admin/zgloszenia/[id]` | light | `color-contrast` (1) |
| panel | `/admin/zgloszenia/[id]` | dark | `color-contrast` (5) |
| site | `/` | light | `label-content-name-mismatch` (4) |
| site | `/` | dark | `color-contrast` (1), `label-content-name-mismatch` (4) |
| site | `/[slug]` | dark | `color-contrast` (2) |
| site | `/[slug]/wersja/[n]` | dark | `color-contrast` (2) |
| site | `/aktualnosci` | dark | `color-contrast` (1) |
| site | `/aktualnosci/[slug]` | dark | `color-contrast` (1) |
| site | `/h/[number]` | light | `label-content-name-mismatch` (2) |
| site | `/h/[number]` | dark | `color-contrast` (1), `label-content-name-mismatch` (2) |

## Klawiatura (panel i strona, tryb jasny)

Przejście klawiszem Tab, najwyżej 80 przystanków na trasę. Trasy: 83; pierwszy przystanek to odnośnik do treści: 0.

| Klient | Trasa | Przystanki | Bez widocznego fokusu | Bez nazwy | Pierwszy przystanek |
|---|---|---|---|---|---|
| panel | `/admin` | 35 | 0 | 0 | a: Pulpit |
| panel | `/admin/aktywacja` | 0+ | 0 | 0 |  |
| panel | `/admin/cennik` | 24 | 0 | 0 | a: Pulpit |
| panel | `/admin/cennik/nowa` | 39 | 1: `input#tariff-date.input.changed` | 0 | a: Pulpit |
| panel | `/admin/czesci` | 63 | 0 | 0 | a: Pulpit |
| panel | `/admin/czesci/[id]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/czesci/nowy` | 29 | 0 | 0 | a: Pulpit |
| panel | `/admin/czesci/ruchy` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/dziennik` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/dziennik/[id]` | 21 | 0 | 0 | a: Pulpit |
| panel | `/admin/flota` | 80+ | 0 | 0 | a: Pulpit |
| panel | `/admin/flota/[id]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/flota/komendy` | 80+ | 0 | 0 | a: Pulpit |
| panel | `/admin/flota/nowy` | 31 | 0 | 0 | a: Pulpit |
| panel | `/admin/flota/telemetria` | 30 | 0 | 0 | a: Pulpit |
| panel | `/admin/klienci` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/klienci/[id]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/klienci/[id]/portfel` | 35 | 0 | 0 | a: Pulpit |
| panel | `/admin/klienci/kody-sms` | 39 | 0 | 0 | a: Pulpit |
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
| panel | `/admin/platnosci/webhooki` | 37 | 0 | 0 | a: Pulpit |
| panel | `/admin/platnosci/zwroty` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/powiadomienia` | 39 | 0 | 0 | a: Pulpit |
| panel | `/admin/powiadomienia/tokeny` | 31 | 0 | 0 | a: Pulpit |
| panel | `/admin/powiadomienia/wyslane` | 34 | 0 | 0 | a: Pulpit |
| panel | `/admin/przejazdy` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/przejazdy/[id]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/przejazdy/zdarzenia` | 80+ | 0 | 0 | a: Pulpit |
| panel | `/admin/raporty` | 36 | 0 | 0 | a: Pulpit |
| panel | `/admin/raporty/[kod]` | 33 | 0 | 0 | a: Pulpit |
| panel | `/admin/raporty/definicje` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/raporty/definicje/[kod]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/raporty/historia` | 36 | 0 | 0 | a: Pulpit |
| panel | `/admin/role` | 44 | 0 | 0 | a: Pulpit |
| panel | `/admin/role/[id]` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/role/nowy` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/strefy` | 55 | 0 | 0 | a: Pulpit |
| panel | `/admin/strefy/obecnosc` | 35 | 0 | 0 | a: Pulpit |
| panel | `/admin/strefy/sterowanie` | 32 | 0 | 0 | a: Pulpit |
| panel | `/admin/symulator` | 22 | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci` | 31 | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/aktualnosci` | 43 | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/aktualnosci/nowy` | 68 | 1: `input.input` | 0 | a: Pulpit |
| panel | `/admin/tresci/bloki` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/bloki/[key]` | 29 | 1: `textarea#header-body.md-input` | 0 | a: Pulpit |
| panel | `/admin/tresci/faq` | 80+ | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/firma` | 79+ | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/media` | 37 | 0 | 0 | a: Pulpit |
| panel | `/admin/tresci/wersje/[id]` | 21 | 1: `textarea` | 0 | a: Pulpit |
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
| `/dane` | 7 | 5 | 5 | Imię (308×20); E-mail (opcjonalnie) (308×20); Potwierdzam, że mam ukończone 18 lat. (342×23) |
| `/dokument/[slug]` | 1 | 0 | 0 |  |
| `/hulajnoga/[number]` | 2 | 0 | 0 |  |
| `/kod` | 4 | 1 | 1 | Zmień (46×18) |
| `/lokalizacja` | 2 | 0 | 0 |  |
| `/mapa` | 0 | 0 | 0 |  |
| `/numer` | 4 | 1 | 1 | Numer hulajnogi (295×20) |
| `/paragon/[id]` | 2 | 0 | 0 |  |
| `/platnosc/[id]` | 2 | 0 | 0 |  |
| `/podsumowanie/[id]` | 6 | 3 | 3 | OpenFreeMap (77×14); © OpenMapTiles (91×14); OpenStreetMap (85×14) |
| `/pomoc` | 18 | 0 | 0 |  |
| `/portfel` | 26 | 1 | 0 | Cennik (64×34) |
| `/portfel/doladowanie` | 8 | 6 | 0 | Kwota doładowania w złotych (33×52); 20 zł (69×40); 50 zł (69×40) |
| `/portfel/karta` | 6 | 4 | 4 | Numer karty (316×20); Ważna do (166×20); CVC (104×20) |
| `/powiadomienia` | 7 | 5 | 3 | OpenFreeMap (77×14); © OpenMapTiles (91×14); OpenStreetMap (85×14) |
| `/profil` | 10 | 0 | 0 |  |
| `/profil/dane` | 4 | 2 | 2 | Imię (316×20); E-mail (opcjonalnie) (316×20) |
| `/profil/historia` | 101 | 0 | 0 |  |
| `/profil/moje-dane` | 2 | 0 | 0 |  |
| `/profil/platnosci` | 3 | 0 | 0 |  |
| `/profil/ustawienia` | 11 | 7 | 0 | Koniec rezerwacji (51×31); Paragony po przejeździe (51×31); Promocje (51×31) |
| `/profil/usun` | 2 | 0 | 0 |  |
| `/przejazd` | 7 | 5 | 3 | OpenFreeMap (77×14); © OpenMapTiles (91×14); OpenStreetMap (85×14) |
| `/skan` | 3 | 0 | 0 |  |
| `/szukaj` | 2 | 0 | 0 |  |
| `/telefon` | 4 | 2 | 2 | Numer telefonu (232×20); Akceptuję Regulamin i Politykę prywatności (342×23) |
| `/witaj` | 2 | 0 | 0 |  |
| `/zablokowane` | 0 | 0 | 0 |  |
| `/zaleglosc/[id]` | 2 | 0 | 0 |  |
| `/zasady` | 2 | 0 | 0 |  |
| `/zdjecie/[id]` | 3 | 0 | 0 |  |
| `/zglos` | 13 | 9 | 1 | Zmień (46×18); Hamulce (96×40); Światła (86×40) |
| `/zglos/wyslane` | 2 | 0 | 0 |  |
| `/zgloszenia` | 3 | 0 | 0 |  |
| `/zgloszenie/[id]` | 2 | 0 | 0 |  |
| `/zgody` | 3 | 1 | 1 | Akceptuję: . (342×23) |

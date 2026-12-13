# ADR 0085: Przydział ról w granicach uprawnień zlecającego

- **Status:** zaakceptowana
- **Data:** 2026-12-13

## Kontekst

[ADR 0035](0035-sesje-tokeny-i-straznik-uprawnien.md) rozdziela dwa uprawnienia:
- **`staff.manage`:** zapraszanie operatorów, zmiana ich ról, dezaktywacja, sesje;
- **`roles.manage`:** edycja ról i ich uprawnień.

W bazie są dwie ochrony:
- operator nie zmienia własnych ról i nie dezaktywuje siebie (`ensureNotSelf`);
- zawsze zostaje co najmniej jeden aktywny operator z `roles.manage`.

Przegląd bezpieczeństwa, ustalenie S12 (średnie): zaproszenie i zmiana ról przyjmują dowolną rolę, także Administratora, bez porównania z uprawnieniami zlecającego.
- **Przykład:** rola niestandardowa „Kierownik” z `staff.manage` zaprasza swój drugi adres z rolą Administrator, a link aktywacji wraca w odpowiedzi.
- **Role domyślne:** tam skutków nie ma, bo `staff.manage` ma tylko Administrator. Macierz uprawnień w panelu pozwala jednak zbudować taką rolę.

Decyzja autora z 13 grudnia 2026: poprawiamy wszystkie ustalenia średnie.

Sprawdzone 13 grudnia 2026:
- **Miejsca nadawania ról** w `apps/api/src/access/staff.service.ts`:
  - `invite` (`setRoles` z `input.roleIds`);
  - `update` (`roleIds`, z `ensureNotSelf` i `ensureManagerRemains`).

  Uprawnienia roli zmienia `PATCH /admin/roles/:id` (`roles.manage`).
- **Reguły ról** są w `packages/core/src/access/roles.ts`: `ensureRoleRemovable`, `parseRolePermissions`, `diffPermissions`, `ensureNotSelf`, `countRoleManagers`.
- **Pamięć uprawnień:** stan uprawnień operatora jest w `StaffPermissionsService` (10 s). Ten sam stan daje zbiór uprawnień zlecającego bez dodatkowego zapytania.

## Rozważane opcje

1. **Przydział ról tylko z `roles.manage`.** Prosta reguła, ale łączy dwa uprawnienia, które ADR 0035 celowo rozdzielił: kierownik zmiany nie mógłby przydzielić dyspozytorowi roli Dyspozytor.
2. **Podzbiór uprawnień:** operator nadaje tylko role, których wszystkie uprawnienia sam ma. Nie zmienia konta operatora z uprawnieniami szerszymi niż własne. Rozdział z ADR 0035 zostaje, a eskalacja jest niemożliwa niezależnie od budowy ról.

## Decyzja

Opcja 2.

- **Reguła w core:** `ensureWithinActorPermissions(actor: PermissionSet, granted: readonly Permission[])` w `packages/core/src/access/roles.ts`. Uprawnienie spoza zbioru zlecającego daje `403 PERMISSION_ESCALATION` z listą brakujących uprawnień w `details.missing`.
- **Zaproszenie i zmiana ról:** suma uprawnień nadawanych ról musi być podzbiorem uprawnień zlecającego.
- **Zmiana konta innego operatora:** zmiana ról, dezaktywacja, unieważnienie sesji, ponowienie i anulowanie zaproszenia oraz zmiana adresu e-mail wymagają, żeby uprawnienia tego operatora były podzbiorem uprawnień zlecającego. Inaczej `403 PERMISSION_ESCALATION`. Operator bez `roles.manage` nie odbierze więc dostępu Administratorowi.
- **Edycja roli** (`roles.manage`): dodać do roli można tylko uprawnienie, które ma zlecający. Odebrać można każde, a ochrona ostatniego `roles.manage` zostaje. Administrator ma wszystkie uprawnienia, więc w rolach domyślnych nic się nie zmienia.
- **Kolejność w transakcji:** reguła działa razem z `ensureNotSelf` i `ensureManagerRemains`. Zbiór uprawnień zlecającego pochodzi z `StaffPermissionsService`, a uprawnienia ról z bazy w tej samej transakcji.
- **Panel:**
  - w formularzu operatora role spoza zakresu zlecającego są nieaktywne z podpisem „Wymaga uprawnień, których nie masz”;
  - przyciski działań na koncie operatora o szerszych uprawnieniach są ukryte;
  - komunikat błędu `PERMISSION_ESCALATION` jest w tłumaczeniach.
- **Testy:**
  - testy reguły w core;
  - test e2e z rolą „Kierownik” (`staff.manage` bez `roles.manage`): zaproszenie z rolą Administrator daje 403, a z rolą Dyspozytor przechodzi;
  - dezaktywacja Administratora przez Kierownika daje 403.

## Konsekwencje

Pozytywne:

- Rolą niestandardową z `staff.manage` nie da się uzyskać uprawnień, których zlecający nie ma. Macierz uprawnień zostaje bezpieczna przy każdej budowie ról.
- Reguła jest w core i jednakowa dla zaproszeń, zmian ról i edycji ról.

Negatywne i ryzyka:

- Operator z `staff.manage`, ale bez części uprawnień, nie obsłuży konta osoby z szerszymi uprawnieniami. To zamierzone i opisane w pomocy pola.
- Odebranie uprawnienia zlecającemu po wysłaniu zaproszenia nie cofa zaproszenia. Zaproszenie wygasa po 72 h, a link widzi tylko zlecający.

## Powiązane

[ADR 0035](0035-sesje-tokeny-i-straznik-uprawnien.md), [ADR 0076](0076-domkniecie-macierzy-operacji.md), [ADR 0080](0080-sesja-operatora-przy-kazdym-zadaniu.md); przegląd bezpieczeństwa S12; [plan iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md).

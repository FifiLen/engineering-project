# ADR 0078: Uwierzytelnianie i ACL brokera MQTT

- **Status:** zaakceptowana
- **Data:** 2026-12-13

## Kontekst

Przegląd bezpieczeństwa ([`docs/obrona/bezpieczenstwo.md`](../obrona/bezpieczenstwo.md)) ma dwa ustalenia dotyczące brokera:
- **S2 (wysokie):** broker przyjmuje każdego klienta bez hasła (`allow_anonymous true`) i bez listy dostępu. Każdy w sieci może:
  - publikować telemetrię, stan i potwierdzenia jako dowolna hulajnoga;
  - wysłać `unlock` wprost na `scooters/{id}/cmd`;
  - sterować symulatorem przez `simulator/control`;
  - połączyć się z identyfikatorem `hulajnogi-api` i przejąć sesję backendu.
- **S21 (niskie):** potwierdzenie komendy jest szukane po samym `commandId`, bez sprawdzenia hulajnogi z tematu, a czas `ts` odczytu przyjmujemy z urządzenia bez ograniczenia.

Odpowiedź autora na pytanie 6 planu iteracji 9 (27 listopada 2026): konta i ACL, hasła hulajnóg wyliczane z sekretu, TLS tylko jako kierunek rozwoju. Pytanie 3 dotyczy wykrycia utraty łączności: keepalive hulajnogi 15 s. Decyzja autora z 13 grudnia 2026: poprawiamy S2 i razem z nim S21.

Sprawdzone 13 grudnia 2026:
- **Broker:** obraz `eclipse-mosquitto:2` z repozytorium to Mosquitto 2.1.2 ([`infra/mosquitto/mosquitto.conf`](../../infra/mosquitto/mosquitto.conf)). Nasłuchuje na 1883 (MQTT) i 9001 (WebSocket). Z portu 9001 nie korzysta żaden klient w repozytorium.
- **Format pliku haseł:** `mosquitto_passwd` zapisuje `nazwa:$7$1000$<sól base64>$<skrót base64>`, czyli PBKDF2-SHA512, 1000 iteracji, 64 bajty. `crypto.pbkdf2Sync` w Node daje identyczny skrót dla tej samej soli, więc plik da się wygenerować bez kontenera.
- **Próba na tymczasowym brokerze** z `password_file`, `acl_file`, `pattern write scooters/%u/telemetry` i `use_username_as_clientid true`:
  - hulajnoga `0142` publikuje własną telemetrię i backend ją dostaje;
  - publikacja `0142` na `scooters/0143/telemetry` jest odrzucona bez błędu po stronie klienta (MQTT 3.1.1, QoS 0);
  - złe hasło i klient anonimowy dostają „not authorised”;
  - identyfikator klienta jest zastąpiony nazwą użytkownika, więc cudza sesja trwała nie do przejęcia bez hasła.
- **Klienci MQTT w repozytorium:**
  - API: `MqttService`, stały `MQTT_CLIENT_ID`;
  - symulator: połączenie `scooter-{numer}` na hulajnogę i `simulator-{pid}` do sterowania;
  - `tools/load`: `probe.ts` i scenariusz Q8 z losowym identyfikatorem.

  Testy API działają bez brokera (`MQTT_ENABLED=false`), CI nie uruchamia brokera.
- **Keepalive:** mqtt.js domyślnie 60 s, więc Last Will przychodzi po około 90 s przy zerwaniu sieci bez zamknięcia gniazda ([ADR 0077](0077-metoda-testow-wydajnosci.md), Q7).

## Rozważane opcje

1. **Anonimowy broker z opisem ryzyka.** Bez pracy, ale backend dalej ufa każdej wiadomości. Na obronie wystarczy telefon w tej samej sieci Wi-Fi, żeby wysłać fałszywe dane.
2. **Jedno wspólne konto urządzeń z ACL po identyfikatorze klienta (`%c`).** Prosta konfiguracja, ale kto zna wspólne hasło, ten podaje dowolny identyfikator i podszywa się pod każdą hulajnogę.
3. **Konto na każdą hulajnogę z ACL `%u`, plik haseł generowany z floty w bazie, hasła wyliczane z sekretu.** Tożsamość urządzenia jest związana z hasłem. Wada: nowa hulajnoga dodana w panelu potrzebuje odświeżenia pliku haseł.
4. **Wtyczka uwierzytelniania (dynamic security albo zewnętrzna usługa HTTP).** Konta zmieniają się bez przeładowania brokera, ale to nowy komponent albo zapis do brokera z API. Za dużo jak na projekt z jedną instancją.

## Decyzja

Opcja 3. Opcja 4 zostaje kierunkiem rozwoju razem z TLS i certyfikatami urządzeń.

### Konta i ACL

| Konto | Identyfikator klienta | Dostęp |
|---|---|---|
| `backend` | `backend` (`use_username_as_clientid`) | odczyt i zapis `scooters/#`, `simulator/#` |
| `{numer}` (np. `0142`, ten sam identyfikator co w temacie) | numer | zapis `scooters/%u/telemetry`, `scooters/%u/status`, `scooters/%u/ack`; odczyt `scooters/%u/cmd` |
| `simulator` | `simulator` | odczyt i zapis `simulator/#` |
| `observer` | `observer` | tylko odczyt `scooters/#` i `simulator/status` (narzędzia pomiarowe, Q8) |

- **Uwierzytelnianie:** `allow_anonymous false`, `use_username_as_clientid true`.
- **Konto backendu:** stały `MQTT_CLIENT_ID` znika, bo identyfikatorem staje się nazwa konta. Sesja trwała backendu ([ADR 0033](0033-telemetria-i-status-floty.md)) zostaje, pod identyfikatorem `backend`.
- **Hulajnogi:** symulator łączy się jako `{numer}` zamiast `scooter-{numer}`. Sesje trwałe pod starymi identyfikatorami wygasną po `persistent_client_expiration` (1 dzień).
- **Port 9001:** nasłuch WebSocket usunięty, bo nikt go nie używa.

### Hasła

- **Wyliczanie:** hasło konta to `base64url(HMAC-SHA256(MQTT_SECRET, "mqtt:" + nazwa))`. `MQTT_SECRET` ma co najmniej 32 znaki i jest w `.env` ([ADR 0083](0083-infrastruktura-lokalna-i-rola-bazy.md)).
- **Kto liczy hasła:** API, symulator, `tools/load` i generator pliku haseł robią to tą samą funkcją z `packages/shared`. Lista haseł nigdzie nie jest przechowywana.
- **Produkcja:** wspólny sekret jest uproszczeniem projektu. Docelowo każde urządzenie ma własny sekret albo certyfikat z produkcji, a backend nie zna haseł urządzeń.
- **Generator plików:** `pnpm infra:mqtt-users` czyta flotę z bazy z `DATABASE_URL` i zapisuje `infra/.generated/mosquitto/passwd` i `acl`. Katalog jest poza repozytorium, a hash ma format `$7$` z losową solą.
  - Plik obejmuje wszystkie hulajnogi z bazy oraz numery od 1 do `SIM_FLEET_SIZE`, więc symulator z większą flotą w bazie pomiarowej też się połączy.
  - Polecenie wysyła brokerowi `SIGHUP` (`docker compose kill -s HUP mosquitto`), więc broker przeładowuje pliki bez restartu.
- **Uruchamianie:** `pnpm infra:up` woła generator przed startem kontenerów. Gdy baza jeszcze nie istnieje, plik powstaje z samych kont stałych i numerów symulatora.
- **Nowa hulajnoga z panelu:** przed pierwszym połączeniem trzeba uruchomić `pnpm infra:mqtt-users`. Opis jest w README i w podpowiedzi formularza hulajnogi. W produkcji tę rolę przejmuje wtyczka z opcji 4.

### Klienci

- **API:**
  - nowe zmienne `MQTT_USERNAME` (domyślnie `backend`) i `MQTT_SECRET`;
  - `MQTT_URL` bez części `user:pass`, a log połączenia pokazuje adres bez poświadczeń (razem z S14, [ADR 0086](0086-dziennik-zdarzen-bezpieczenstwa-i-logi.md));
  - przy `NODE_ENV=production` brak `MQTT_SECRET` zatrzymuje start.
- **Symulator:**
  - `MQTT_SECRET` z `.env`;
  - połączenie sterujące jako `simulator`;
  - keepalive każdej hulajnogi 15 s (`SIM_KEEPALIVE_S`, domyślnie 15).
- **`tools/load`:** konto `observer`.
- **Kontrakt MQTT 1.4.0** ([`asyncapi-mqtt.yaml`](../kontrakty/asyncapi-mqtt.yaml)):
  - opis uwierzytelniania (nazwa = numer hulajnogi, identyfikator klienta = nazwa);
  - lista tematów dozwolonych dla urządzenia;
  - zalecany keepalive 15 s.

  Kontrakt symulatora ([`asyncapi-symulator.yaml`](../kontrakty/asyncapi-symulator.yaml)) dostaje konto `simulator`.

### Wiązanie tożsamości w API (S21)

- **Potwierdzenia:** `handleAck` porównuje hulajnogę komendy z numerem z tematu. Potwierdzenie cudzej komendy jest odrzucane i logowane na poziomie `warn`.
- **Czas urządzenia:** reguła w `packages/core` przyjmuje `ts` odczytu i potwierdzenia tylko w oknie od `now - 24 h` do `now + 30 s`.
  - **W przyszłość:** tolerancja 30 s na różnicę zegarów.
  - **W przeszłość:** 24 h obejmuje odczyty z bufora po utracie łączności.

  Odczyt spoza okna jest odrzucany i liczony w statystyce telemetrii.

## Konsekwencje

Pozytywne:

- Fałszywa telemetria, odblokowanie z pominięciem API i przejęcie sesji backendu wymagają sekretu z `.env`. Na obronie pokażemy, że publikacja bez hasła i jako cudza hulajnoga nie dociera do API (test integracyjny i `mosquitto_pub` w scenariuszu).
- Utrata łączności z zerwaniem sieci jest wykrywana po około 23 s zamiast 90 s. Ponowny pomiar Q7 obejmuje oba warianty z ADR 0077.

Negatywne i ryzyka:

- Dodatkowy krok po dodaniu hulajnogi w panelu. Bez niego nowa hulajnoga nie połączy się z brokerem, a API pokaże ją jako offline. To opisane ograniczenie projektu.
- Wspólny `MQTT_SECRET` w API i symulatorze to jeden punkt kompromitacji. Projekt to akceptuje, a docelowe rozwiązanie jest opisane w pracy.
- Keepalive 15 s to około 33 pakiety PINGREQ na sekundę przy 500 hulajnogach. To pomijalne wobec telemetrii, a ponowny pomiar Q5 to potwierdzi.
- Test integracyjny ACL (`mqtt-acl.integration.test.ts`) uruchamia się tylko przy działającym brokerze z wygenerowanymi plikami, tak jak test Gotenberga. CI go pomija.

## Powiązane

[ADR 0033](0033-telemetria-i-status-floty.md), [ADR 0034](0034-symulator-floty.md), [ADR 0038](0038-wygasanie-komend-mqtt.md), [ADR 0059](0059-symulator-sterowany-z-panelu.md), [ADR 0077](0077-metoda-testow-wydajnosci.md), [ADR 0083](0083-infrastruktura-lokalna-i-rola-bazy.md); przegląd bezpieczeństwa S2, S21; [plan iteracji 9](../iteracje/iteracja-09-jakosc-obrona.md), pytania 3 i 6.

-- Iteracja 9, grupa 11: punkty REST ponad celem Q6 (p95 < 300 ms przy 50 użytkownikach).
--
-- Pod obciążeniem Q6 baza zużywała wszystkie 8 rdzeni kontenera, a lista przejazdów w panelu (strona i licznik)
-- brała 57% czasu bazy, lista hulajnóg 20%. Lista sortuje `… desc nulls last, id asc` (puste na końcu, klucz
-- rozstrzygający na końcu, ADR 0031), a indeksy przejazdów miały porządek `DESC` (puste na początku) bez `id`,
-- więc każda strona wyliczała widok `v_rental_details` dla wszystkich pasujących przejazdów i dopiero sortowała:
-- domyślny widok listy (`-createdAt`) na bazie pomiarowej 2,3 s, filtr 30 dni z `-startedAt` 80 ms.
-- Indeksy w porządku listy pozwalają czytać tylko jedną stronę (2 ms i 11 ms).
CREATE INDEX rentals_created_list_idx ON rentals (created_at DESC NULLS LAST, id);
CREATE INDEX rentals_started_list_idx ON rentals (started_at DESC NULLS LAST, id);

-- `rentals_30d` w `v_fleet_status` (lista i karta hulajnogi) liczył przejazdy hulajnogi z 30 dni przez indeks
-- `ended_at`, czyli przeglądał wszystkie zakończenia z 30 dni dla każdej hulajnogi na stronie (1,1 ms na wiersz).
CREATE INDEX rentals_scooter_ended_idx ON rentals (scooter_id, ended_at) WHERE ended_at IS NOT NULL;

-- Próg niskiej baterii liczony raz na zapytanie. Planista wciągał podzapytanie `(SELECT fn_low_battery_threshold())`
-- do wyrażenia każdego wiersza, więc cennik był czytany dla każdej hulajnogi (stan floty na pulpicie 6 ms zamiast
-- 1,8 ms). `OFFSET 0` zatrzymuje wciąganie; kolumny i wyniki bez zmian (definicja jak w 0008).
CREATE OR REPLACE VIEW v_fleet_list AS
SELECT f.*,
       fn_fleet_status(f.status, f.online, f.battery_pct, t.threshold) AS fleet_status,
       ST_Y(f.position) AS lat,
       ST_X(f.position) AS lon,
       m.range_km AS model_range_km,
       s.version,
       s.status_reason,
       s.status_changed_at
FROM v_fleet_status f
JOIN scooters s ON s.id = f.id
JOIN scooter_models m ON m.id = f.model_id
CROSS JOIN (SELECT fn_low_battery_threshold() AS threshold OFFSET 0) t;

-- Wolne hulajnogi w promieniu (jak w 0006): kandydaci posortowani po odległości, a sprawdzenie stref zakazu
-- i obszaru działania (`fn_scooter_can_ride`, najdroższa część) tylko do wypełnienia limitu, zamiast dla każdej
-- hulajnogi w promieniu (Rynek: 370 sprawdzeń zamiast około 50; 5,1 ms → 2,0 ms). Odczyt `MATERIALIZED` zachowuje
-- kolejność sortowania, więc limit bierze te same najbliższe hulajnogi co wcześniej.
CREATE OR REPLACE FUNCTION fn_nearest_scooters(p_lon double precision, p_lat double precision,
                                               p_radius_m double precision, p_limit integer, p_min_battery integer)
RETURNS TABLE (id uuid, number integer, battery_pct smallint, distance_m double precision)
LANGUAGE sql STABLE AS $$
    WITH candidates AS MATERIALIZED (
        SELECT s.id, s.number, s.battery_pct, s.position,
               ST_Distance(s.position::geography, ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography) AS distance_m
        FROM scooters s
        WHERE s.status = 'AVAILABLE' AND s.position IS NOT NULL
          AND COALESCE(s.battery_pct, 0) >= p_min_battery
          AND ST_DWithin(s.position::geography, ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography, p_radius_m)
        ORDER BY distance_m, s.number
    )
    SELECT c.id, c.number, c.battery_pct, c.distance_m
    FROM candidates c
    WHERE fn_scooter_can_ride(c.position)
    LIMIT p_limit
$$;

-- Pozostałe listy panelu z sortowaniem domyślnym bez pasującego indeksu (pomiar domyślnego widoku każdej listy
-- na bazie pomiarowej): historia stanów 51 s (przyczyna z połączeń bocznych dla każdego z 394 tys. przedziałów
-- przed sortowaniem), paragony 1,8 s, zdarzenia przejazdów 0,6 s, komendy 0,4 s. Indeksy w porządku list.
CREATE INDEX scooter_status_history_list_idx ON scooter_status_history (valid_from DESC NULLS LAST, id);
CREATE INDEX receipts_issued_list_idx ON receipts (issued_at DESC NULLS LAST, id);
CREATE INDEX rental_events_list_idx ON rental_events (created_at DESC NULLS LAST, id DESC NULLS LAST);
CREATE INDEX scooter_commands_sent_list_idx ON scooter_commands (sent_at DESC NULLS LAST, id);

-- Liczba korekt paragonu (`corrections` w `v_receipt_list` i karta paragonu) przeglądała całą tabelę paragonów
-- dla każdego wiersza: 21 ms na paragon przy 150 tys. paragonów.
CREATE INDEX receipts_corrects_idx ON receipts (corrects_receipt_id) WHERE corrects_receipt_id IS NOT NULL;

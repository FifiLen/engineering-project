-- Iteracja 9, grupa 10: raporty `users` i `fleet_usage` ponad progiem podglądu (cel p95 < 3 s za 366 dni, pomiar
-- z 27 listopada 2026: 7,5 s i 3,1 s). Profil podglądu: czas leży w trzech funkcjach SQL, nie w API ani w core.
-- Wyniki funkcji się nie zmieniają (porównanie EXCEPT ALL starej i nowej wersji na bazie pomiarowej: 0 różnic),
-- zmienia się tylko sposób liczenia. Bez widoków zmaterializowanych (ADR 0081 nie powstaje: przyczyną nie było
-- obciążenie bazy).

-- Kohorty: CTE `act` było użyte raz, więc PostgreSQL wstawiał je do skorelowanego podzapytania i skanował przejazdy
-- dla każdej z 91 par miesięcy (7,1 s za 366 dni). Teraz liczebność kohort i aktywni w miesiącach liczą się raz
-- (grupowanie), a pary miesięcy dostają je złączeniem (0,12 s). Te same definicje co w 0013.
CREATE OR REPLACE FUNCTION fn_report_users_cohorts(p_from timestamptz, p_to timestamptz)
RETURNS TABLE (cohort_month date, cohort_size integer, month_offset integer, active_users integer)
LANGUAGE sql STABLE AS $$
    WITH months AS (
        SELECT m::date AS month
        FROM generate_series(date_trunc('month', p_from AT TIME ZONE 'Europe/Warsaw'),
                             (p_to AT TIME ZONE 'Europe/Warsaw') - interval '1 microsecond', interval '1 month') m
        WHERE p_to > p_from),
    cohort AS MATERIALIZED (
        SELECT u.id, date_trunc('month', u.created_at AT TIME ZONE 'Europe/Warsaw')::date AS month
        FROM users u WHERE u.created_at >= p_from AND u.created_at < p_to),
    sizes AS (SELECT c.month, count(*) AS n FROM cohort c GROUP BY c.month),
    act AS (
        SELECT c.month AS cohort_month, date_trunc('month', r.started_at AT TIME ZONE 'Europe/Warsaw')::date AS month,
               count(DISTINCT r.user_id) AS n
        FROM rentals r JOIN cohort c ON c.id = r.user_id
        WHERE r.started_at >= p_from AND r.started_at < p_to
        GROUP BY 1, 2)
    SELECT cm.month, COALESCE(s.n, 0)::integer,
           ((extract(year FROM am.month) * 12 + extract(month FROM am.month))
            - (extract(year FROM cm.month) * 12 + extract(month FROM cm.month)))::integer,
           COALESCE(a.n, 0)::integer
    FROM months cm JOIN months am ON am.month >= cm.month
    LEFT JOIN sizes s ON s.month = cm.month
    LEFT JOIN act a ON a.cohort_month = cm.month AND a.month = am.month
    ORDER BY cm.month, am.month
$$;

-- Wykorzystanie floty na hulajnogę: przedziały historii najpierw sumowane po (hulajnoga, stan, łączność), dopiero
-- potem kategoria i sumy narastające. Wcześniej kategoria i sześć sum `numeric` z filtrem liczyły się dla każdego
-- z 394 tys. przedziałów (1,06 s → 0,64 s). Zaokrąglenie sum narastających jak w 0014.
CREATE OR REPLACE FUNCTION fn_report_fleet_usage_by_scooter(p_from timestamptz, p_to timestamptz,
                                                            p_model_id uuid DEFAULT NULL, p_scooter_id uuid DEFAULT NULL)
RETURNS TABLE (scooter_id uuid, scooter_number integer, model_id uuid, model_code text, model_name text,
               current_status scooter_status, history_from timestamptz, period_seconds bigint, tracked_seconds bigint,
               in_ride_seconds bigint, reserved_seconds bigint, available_seconds bigint, service_seconds bigint,
               offline_seconds bigint, retired_seconds bigint, untracked_ride_seconds bigint, rides integer,
               ride_seconds bigint, distance_m bigint, revenue_gross bigint, odometer_m bigint)
LANGUAGE sql STABLE AS $$
    WITH b AS (SELECT p_from AS f, GREATEST(p_from, LEAST(p_to, now())) AS t),
    sc AS (
        SELECT s.id, s.number, s.model_id, s.status, s.odometer_m FROM scooters s
        WHERE (s.created_at < p_to
               OR EXISTS (SELECT 1 FROM scooter_status_history x WHERE x.scooter_id = s.id AND x.valid_from < p_to))
          AND (p_model_id IS NULL OR s.model_id = p_model_id) AND (p_scooter_id IS NULL OR s.id = p_scooter_id)),
    hist AS (
        SELECT h.scooter_id, h.status, h.online,
               sum(extract(epoch FROM LEAST(COALESCE(h.valid_to, b.t), b.t) - GREATEST(h.valid_from, b.f))) AS secs
        FROM scooter_status_history h CROSS JOIN b
        WHERE h.scooter_id IN (SELECT id FROM sc)
          AND tstzrange(h.valid_from, h.valid_to) && tstzrange(b.f, b.t)
        GROUP BY h.scooter_id, h.status, h.online),
    hc AS (SELECT scooter_id, fn_scooter_time_category(status, online) AS category, secs FROM hist),
    hs AS (
        SELECT scooter_id,
               round(COALESCE(sum(secs) FILTER (WHERE category = 'IN_RIDE'), 0)) AS c1,
               round(COALESCE(sum(secs) FILTER (WHERE category IN ('IN_RIDE', 'RESERVED')), 0)) AS c2,
               round(COALESCE(sum(secs) FILTER (WHERE category IN ('IN_RIDE', 'RESERVED', 'AVAILABLE')), 0)) AS c3,
               round(COALESCE(sum(secs) FILTER (WHERE category IN ('IN_RIDE', 'RESERVED', 'AVAILABLE', 'SERVICE')), 0))
                   AS c4,
               round(COALESCE(sum(secs) FILTER (WHERE category <> 'RETIRED'), 0)) AS c5,
               round(COALESCE(sum(secs), 0)) AS c6
        FROM hc GROUP BY scooter_id),
    hf AS (
        SELECT h.scooter_id, min(h.valid_from) AS history_from FROM scooter_status_history h
        WHERE h.scooter_id IN (SELECT id FROM sc) GROUP BY h.scooter_id),
    rd AS (
        SELECT r.scooter_id, count(*) AS rides, sum(r.ride_seconds) AS ride_seconds, sum(r.distance_m) AS distance_m
        FROM rentals r
        WHERE r.scooter_id IN (SELECT id FROM sc) AND r.started_at >= p_from AND r.started_at < p_to
        GROUP BY r.scooter_id),
    ut AS (
        SELECT r.scooter_id,
               sum(GREATEST(0, extract(epoch FROM LEAST(COALESCE(r.ended_at, b.t), b.t, COALESCE(hf.history_from, b.t))
                                            - GREATEST(r.started_at, b.f)))) AS secs
        FROM rentals r CROSS JOIN b LEFT JOIN hf ON hf.scooter_id = r.scooter_id
        WHERE r.scooter_id IN (SELECT id FROM sc) AND r.started_at IS NOT NULL
          AND r.started_at < LEAST(b.t, COALESCE(hf.history_from, b.t)) AND COALESCE(r.ended_at, b.t) > b.f
        GROUP BY r.scooter_id),
    rv AS (
        SELECT x.scooter_id, sum(rc.total_amount) AS gross
        FROM receipts rc
        JOIN rentals x ON x.id = COALESCE(rc.rental_id, (SELECT o.rental_id FROM receipts o WHERE o.id = rc.corrects_receipt_id))
        WHERE x.scooter_id IN (SELECT id FROM sc) AND rc.issued_at >= p_from AND rc.issued_at < p_to
        GROUP BY x.scooter_id)
    SELECT sc.id, sc.number, sc.model_id, m.code, m.name, sc.status, hf.history_from,
           round(extract(epoch FROM b.t - b.f))::bigint,
           COALESCE(hs.c6, 0)::bigint, COALESCE(hs.c1, 0)::bigint, COALESCE(hs.c2 - hs.c1, 0)::bigint,
           COALESCE(hs.c3 - hs.c2, 0)::bigint, COALESCE(hs.c4 - hs.c3, 0)::bigint, COALESCE(hs.c5 - hs.c4, 0)::bigint,
           COALESCE(hs.c6 - hs.c5, 0)::bigint, round(COALESCE(ut.secs, 0))::bigint,
           COALESCE(rd.rides, 0)::integer, COALESCE(rd.ride_seconds, 0)::bigint, COALESCE(rd.distance_m, 0)::bigint,
           COALESCE(rv.gross, 0)::bigint, sc.odometer_m
    FROM sc CROSS JOIN b
    JOIN scooter_models m ON m.id = sc.model_id
    LEFT JOIN hs ON hs.scooter_id = sc.id
    LEFT JOIN hf ON hf.scooter_id = sc.id
    LEFT JOIN rd ON rd.scooter_id = sc.id
    LEFT JOIN ut ON ut.scooter_id = sc.id
    LEFT JOIN rv ON rv.scooter_id = sc.id
    ORDER BY sc.number
$$;

-- Szereg floty: to samo grupowanie po stanie w każdym przedziale (1,07 s → 0,67 s za 366 dni po miesiącach).
CREATE OR REPLACE FUNCTION fn_report_fleet_usage_series(p_from timestamptz, p_to timestamptz, p_granularity text,
                                                        p_model_id uuid DEFAULT NULL, p_scooter_id uuid DEFAULT NULL)
RETURNS TABLE (bucket date, bucket_from timestamptz, bucket_to timestamptz, period_seconds bigint, scooters integer,
               in_ride_seconds bigint, reserved_seconds bigint, available_seconds bigint, service_seconds bigint,
               offline_seconds bigint, retired_seconds bigint, rides integer)
LANGUAGE sql STABLE AS $$
    WITH bk AS (
        SELECT b.bucket, b.bucket_from, b.bucket_to, GREATEST(b.bucket_from, LEAST(b.bucket_to, now())) AS t
        FROM fn_report_buckets(p_from, p_to, p_granularity) b),
    sc AS (
        SELECT s.id FROM scooters s
        WHERE (p_model_id IS NULL OR s.model_id = p_model_id) AND (p_scooter_id IS NULL OR s.id = p_scooter_id)),
    hist AS (
        SELECT bk.bucket, h.scooter_id, h.status, h.online,
               sum(extract(epoch FROM LEAST(COALESCE(h.valid_to, bk.t), bk.t) - GREATEST(h.valid_from, bk.bucket_from)))
                   AS secs
        FROM bk JOIN scooter_status_history h
          ON tstzrange(h.valid_from, h.valid_to) && tstzrange(bk.bucket_from, bk.t)
        WHERE h.scooter_id IN (SELECT id FROM sc)
        GROUP BY bk.bucket, h.scooter_id, h.status, h.online),
    hc AS (SELECT bucket, scooter_id, fn_scooter_time_category(status, online) AS category, secs FROM hist),
    hs AS (
        SELECT bucket, count(DISTINCT scooter_id) AS scooters,
               round(COALESCE(sum(secs) FILTER (WHERE category = 'IN_RIDE'), 0)) AS c1,
               round(COALESCE(sum(secs) FILTER (WHERE category IN ('IN_RIDE', 'RESERVED')), 0)) AS c2,
               round(COALESCE(sum(secs) FILTER (WHERE category IN ('IN_RIDE', 'RESERVED', 'AVAILABLE')), 0)) AS c3,
               round(COALESCE(sum(secs) FILTER (WHERE category IN ('IN_RIDE', 'RESERVED', 'AVAILABLE', 'SERVICE')), 0))
                   AS c4,
               round(COALESCE(sum(secs) FILTER (WHERE category <> 'RETIRED'), 0)) AS c5,
               round(COALESCE(sum(secs), 0)) AS c6
        FROM hc GROUP BY bucket),
    rd AS (
        SELECT bk.bucket, count(r.id) AS rides
        FROM bk JOIN rentals r ON r.started_at >= bk.bucket_from AND r.started_at < bk.bucket_to
        WHERE r.scooter_id IN (SELECT id FROM sc)
        GROUP BY bk.bucket)
    SELECT bk.bucket, bk.bucket_from, bk.bucket_to, round(extract(epoch FROM bk.t - bk.bucket_from))::bigint,
           COALESCE(hs.scooters, 0)::integer, COALESCE(hs.c1, 0)::bigint, COALESCE(hs.c2 - hs.c1, 0)::bigint,
           COALESCE(hs.c3 - hs.c2, 0)::bigint, COALESCE(hs.c4 - hs.c3, 0)::bigint, COALESCE(hs.c5 - hs.c4, 0)::bigint,
           COALESCE(hs.c6 - hs.c5, 0)::bigint, COALESCE(rd.rides, 0)::integer
    FROM bk
    LEFT JOIN hs ON hs.bucket = bk.bucket
    LEFT JOIN rd ON rd.bucket = bk.bucket
    ORDER BY bk.bucket
$$;

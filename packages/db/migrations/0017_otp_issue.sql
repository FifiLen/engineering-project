-- 0017: atomowa wysyłka kodu SMS (iteracja 9, grupa 5; S6 z przeglądu bezpieczeństwa, ADR 0079).
-- Wcześniej API odczytywało czasy wysłanych kodów, sprawdzało przerwę 60 s i limit kodów na godzinę, a potem
-- zapisywało nowy kod. Równoległe żądania na ten sam numer przechodziły sprawdzenie razem i każde wysyłało SMS.
-- `INSERT … SELECT … WHERE NOT EXISTS` tego nie naprawia: przy READ COMMITTED dwa żądania nie widzą swoich
-- niezatwierdzonych wierszy. Funkcja bierze blokadę doradczą na numer do końca transakcji, więc żądania na ten sam
-- numer sprawdzają i zapisują po kolei. Reguły (przerwa, limit, komunikaty) zostają w packages/core i przychodzą
-- tu jako parametry.

-- Identyfikator nowego kodu albo NULL, gdy od ostatniego kodu na numer minęło mniej niż p_cooldown_seconds albo
-- w ostatniej godzinie wysłano już p_max_per_hour kodów. API wysyła SMS tylko po identyfikatorze.
CREATE FUNCTION fn_otp_issue(
    p_phone text,
    p_code_hash text,
    p_expires_at timestamptz,
    p_purpose otp_purpose,
    p_now timestamptz,
    p_cooldown_seconds integer,
    p_max_per_hour integer
)
RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
    v_last timestamptz;
    v_count integer;
    v_id uuid;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended('otp_issue:' || p_phone, 0));

    SELECT max(created_at), count(*)
      INTO v_last, v_count
      FROM otp_codes
     WHERE phone = p_phone
       AND created_at > p_now - interval '1 hour';

    IF v_last IS NOT NULL AND v_last > p_now - make_interval(secs => p_cooldown_seconds) THEN
        RETURN NULL;
    END IF;
    IF v_count >= p_max_per_hour THEN
        RETURN NULL;
    END IF;

    INSERT INTO otp_codes (phone, code_hash, expires_at, purpose, created_at)
    VALUES (p_phone, p_code_hash, p_expires_at, p_purpose, p_now)
    RETURNING id INTO v_id;
    RETURN v_id;
END;
$$;

COMMENT ON FUNCTION fn_otp_issue(text, text, timestamptz, otp_purpose, timestamptz, integer, integer) IS
    'Zapisuje kod SMS, gdy numer nie przekroczył przerwy i limitu na godzinę; NULL przy odmowie (S6, iteracja 9).';

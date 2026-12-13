-- 0016: atomowe limity prób logowania (iteracja 9, grupa 4; S5 z przeglądu bezpieczeństwa).
-- Wcześniej API odczytywało licznik prób, oceniało kod albo hasło i dopiero potem zapisywało wynik. Równoległe
-- żądania odczytywały ten sam licznik, więc w jednym oknie dało się sprawdzić wiele kodów zamiast pięciu.
-- Teraz próba jest rezerwowana jednym `UPDATE … RETURNING` z warunkiem limitu, zanim API porówna kod albo hasło:
-- równoległych prób jest najwyżej tyle, ile zostało w limicie. Reguły (limit, długość blokady, komunikaty) zostają
-- w packages/core i przychodzą tu jako parametry.

-- =====================================================================
-- Kod SMS klienta
-- =====================================================================

-- Numer próby (1…p_max) dla kodu, który można jeszcze sprawdzić; NULL, gdy kod jest zużyty, przeterminowany albo
-- wyczerpał próby. Próba liczy się przed porównaniem kodu, także gdy kod okaże się dobry (kod jest wtedy zużywany).
CREATE FUNCTION fn_otp_take_attempt(p_id uuid, p_max integer, p_now timestamptz)
RETURNS integer
LANGUAGE sql
AS $$
    UPDATE otp_codes
       SET attempts = attempts + 1
     WHERE id = p_id
       AND attempts < p_max
       AND consumed_at IS NULL
       AND expires_at > p_now
    RETURNING attempts;
$$;

COMMENT ON FUNCTION fn_otp_take_attempt(uuid, integer, timestamptz) IS
    'Rezerwuje próbę kodu SMS przed porównaniem; NULL, gdy kodu nie można już sprawdzić (S5, iteracja 9).';

-- =====================================================================
-- Logowanie operatora (hasło i kod TOTP liczą się razem)
-- =====================================================================

-- Numer próby (1…p_max) dla aktywnego konta z hasłem; NULL, gdy konto jest zablokowane albo wszystkie próby z limitu
-- są w toku. Wygasła blokada zeruje licznik, więc pierwsza próba po niej ma numer 1. Licznik obejmuje próby nieudane
-- i trwające; udane hasło oddaje swoją próbę (`fn_staff_settle_login_attempt`), a udany kod TOTP zeruje licznik.
CREATE FUNCTION fn_staff_take_login_attempt(p_staff uuid, p_max integer, p_now timestamptz)
RETURNS integer
LANGUAGE sql
AS $$
    UPDATE staff
       SET failed_logins = CASE WHEN locked_until IS NOT NULL THEN 1 ELSE failed_logins + 1 END,
           locked_until  = NULL
     WHERE id = p_staff
       AND active
       AND password_hash IS NOT NULL
       AND (locked_until IS NULL OR locked_until <= p_now)
       AND (locked_until IS NOT NULL OR failed_logins < p_max)
    RETURNING failed_logins;
$$;

COMMENT ON FUNCTION fn_staff_take_login_attempt(uuid, integer, timestamptz) IS
    'Rezerwuje próbę logowania operatora przed sprawdzeniem hasła albo kodu; NULL przy blokadzie (S5, iteracja 9).';

-- Wynik próby zarezerwowanej przez `fn_staff_take_login_attempt`:
-- * udana (dobre hasło) oddaje próbę: licznik maleje o jeden, nie poniżej zera;
-- * nieudana z `p_locked_until` (ostatnia próba z limitu według reguły w core) blokuje konto i zeruje licznik;
-- * nieudana bez blokady zostawia licznik, bo próba została policzona przy rezerwacji.
CREATE FUNCTION fn_staff_settle_login_attempt(p_staff uuid, p_succeeded boolean, p_locked_until timestamptz)
RETURNS void
LANGUAGE sql
AS $$
    UPDATE staff
       SET failed_logins = CASE
               WHEN p_succeeded THEN greatest(failed_logins - 1, 0)
               WHEN p_locked_until IS NOT NULL THEN 0
               ELSE failed_logins
           END,
           locked_until = CASE
               WHEN NOT p_succeeded AND p_locked_until IS NOT NULL THEN greatest(locked_until, p_locked_until)
               ELSE locked_until
           END
     WHERE id = p_staff;
$$;

COMMENT ON FUNCTION fn_staff_settle_login_attempt(uuid, boolean, timestamptz) IS
    'Rozlicza próbę logowania operatora: oddanie po dobrym haśle albo blokada po ostatniej próbie (S5, iteracja 9).';

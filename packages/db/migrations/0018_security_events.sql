-- 0018: zdarzenia bezpieczeństwa w dzienniku audytu (iteracja 9, grupa 9; S15 z przeglądu bezpieczeństwa,
-- ADR 0086). Wpisy o nieudanym logowaniu, blokadzie, wylogowaniu, przedłużeniu sesji, ponownym użyciu tokenu
-- odświeżającego i wyczerpaniu prób kodu SMS idą do `audit_log` jak inne wpisy (akcja nie ma ograniczenia w bazie).
-- Migracja dodaje tylko ich rozpoznanie: funkcję z listą akcji (kopia `SECURITY_AUDIT_ACTIONS` z packages/core,
-- zgodność pilnuje test bazy) i kolumnę `security` widoku dziennika do filtra listy i kafelka pulpitu.

CREATE FUNCTION fn_audit_is_security(p_action text) RETURNS boolean
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$
    SELECT p_action = ANY (ARRAY[
        'staff.sign_in_failed',
        'staff.locked',
        'staff.signed_out',
        'staff.session_extended',
        'session.reuse_detected',
        'customer.otp_exhausted'
    ]);
$$;

-- Nowa kolumna na końcu, więc CREATE OR REPLACE zachowuje uprawnienia roli `hulajnogi_app` (migracja 0015).
CREATE OR REPLACE VIEW v_audit_log AS
SELECT a.id,
       a.created_at,
       a.staff_id,
       s.name AS staff_name,
       s.email AS staff_email,
       a.action,
       a.entity_type,
       a.entity_id,
       a.data,
       a.actor,
       fn_audit_is_security(a.action) AS security
  FROM audit_log a
  LEFT JOIN staff s ON s.id = a.staff_id;

-- Kafelek pulpitu liczy zdarzenia z ostatnich 24 h: indeks częściowy po czasie tylko dla tych akcji.
CREATE INDEX audit_log_security_created_at ON audit_log (created_at DESC) WHERE fn_audit_is_security(action);

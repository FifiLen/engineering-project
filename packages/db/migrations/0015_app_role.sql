-- Rola bazy aplikacji i dziennik audytu tylko do dopisywania (ADR 0083; przegląd bezpieczeństwa S1, S16).
--
-- API łączy się jako `hulajnogi_app`: bez SUPERUSER, CREATEDB, CREATEROLE i BYPASSRLS, bez prawa tworzenia obiektów
-- w schemacie `public`. Migracje, seed, generator historii i narzędzia zostają przy roli właściciela. Hasło roli
-- ustawia `pnpm infra:secrets`, nie migracja (role są wspólne dla klastra, a testy tworzą wiele baz naraz).

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hulajnogi_app') THEN
        CREATE ROLE hulajnogi_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    END IF;
EXCEPTION
    -- Równoległe migracje baz testowych w jednym klastrze: rolę utworzyła już inna baza.
    WHEN duplicate_object OR unique_violation THEN NULL;
END
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO hulajnogi_app;

-- Dane: DML na tabelach i widokach, sekwencje, funkcje i procedury.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO hulajnogi_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO hulajnogi_app;
GRANT EXECUTE ON ALL ROUTINES IN SCHEMA public TO hulajnogi_app;

-- Obiekty z kolejnych migracji (tworzone przez tę samą rolę właściciela). Nowa tabela tylko do dopisywania
-- potrzebuje w swojej migracji własnego REVOKE jak niżej.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO hulajnogi_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO hulajnogi_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON ROUTINES TO hulajnogi_app;

-- Stan migracji to sprawa właściciela.
REVOKE ALL ON schema_migrations FROM hulajnogi_app;

-- Tabele tylko do dopisywania: aplikacja dopisuje i czyta. Historię stanów hulajnóg prowadzi wyzwalacz na `scooters`
-- (SECURITY DEFINER niżej), więc aplikacja tylko ją czyta. Kaskada po usunięciu hulajnogi działa z uprawnieniami
-- właściciela tabeli.
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log, wallet_ledger, telemetry FROM hulajnogi_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON scooter_status_history FROM hulajnogi_app;

-- Procedury i funkcje wyzwalaczy, które robią to, czego rola aplikacji nie może: partycje telemetrii (CREATE,
-- ATTACH, DROP TABLE) i historia stanów. Właścicielem zostaje rola migracji; `search_path` przypięty, żeby funkcja
-- nie rozwiązywała nazw w schemacie podstawionym przez wywołującego.
ALTER PROCEDURE sp_ensure_telemetry_partitions SECURITY DEFINER SET search_path = public, pg_temp;
ALTER PROCEDURE sp_purge_telemetry SECURITY DEFINER SET search_path = public, pg_temp;
ALTER FUNCTION trg_scooter_status_history() SECURITY DEFINER SET search_path = public, pg_temp;
REVOKE EXECUTE ON PROCEDURE sp_ensure_telemetry_partitions, sp_purge_telemetry FROM PUBLIC;
GRANT EXECUTE ON PROCEDURE sp_ensure_telemetry_partitions, sp_purge_telemetry TO hulajnogi_app;

-- Dziennik audytu tylko do dopisywania także dla właściciela, jak `wallet_ledger` i `scooter_status_history`.
-- Kaskada nie dotyczy dziennika (brak ON DELETE CASCADE), więc wyzwalacz nie ma wyjątków. Przyszła retencja będzie
-- procedurą, która sama zapisze wpis o usunięciu (ADR 0083).
CREATE FUNCTION trg_audit_log_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'AUDIT_LOG_APPEND_ONLY' USING ERRCODE = 'raise_exception';
END
$$;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION trg_audit_log_append_only();
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_log
    FOR EACH STATEMENT EXECUTE FUNCTION trg_audit_log_append_only();

-- Kolejka zadań pg-boss (ADR 0037) w schemacie należącym do roli aplikacji: pg-boss sam tworzy i migruje w nim swoje
-- tabele, typy i funkcje (`createSchema: false`, bo CREATE SCHEMA wymaga prawa CREATE na bazie). W istniejącej bazie
-- obiekty utworzone wcześniej przez właściciela zmieniają właściciela.
DO $$
DECLARE
    obj record;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'pgboss') THEN
        CREATE SCHEMA pgboss AUTHORIZATION hulajnogi_app;
        RETURN;
    END IF;
    ALTER SCHEMA pgboss OWNER TO hulajnogi_app;
    FOR obj IN
        SELECT c.relname, c.relkind FROM pg_class c
        WHERE c.relnamespace = 'pgboss'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
          -- Sekwencje kolumn tożsamości i seriali zmieniają właściciela razem z tabelą.
          AND NOT (c.relkind = 'S' AND EXISTS (
              SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype IN ('a', 'i')))
    LOOP
        EXECUTE format('ALTER %s pgboss.%I OWNER TO hulajnogi_app',
                       CASE obj.relkind WHEN 'S' THEN 'SEQUENCE' WHEN 'v' THEN 'VIEW'
                                        WHEN 'm' THEN 'MATERIALIZED VIEW' WHEN 'f' THEN 'FOREIGN TABLE'
                                        ELSE 'TABLE' END, obj.relname);
    END LOOP;
    FOR obj IN SELECT p.oid::regprocedure AS sig, p.prokind FROM pg_proc p WHERE p.pronamespace = 'pgboss'::regnamespace
    LOOP
        EXECUTE format('ALTER %s %s OWNER TO hulajnogi_app',
                       CASE obj.prokind WHEN 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END, obj.sig);
    END LOOP;
    FOR obj IN
        SELECT t.typname FROM pg_type t
        WHERE t.typnamespace = 'pgboss'::regnamespace AND t.typtype IN ('e', 'c', 'd')
          AND NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.reltype = t.oid)
    LOOP
        EXECUTE format('ALTER TYPE pgboss.%I OWNER TO hulajnogi_app', obj.typname);
    END LOOP;
END
$$;

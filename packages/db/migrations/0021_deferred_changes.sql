-- Iteracja 9, grupa 16: odłożone zmiany z iteracji 5–8 (pytanie 10 planu iteracji 9).

-- Katalog raportów: kto zlecił ostatnie uruchomienie („Ostatnio dziś, 14:32 · P. Mazur”, makieta raporty-katalog).
-- Kolumny dopisane na końcu, więc `CREATE OR REPLACE` zachowuje uprawnienia i zależności widoku z 0013.
CREATE OR REPLACE VIEW v_report_definitions AS
SELECT d.code, d.name, d.description, d.permission_code, d.parameters, d.formats, d.active, d.sort_order,
       (SELECT COALESCE(array_agg(r.name ORDER BY r.name), '{}'::text[])
        FROM role_permissions rp JOIN roles r ON r.id = rp.role_id WHERE rp.permission_code = d.permission_code)
           AS permission_roles,
       d.updated_by, s.name AS updated_by_name, d.updated_at, d.version,
       (SELECT count(*)::integer FROM report_runs rr WHERE rr.report_code = d.code) AS runs,
       lr.id AS last_run_id, lr.created_at AS last_run_at, lr.format AS last_run_format,
       CASE WHEN lr.file_deleted_at IS NOT NULL THEN 'FILE_DELETED' ELSE lr.status::text END AS last_run_state,
       lr.requested_by AS last_run_by, lrs.name AS last_run_by_name
FROM report_definitions d
LEFT JOIN staff s ON s.id = d.updated_by
LEFT JOIN LATERAL (
    SELECT rr.id, rr.created_at, rr.format, rr.status, rr.file_deleted_at, rr.requested_by FROM report_runs rr
    WHERE rr.report_code = d.code ORDER BY rr.created_at DESC LIMIT 1) lr ON true
LEFT JOIN staff lrs ON lrs.id = lr.requested_by;

-- Odczyt powiadomienia przez klienta (`POST /me/notifications/{id}/read`): chwila odczytu nie wyprzedza utworzenia.
-- Bez warunku na stan: baner w wersji web pokazuje powiadomienie przed wynikiem bramki push, więc odczyt może
-- poprzedzić `FAILED` z zadania wysyłki.
ALTER TABLE notifications ADD CONSTRAINT notifications_read_at CHECK (read_at IS NULL OR read_at >= created_at);

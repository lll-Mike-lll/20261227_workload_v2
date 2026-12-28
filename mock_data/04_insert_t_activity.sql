SET NOCOUNT ON;

;WITH req_ref AS (
    SELECT req_id FROM dbo.T_REQUIREMENT WHERE req_no = 'AR-26-0001'
),
seed_data (
    task, status, resp_account_id, resp_role, amt,
    start_date, start_time, due_date, due_time,
    act_date, act_time, approve_account_id
) AS (
    SELECT N'Collect Req.',       'DONE',        'ITA-01', 'SA',            N'2 ชม.',  '2026-08-21', '13:00:00', '2026-08-21', '15:00:00', '2026-08-21', '14:00:00', NULL UNION ALL
    SELECT N'Analyze Req.',       'DONE',        'ITA-01', 'SA',            N'4 ชม.',  '2026-08-25', '08:00:00', '2026-08-25', '12:00:00', '2026-08-25', '12:00:00', NULL UNION ALL
    SELECT N'User Confirm Analy', 'DONE',        'ITA-01', 'SA',            N'1 วัน',   '2026-08-25', '17:00:00', '2026-08-25', '17:00:00', '2026-08-25', '17:28:00', 'USR-01' UNION ALL
    SELECT N'Sup.SA Check',       'DONE',        'ITA-09', 'supSA',         N'2 ชม.',  '2026-08-31', '13:00:00', '2026-08-31', '15:00:00', '2026-08-26', '16:00:00', 'ITA-09' UNION ALL
    SELECT N'Sup.Pgm Check',      'DONE',        'ITS-02', 'programer',     N'2 ชม.',  '2026-09-24', '10:00:00', '2026-09-24', '12:00:00', '2026-09-02', '16:00:00', 'ITS-10' UNION ALL
    SELECT N'Vice.Pgm Check',     'DONE',        'ITS-11', 'viceProgramer', N'2 ชม.',  '2026-09-04', '15:00:00', '2026-09-04', '17:00:00', '2026-09-03', '09:07:00', 'ITS-11' UNION ALL
    SELECT N'Analyze Req.',       'DONE',        'ITA-01', 'SA',            N'2 ชม.',  '2026-09-04', '10:00:00', '2026-09-04', '12:00:00', '2026-09-04', '12:00:00', NULL UNION ALL
    SELECT N'Vice.Pgm Check',     'DONE',        'ITS-11', 'viceProgramer', N'1 ชม.',  '2026-09-07', '16:00:00', '2026-09-07', '17:00:00', '2026-09-07', '10:16:00', 'ITS-11' UNION ALL
    SELECT N'Vice.SA Check',      'DONE',        'ITS-01', 'mgr',           N'2 ชม.',  '2026-09-11', '09:00:00', '2026-09-11', '11:00:00', '2026-09-09', NULL,       'ITS-01' UNION ALL
    SELECT N'Coding',             'DONE',        'ITS-03', 'programer',     N'6 ชม.',  '2026-09-22', '08:00:00', '2026-09-22', '15:00:00', '2026-09-23', '08:00:00', NULL UNION ALL
    SELECT N'SA Test',            'DONE',        'ITA-01', 'SA',            N'4 ชม.',  '2026-09-28', '13:00:00', '2026-09-28', '17:00:00', '2026-09-28', '18:00:00', NULL UNION ALL
    SELECT N'User Test',          'DONE',        'ITA-01', 'SA',            N'2 วัน',   '2026-09-29', '08:00:00', '2026-10-01', '17:00:00', '2026-10-13', NULL,       'USR-01' UNION ALL
    SELECT N'SA Test',            'DONE',        'ITA-01', 'SA',            N'4 ชม.',  '2026-11-02', '10:00:00', '2026-11-02', '15:00:00', '2026-11-02', '15:00:00', NULL UNION ALL
    SELECT N'Coding',             'DONE',        'ITS-03', 'programer',     N'3 ชม.',  '2026-11-10', '09:00:00', '2026-11-10', '12:00:00', '2026-11-10', '10:00:00', NULL UNION ALL
    SELECT N'SA Test',            'DONE',        'ITA-01', 'SA',            N'2 ชม.',  '2026-11-13', '08:00:00', '2026-11-13', '10:00:00', '2026-11-13', NULL,       NULL UNION ALL
    SELECT N'User Test',          'DONE',        'ITA-01', 'SA',            N'14 วัน',  '2026-11-16', '08:00:00', '2026-12-04', '17:00:00', '2026-12-08', NULL,       NULL UNION ALL
    SELECT N'Upgrade Program',    'DONE',        'ITS-04', 'programer',     N'1 วัน',   '2026-12-18', '08:00:00', '2026-12-18', '17:00:00', '2026-12-18', NULL,       NULL UNION ALL
    SELECT N'Coding',             'DONE',        'ITS-03', 'programer',     N'4 ชม.',  '2026-12-22', '08:00:00', '2026-12-22', '12:00:00', '2026-12-22', '12:00:00', NULL UNION ALL
    SELECT N'SA Test',            'IN_PROGRESS', 'ITA-01', 'SA',            N'2 ชม.',  '2026-12-24', '08:00:00', '2026-12-24', '10:00:00', NULL,         NULL,       NULL
)
INSERT INTO dbo.T_ACTIVITY (
    req_id, task, status, responsible_emp_code, resp_role, amt,
    start_date, start_time, due_date, due_time,
    act_date, act_time, approve_by_emp_code
)
SELECT
    r.req_id,
    s.task,
    s.status,
    emp_resp.emp_code,
    s.resp_role,
    s.amt,
    s.start_date,
    s.start_time,
    s.due_date,
    s.due_time,
    s.act_date,
    s.act_time,
    emp_appr.emp_code
FROM seed_data s
CROSS JOIN req_ref r
INNER JOIN dbo.M_EMPLOYEE emp_resp
    ON emp_resp.account_id = s.resp_account_id
LEFT JOIN dbo.M_EMPLOYEE emp_appr
    ON emp_appr.account_id = s.approve_account_id;

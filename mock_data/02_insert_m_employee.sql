SET NOCOUNT ON;

INSERT INTO dbo.M_EMPLOYEE (emp_code, account_id, role, team, full_name)
VALUES
    -- SA team (ITA-01 .. ITA-08)
    ('EMP-001', 'ITA-01', 'SA',            N'Team A',     N'Po'),
    ('EMP-008', 'ITA-02', 'SA',            N'Team A',     N'Korn'),
    ('EMP-009', 'ITA-03', 'SA',            N'Team A',     N'Ying'),
    ('EMP-010', 'ITA-04', 'SA',            N'Team A',     N'May'),
    ('EMP-011', 'ITA-05', 'SA',            N'Team B',     N'Fluk'),
    ('EMP-012', 'ITA-06', 'SA',            N'Team B',     N'Vew'),
    ('EMP-013', 'ITA-07', 'SA',            N'Team B',     N'Phao'),
    ('EMP-014', 'ITA-08', 'SA',            N'Team B',     N'XXX'),

    -- 2 sup SA
    ('EMP-002', 'ITA-09', 'supSA',         N'Team A',     N'Dol'),
    ('EMP-015', 'ITA-10', 'supSA',         N'Team B',     N'SupSA2'),

    -- 1 vice SA
    ('EMP-016', 'ITA-11', 'viceSA',        N'SA',         N'ViceSA1'),

    -- 1 manager
    ('EMP-005', 'ITS-01', 'mgr',           N'Management', N'Maxz'),

    -- 10 users (USR-01 .. USR-10)
    ('EMP-017', 'USR-01', 'user',          N'Business',   N'User01'),
    ('EMP-018', 'USR-02', 'user',          N'Business',   N'User02'),
    ('EMP-019', 'USR-03', 'user',          N'Business',   N'User03'),
    ('EMP-020', 'USR-04', 'user',          N'Business',   N'User04'),
    ('EMP-021', 'USR-05', 'user',          N'Business',   N'User05'),
    ('EMP-022', 'USR-06', 'user',          N'Business',   N'User06'),
    ('EMP-023', 'USR-07', 'user',          N'Business',   N'User07'),
    ('EMP-024', 'USR-08', 'user',          N'Business',   N'User08'),
    ('EMP-025', 'USR-09', 'user',          N'Business',   N'User09'),
    ('EMP-026', 'USR-10', 'user',          N'Business',   N'User10'),

    -- 8 programmers
    ('EMP-003', 'ITS-02', 'programer',     N'PGM',        N'Arm'),
    ('EMP-006', 'ITS-03', 'programer',     N'PGM',        N'Kaw'),
    ('EMP-007', 'ITS-04', 'programer',     N'PGM',        N'Top'),
    ('EMP-027', 'ITS-05', 'programer',     N'PGM',        N'PGM04'),
    ('EMP-028', 'ITS-06', 'programer',     N'PGM',        N'PGM05'),
    ('EMP-029', 'ITS-07', 'programer',     N'PGM',        N'PGM06'),
    ('EMP-030', 'ITS-08', 'programer',     N'PGM',        N'PGM07'),
    ('EMP-031', 'ITS-09', 'programer',     N'PGM',        N'PGM08'),

    -- 1 sup programmer & 1 vice programmer
    ('EMP-032', 'ITS-10', 'supProgramer',  N'PGM',        N'SupPGM1'),
    ('EMP-004', 'ITS-11', 'viceProgramer', N'PGM',        N'Kwang');

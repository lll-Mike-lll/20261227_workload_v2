SET NOCOUNT ON;

INSERT INTO dbo.T_REQUIREMENT (
    req_no, created_by, assigned_sa, due_date, detail, software, software_other
)
VALUES
    ('AR-26-0001', 'EMP-017', 'EMP-001', '2026-12-24', N'Mock requirement for main activity schedule', 'D365',   NULL),
    ('AR-26-0002', 'EMP-018', 'EMP-008', '2026-11-15', N'Export monthly sales summary to Excel',       'EXCEL',  NULL),
    ('AR-26-0003', 'EMP-019', 'EMP-011', '2026-12-01', N'Patch legacy AX4.0 inventory report',         'AX4.0',  NULL),
    ('AR-26-0004', 'EMP-020', NULL,      '2026-12-30', N'Custom portal integration request',           'OTHERS', N'Internal Web Portal');

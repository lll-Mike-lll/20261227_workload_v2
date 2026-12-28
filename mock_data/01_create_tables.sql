-- Consolidated SQL Server (T-SQL) DDL (v2)
-- Tables: dbo.M_EMPLOYEE, dbo.T_REQUIREMENT, dbo.T_ACTIVITY

CREATE TABLE dbo.M_EMPLOYEE (
    emp_id          INT             IDENTITY(1,1) NOT NULL,
    emp_code        VARCHAR(20)     NOT NULL,
    account_id      VARCHAR(20)     NOT NULL,
    role            VARCHAR(20)     NOT NULL,
    team            NVARCHAR(50)    NULL,
    full_name       NVARCHAR(100)   NOT NULL,
    is_active       BIT             NOT NULL CONSTRAINT DF_M_EMP_ACTIVE DEFAULT (1),

    CONSTRAINT PK_M_EMPLOYEE PRIMARY KEY (emp_id),
    CONSTRAINT UQ_M_EMPLOYEE_CODE UNIQUE (emp_code),
    CONSTRAINT UQ_M_EMPLOYEE_ACCOUNT UNIQUE (account_id),
    CONSTRAINT CK_M_EMP_ROLE CHECK (
        role IN (
            'SA', 'supSA', 'viceSA', 'mgr',
            'programer', 'supProgramer', 'viceProgramer',
            'user'
        )
    ),
    CONSTRAINT CK_M_EMP_ACCOUNT_PREFIX CHECK (
        (role IN ('SA', 'supSA', 'viceSA') AND account_id LIKE 'ITA-%') OR
        (role IN ('mgr', 'programer', 'supProgramer', 'viceProgramer') AND account_id LIKE 'ITS-%') OR
        (role = 'user' AND account_id LIKE 'USR-%')
    )
);

CREATE TABLE dbo.T_REQUIREMENT (
    req_id          INT             IDENTITY(1,1) NOT NULL,
    req_no          VARCHAR(15)     NOT NULL,
    created_by      VARCHAR(20)     NOT NULL,
    assigned_sa     VARCHAR(20)     NULL,
    create_date     DATETIME2(0)    NOT NULL CONSTRAINT DF_T_REQ_CREATE_DT DEFAULT (SYSUTCDATETIME()),
    due_date        DATE            NULL,
    detail          NVARCHAR(MAX)   NOT NULL,
    software        VARCHAR(20)     NOT NULL,
    software_other  NVARCHAR(100)   NULL,

    CONSTRAINT PK_T_REQUIREMENT PRIMARY KEY (req_id),
    CONSTRAINT UQ_T_REQUIREMENT_NO UNIQUE (req_no),
    CONSTRAINT CK_T_REQ_NO_FORMAT CHECK (
        req_no LIKE 'AR-[0-9][0-9]-[0-9][0-9][0-9][0-9]'
    ),
    CONSTRAINT CK_T_REQ_SOFTWARE CHECK (
        software IN ('EXCEL', 'AX4.0', 'D365', 'OTHERS')
    ),
    CONSTRAINT CK_T_REQ_SOFTWARE_OTHER CHECK (
        (software = 'OTHERS' AND software_other IS NOT NULL) OR
        (software <> 'OTHERS')
    ),
    CONSTRAINT FK_T_REQ_CREATED_BY FOREIGN KEY (created_by)
        REFERENCES dbo.M_EMPLOYEE (emp_code),
    CONSTRAINT FK_T_REQ_ASSIGNED_SA FOREIGN KEY (assigned_sa)
        REFERENCES dbo.M_EMPLOYEE (emp_code)
);

CREATE INDEX IX_T_REQ_DUE_ASSIGNED
    ON dbo.T_REQUIREMENT (due_date, assigned_sa);

CREATE TABLE dbo.T_ACTIVITY (
    activity_id             INT             IDENTITY(1,1) NOT NULL,
    req_id                  INT             NOT NULL,
    task                    NVARCHAR(100)   NOT NULL,
    status                  VARCHAR(20)     NOT NULL CONSTRAINT DF_T_ACT_STATUS DEFAULT ('WAITING'),
    responsible_emp_code    VARCHAR(20)     NOT NULL,
    resp_role               VARCHAR(20)     NOT NULL,
    amt                     NVARCHAR(20)    NULL,
    start_date              DATE            NULL,
    start_time              TIME(0)         NULL,
    due_date                DATE            NULL,
    due_time                TIME(0)         NULL,
    act_date                DATE            NULL,
    act_time                TIME(0)         NULL,
    approve_by_emp_code     VARCHAR(20)     NULL,

    CONSTRAINT PK_T_ACTIVITY PRIMARY KEY (activity_id),
    CONSTRAINT FK_T_ACT_REQ FOREIGN KEY (req_id)
        REFERENCES dbo.T_REQUIREMENT (req_id),
    CONSTRAINT FK_T_ACT_RESPONSIBLE FOREIGN KEY (responsible_emp_code)
        REFERENCES dbo.M_EMPLOYEE (emp_code),
    CONSTRAINT FK_T_ACT_APPROVE_BY FOREIGN KEY (approve_by_emp_code)
        REFERENCES dbo.M_EMPLOYEE (emp_code),
    CONSTRAINT CK_T_ACT_STATUS CHECK (
        status IN (
            'WAITING', 'IN_PROGRESS', 'PENDING_REVIEW',
            'DONE', 'ON_HOLD', 'CANCELLED'
        )
    ),
    CONSTRAINT CK_T_ACT_RESP_ROLE CHECK (
        resp_role IN (
            'SA', 'supSA', 'viceSA', 'mgr',
            'programer', 'supProgramer', 'viceProgramer',
            'user'
        )
    )
);

CREATE INDEX IX_T_ACT_REQ_DUE
    ON dbo.T_ACTIVITY (req_id, due_date);
CREATE INDEX IX_T_ACT_STATUS
    ON dbo.T_ACTIVITY (status, due_date);
CREATE INDEX IX_T_ACT_RESPONSIBLE
    ON dbo.T_ACTIVITY (responsible_emp_code);

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DB_PATH = path.join(DATA_DIR, 'workload.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  initSchema(db);
  dbInstance = db;
  return db;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS M_EMPLOYEE (
      emp_id          INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_code        TEXT NOT NULL UNIQUE,
      account_id      TEXT NOT NULL UNIQUE,
      role            TEXT NOT NULL CHECK (
        role IN (
          'SA', 'supSA', 'viceSA', 'mgr',
          'programer', 'supProgramer', 'viceProgramer',
          'user'
        )
      ),
      team            TEXT NULL,
      full_name       TEXT NOT NULL,
      is_active       INTEGER NOT NULL DEFAULT 1,
      CHECK (
        (role IN ('SA', 'supSA', 'viceSA') AND account_id LIKE 'ITA-%') OR
        (role IN ('mgr', 'programer', 'supProgramer', 'viceProgramer') AND account_id LIKE 'ITS-%') OR
        (role = 'user' AND account_id LIKE 'USR-%')
      )
    );

    CREATE TABLE IF NOT EXISTS T_REQUIREMENT (
      req_id          INTEGER PRIMARY KEY AUTOINCREMENT,
      req_no          TEXT NOT NULL UNIQUE CHECK (
        req_no GLOB 'AR-[0-9][0-9]-[0-9][0-9][0-9][0-9]'
      ),
      created_by      TEXT NOT NULL,
      assigned_sa     TEXT NULL,
      create_date     TEXT NOT NULL DEFAULT (datetime('now')),
      due_date        TEXT NULL,
      detail          TEXT NOT NULL,
      software        TEXT NOT NULL CHECK (
        software IN ('EXCEL', 'AX4.0', 'D365', 'OTHERS')
      ),
      software_other  TEXT NULL,
      status          TEXT NOT NULL DEFAULT 'open' CHECK (
        status IN ('open', 'assigned', 'in-progress', 'done', 'cancel')
      ),
      CHECK (
        (software = 'OTHERS' AND software_other IS NOT NULL AND length(trim(software_other)) > 0) OR
        (software <> 'OTHERS')
      ),
      FOREIGN KEY (created_by) REFERENCES M_EMPLOYEE (emp_code),
      FOREIGN KEY (assigned_sa) REFERENCES M_EMPLOYEE (emp_code)
    );

    CREATE INDEX IF NOT EXISTS IX_T_REQ_DUE_ASSIGNED
      ON T_REQUIREMENT (due_date, assigned_sa);

    CREATE TABLE IF NOT EXISTS T_ACTIVITY (
      activity_id             INTEGER PRIMARY KEY AUTOINCREMENT,
      req_id                  INTEGER NOT NULL,
      task                    TEXT NOT NULL,
      status                  TEXT NOT NULL DEFAULT 'WAITING' CHECK (
        status IN (
          'WAITING', 'IN_PROGRESS', 'PENDING_REVIEW',
          'DONE', 'ON_HOLD', 'CANCELLED'
        )
      ),
      responsible_emp_code    TEXT NOT NULL,
      resp_role               TEXT NOT NULL CHECK (
        resp_role IN (
          'SA', 'supSA', 'viceSA', 'mgr',
          'programer', 'supProgramer', 'viceProgramer',
          'user'
        )
      ),
      amt                     TEXT NULL,
      start_date              TEXT NULL,
      start_time              TEXT NULL,
      due_date                TEXT NULL,
      due_time                TEXT NULL,
      act_date                TEXT NULL,
      act_time                TEXT NULL,
      approve_by_emp_code     TEXT NULL,
      FOREIGN KEY (req_id) REFERENCES T_REQUIREMENT (req_id) ON DELETE CASCADE,
      FOREIGN KEY (responsible_emp_code) REFERENCES M_EMPLOYEE (emp_code),
      FOREIGN KEY (approve_by_emp_code) REFERENCES M_EMPLOYEE (emp_code)
    );

    CREATE INDEX IF NOT EXISTS IX_T_ACT_REQ_DUE
      ON T_ACTIVITY (req_id, due_date);
    CREATE INDEX IF NOT EXISTS IX_T_ACT_STATUS
      ON T_ACTIVITY (status, due_date);
    CREATE INDEX IF NOT EXISTS IX_T_ACT_RESPONSIBLE
      ON T_ACTIVITY (responsible_emp_code);

    CREATE TABLE IF NOT EXISTS M_TASK_TEMPLATE (
      template_id          INTEGER PRIMARY KEY AUTOINCREMENT,
      step_order           INTEGER NOT NULL,
      task                 TEXT NOT NULL,
      resp_role            TEXT NOT NULL CHECK (
        resp_role IN (
          'SA', 'supSA', 'viceSA', 'mgr',
          'programer', 'supProgramer', 'viceProgramer',
          'user'
        )
      ),
      default_amt          TEXT NOT NULL,
      default_approve_role TEXT NULL,
      is_active            INTEGER NOT NULL DEFAULT 1
    );
  `);

  // Safe migration for existing SQLite databases created before T_REQUIREMENT.status existed
  const cols = db.prepare('PRAGMA table_info(T_REQUIREMENT)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'status')) {
    db.exec("ALTER TABLE T_REQUIREMENT ADD COLUMN status TEXT NOT NULL DEFAULT 'open';");
    db.exec(`
      UPDATE T_REQUIREMENT
      SET status = CASE
        WHEN (SELECT COUNT(*) FROM T_ACTIVITY a WHERE a.req_id = T_REQUIREMENT.req_id) > 0
         AND (SELECT COUNT(*) FROM T_ACTIVITY a WHERE a.req_id = T_REQUIREMENT.req_id AND a.status = 'DONE')
             = (SELECT COUNT(*) FROM T_ACTIVITY a WHERE a.req_id = T_REQUIREMENT.req_id)
          THEN 'done'
        WHEN assigned_sa IS NULL
          THEN 'open'
        WHEN EXISTS (
          SELECT 1 FROM T_ACTIVITY a
          WHERE a.req_id = T_REQUIREMENT.req_id AND a.status IN ('IN_PROGRESS', 'PENDING_REVIEW', 'DONE')
        )
          THEN 'in-progress'
        ELSE 'assigned'
      END;
    `);
  }
  db.exec('CREATE INDEX IF NOT EXISTS IX_T_REQ_STATUS ON T_REQUIREMENT (status);');
}

import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_WORK_HOURS_PER_DAY,
  addWorkingDays,
  computeEndTimeSkippingBreak,
  formatDateISO,
  nextWorkday,
  parseAmtToHours,
  parseDateISO,
} from './utils';

export type SeedMode = 'base' | 'demo' | 'mock200' | 'annual500';

const BASE_EMPLOYEES = [
  // SA team (ITA-01 .. ITA-08)
  ['EMP-001', 'ITA-01', 'SA', 'Team A', 'Po'],
  ['EMP-008', 'ITA-02', 'SA', 'Team A', 'Korn'],
  ['EMP-009', 'ITA-03', 'SA', 'Team A', 'Ying'],
  ['EMP-010', 'ITA-04', 'SA', 'Team A', 'May'],
  ['EMP-011', 'ITA-05', 'SA', 'Team B', 'Fluk'],
  ['EMP-012', 'ITA-06', 'SA', 'Team B', 'Vew'],
  ['EMP-013', 'ITA-07', 'SA', 'Team B', 'Phao'],
  ['EMP-014', 'ITA-08', 'SA', 'Team B', 'XXX'],
  // 2 sup SA
  ['EMP-002', 'ITA-09', 'supSA', 'Team A', 'Dol'],
  ['EMP-015', 'ITA-10', 'supSA', 'Team B', 'SupSA2'],
  // 1 vice SA
  ['EMP-016', 'ITA-11', 'viceSA', 'SA', 'ViceSA1'],
  // 1 manager
  ['EMP-005', 'ITS-01', 'mgr', 'Management', 'Maxz'],
  // 10 users
  ['EMP-017', 'USR-01', 'user', 'Business', 'User01'],
  ['EMP-018', 'USR-02', 'user', 'Business', 'User02'],
  ['EMP-019', 'USR-03', 'user', 'Business', 'User03'],
  ['EMP-020', 'USR-04', 'user', 'Business', 'User04'],
  ['EMP-021', 'USR-05', 'user', 'Business', 'User05'],
  ['EMP-022', 'USR-06', 'user', 'Business', 'User06'],
  ['EMP-023', 'USR-07', 'user', 'Business', 'User07'],
  ['EMP-024', 'USR-08', 'user', 'Business', 'User08'],
  ['EMP-025', 'USR-09', 'user', 'Business', 'User09'],
  ['EMP-026', 'USR-10', 'user', 'Business', 'User10'],
  // 8 programmers
  ['EMP-003', 'ITS-02', 'programer', 'PGM', 'Arm'],
  ['EMP-006', 'ITS-03', 'programer', 'PGM', 'Kaw'],
  ['EMP-007', 'ITS-04', 'programer', 'PGM', 'Top'],
  ['EMP-027', 'ITS-05', 'programer', 'PGM', 'PGM04'],
  ['EMP-028', 'ITS-06', 'programer', 'PGM', 'PGM05'],
  ['EMP-029', 'ITS-07', 'programer', 'PGM', 'PGM06'],
  ['EMP-030', 'ITS-08', 'programer', 'PGM', 'PGM07'],
  ['EMP-031', 'ITS-09', 'programer', 'PGM', 'PGM08'],
  // 1 sup programmer & 1 vice programmer
  ['EMP-032', 'ITS-10', 'supProgramer', 'PGM', 'SupPGM1'],
  ['EMP-004', 'ITS-11', 'viceProgramer', 'PGM', 'Kwang'],
] as const;

export const DEFAULT_TASK_TEMPLATES = [
  { step_order: 1, task: 'Collect Req.', resp_role: 'SA', default_amt: '2 ชม.', default_approve_role: null },
  { step_order: 2, task: 'Analyze Req.', resp_role: 'SA', default_amt: '4 ชม.', default_approve_role: null },
  { step_order: 3, task: 'User Confirm Analy', resp_role: 'user', default_amt: '1 วัน', default_approve_role: 'user' },
  { step_order: 4, task: 'Sup.SA Check', resp_role: 'supSA', default_amt: '2 ชม.', default_approve_role: 'supSA' },
  { step_order: 5, task: 'Sup.Pgm Check', resp_role: 'programer', default_amt: '2 ชม.', default_approve_role: 'supProgramer' },
  { step_order: 6, task: 'Vice.Pgm Check', resp_role: 'viceProgramer', default_amt: '2 ชม.', default_approve_role: 'viceProgramer' },
  { step_order: 7, task: 'Vice.SA Check', resp_role: 'mgr', default_amt: '2 ชม.', default_approve_role: 'mgr' },
  { step_order: 8, task: 'Coding', resp_role: 'programer', default_amt: '6 ชม.', default_approve_role: null },
  { step_order: 9, task: 'SA Test', resp_role: 'SA', default_amt: '4 ชม.', default_approve_role: null },
  { step_order: 10, task: 'User Test', resp_role: 'user', default_amt: '2 วัน', default_approve_role: 'user' },
  { step_order: 11, task: 'Upgrade Program', resp_role: 'programer', default_amt: '1 วัน', default_approve_role: null },
] as const;

const AR_26_0001_ACTIVITIES = [
  ['Collect Req.', 'DONE', 'ITA-01', 'SA', '2 ชม.', '2026-08-21', '13:00:00', '2026-08-21', '15:00:00', '2026-08-21', '14:00:00', null],
  ['Analyze Req.', 'DONE', 'ITA-01', 'SA', '4 ชม.', '2026-08-25', '08:00:00', '2026-08-25', '12:00:00', '2026-08-25', '12:00:00', null],
  ['User Confirm Analy', 'DONE', 'USR-01', 'user', '1 วัน', '2026-08-25', '17:00:00', '2026-08-25', '17:00:00', '2026-08-25', '17:28:00', 'USR-01'],
  ['Sup.SA Check', 'DONE', 'ITA-09', 'supSA', '2 ชม.', '2026-08-31', '13:00:00', '2026-08-31', '15:00:00', '2026-08-26', '16:00:00', 'ITA-09'],
  ['Sup.Pgm Check', 'DONE', 'ITS-02', 'programer', '2 ชม.', '2026-09-24', '10:00:00', '2026-09-24', '12:00:00', '2026-09-02', '16:00:00', 'ITS-10'],
  ['Vice.Pgm Check', 'DONE', 'ITS-11', 'viceProgramer', '2 ชม.', '2026-09-04', '15:00:00', '2026-09-04', '17:00:00', '2026-09-03', '09:07:00', 'ITS-11'],
  ['Analyze Req.', 'DONE', 'ITA-01', 'SA', '2 ชม.', '2026-09-04', '10:00:00', '2026-09-04', '12:00:00', '2026-09-04', '12:00:00', null],
  ['Vice.Pgm Check', 'DONE', 'ITS-11', 'viceProgramer', '1 ชม.', '2026-09-07', '16:00:00', '2026-09-07', '17:00:00', '2026-09-07', '10:16:00', 'ITS-11'],
  ['Vice.SA Check', 'DONE', 'ITS-01', 'mgr', '2 ชม.', '2026-09-11', '09:00:00', '2026-09-11', '11:00:00', '2026-09-09', null, 'ITS-01'],
  ['Coding', 'DONE', 'ITS-03', 'programer', '6 ชม.', '2026-09-22', '08:00:00', '2026-09-22', '15:00:00', '2026-09-23', '08:00:00', null],
  ['SA Test', 'DONE', 'ITA-01', 'SA', '4 ชม.', '2026-09-28', '13:00:00', '2026-09-28', '17:00:00', '2026-09-28', '18:00:00', null],
  ['User Test', 'DONE', 'USR-01', 'user', '2 วัน', '2026-09-29', '08:00:00', '2026-10-01', '17:00:00', '2026-10-13', null, 'USR-01'],
  ['SA Test', 'DONE', 'ITA-01', 'SA', '4 ชม.', '2026-11-02', '10:00:00', '2026-11-02', '15:00:00', '2026-11-02', '15:00:00', null],
  ['Coding', 'DONE', 'ITS-03', 'programer', '3 ชม.', '2026-11-10', '09:00:00', '2026-11-10', '12:00:00', '2026-11-10', '10:00:00', null],
  ['SA Test', 'DONE', 'ITA-01', 'SA', '2 ชม.', '2026-11-13', '08:00:00', '2026-11-13', '10:00:00', '2026-11-13', null, null],
  ['User Test', 'DONE', 'USR-01', 'user', '14 วัน', '2026-11-16', '08:00:00', '2026-12-04', '17:00:00', '2026-12-08', null, null],
  ['Upgrade Program', 'DONE', 'ITS-04', 'programer', '1 วัน', '2026-12-18', '08:00:00', '2026-12-18', '17:00:00', '2026-12-18', null, null],
  ['Coding', 'DONE', 'ITS-03', 'programer', '4 ชม.', '2026-12-22', '08:00:00', '2026-12-22', '12:00:00', '2026-12-22', '12:00:00', null],
  ['SA Test', 'IN_PROGRESS', 'ITA-01', 'SA', '2 ชม.', '2026-12-24', '08:00:00', '2026-12-24', '10:00:00', null, null, null],
] as const;

const DEMO_DETAILS = [
  ['D365', null, 'Automate PO approval workflow for procurement'],
  ['D365', null, 'Add batch tracking field to Warehouse Pick List'],
  ['EXCEL', null, 'Monthly AP/AR aging reconciliation macro'],
  ['AX4.0', null, 'Fix legacy BOM cost rollup rounding issue'],
  ['D365', null, 'Customer credit limit auto-hold notification'],
  ['OTHERS', 'Internal Web Portal', 'SSO integration for supplier self-service portal'],
  ['D365', null, 'Generate Thai tax invoice PDF with QR payment'],
  ['EXCEL', null, 'Regional sales KPI consolidation template'],
  ['AX4.0', null, 'Archive historical 2021-2023 ledger transactions'],
  ['D365', null, 'Inventory cycle count variance alert dashboard'],
  ['OTHERS', 'Power BI Gateway', 'Real-time production OEE data connector'],
  ['D365', null, 'Multi-currency intercompany journal posting'],
  ['EXCEL', null, 'HR overtime & shift allowance calculator'],
  ['D365', null, 'Barcode scanner integration for goods receipt'],
  ['AX4.0', null, 'Patch fixed asset depreciation report'],
  ['OTHERS', 'LINE OA Bot', 'Order shipment status push notification'],
  ['D365', null, 'Vendor rebate calculation & credit note flow'],
  ['D365', null, 'Sales quotation margin approval matrix'],
  ['EXCEL', null, 'Budget vs actual variance pivot automation'],
  ['D365', null, 'Return Merchandise Authorization (RMA) tracking'],
  ['OTHERS', 'WMS Handheld', 'Bin transfer validation rule update'],
  ['AX4.0', null, 'Export legacy customer master to D365 staging'],
  ['D365', null, 'Automated bank statement MT940 import'],
  ['D365', null, 'Production order scrap reason analytics'],
] as const;

export function generateTasksForRequirement(
  db: DatabaseSync,
  reqId: number,
  assignedSa: string | null,
  createdBy: string,
  startDateIso: string,
  progressMode: 'waiting' | 'in_progress' | 'done' = 'waiting',
  maxActualDateIso?: string
): void {
  const templates = db
    .prepare('SELECT * FROM M_TASK_TEMPLATE WHERE is_active = 1 ORDER BY step_order ASC')
    .all() as Array<{
    step_order: number;
    task: string;
    resp_role: string;
    default_amt: string;
    default_approve_role: string | null;
  }>;

  // Determine default employee per role
  const saFallback = 'EMP-002'; // Dol (supSA) holds unassigned SA tasks until assigned
  let supSaCode = 'EMP-002';
  if (assignedSa) {
    const saEmp = db
      .prepare('SELECT team FROM M_EMPLOYEE WHERE emp_code = ?')
      .get(assignedSa) as { team: string | null } | undefined;
    if (saEmp?.team === 'Team B') {
      supSaCode = 'EMP-015';
    }
  }

  const defaultByRole: Record<string, string> = {
    SA: assignedSa || saFallback,
    supSA: supSaCode,
    viceSA: 'EMP-016',
    mgr: 'EMP-005',
    programer: 'EMP-006',
    supProgramer: 'EMP-032',
    viceProgramer: 'EMP-004',
    user: createdBy,
  };

  const insertAct = db.prepare(`
    INSERT INTO T_ACTIVITY (
      req_id, task, status, responsible_emp_code, resp_role, amt,
      start_date, start_time, due_date, due_time, act_date, act_time, approve_by_emp_code
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let cursor = parseDateISO(startDateIso);
  const doneUntilIndex =
    progressMode === 'done'
      ? templates.length
      : progressMode === 'in_progress'
        ? Math.max(1, (reqId % Math.max(2, templates.length - 2)) + 1)
        : -1;

  let markedInProgress = false;

  templates.forEach((tpl, idx) => {
    const hours = parseAmtToHours(tpl.default_amt, DEFAULT_WORK_HOURS_PER_DAY);
    const days = Math.max(0, Math.ceil(hours / DEFAULT_WORK_HOURS_PER_DAY) - 1);
    const startStr = formatDateISO(cursor);
    const dueCursor = days > 0 ? addWorkingDays(cursor, days) : cursor;
    const dueStr = formatDateISO(dueCursor);

    let status = 'WAITING';
    let actDate: string | null = null;
    let actTime: string | null = null;

    if (progressMode === 'done') {
      status = 'DONE';
      actDate = maxActualDateIso && dueStr > maxActualDateIso ? maxActualDateIso : dueStr;
      actTime = '17:30:00';
    } else if (progressMode === 'in_progress') {
      if (maxActualDateIso) {
        // Realistic mode: only tasks whose due_date <= maxActualDateIso (today 2026-12-27) can be DONE
        if (idx < doneUntilIndex && dueStr <= maxActualDateIso) {
          status = 'DONE';
          actDate = dueStr;
          actTime = '17:00:00';
        } else if (!markedInProgress) {
          status = idx % 3 === 0 ? 'PENDING_REVIEW' : 'IN_PROGRESS';
          markedInProgress = true;
        }
      } else {
        if (idx < doneUntilIndex) {
          status = 'DONE';
          actDate = dueStr;
          actTime = '17:00:00';
        } else if (idx === doneUntilIndex) {
          status = idx % 3 === 0 ? 'PENDING_REVIEW' : 'IN_PROGRESS';
        }
      }
    }

    const respEmp = defaultByRole[tpl.resp_role] || saFallback;
    const approveEmp = tpl.default_approve_role ? defaultByRole[tpl.default_approve_role] || null : null;

    // Schedule within working hours: 08:00-12:00 (1st half), 12:00-13:00 (break), 13:00-18:00 (2nd half)
    const startHour = hours <= 4 && idx % 2 === 1 ? 13 : 8;
    const startTimeStr = `${String(startHour).padStart(2, '0')}:00:00`;
    const dueTimeStr = computeEndTimeSkippingBreak(startHour, hours);

    insertAct.run(
      reqId,
      tpl.task,
      status,
      respEmp,
      tpl.resp_role,
      tpl.default_amt,
      startStr,
      startTimeStr,
      dueStr,
      dueTimeStr,
      actDate,
      actTime,
      approveEmp
    );

    cursor = addWorkingDays(dueCursor, 1);
  });
}

export function seedDatabase(db: DatabaseSync, mode: SeedMode = 'demo', forceReset = false): {
  mode: SeedMode;
  employees: number;
  requirements: number;
  activities: number;
} {
  const existingCount = (db.prepare('SELECT COUNT(*) as c FROM M_EMPLOYEE').get() as { c: number }).c;
  if (existingCount > 0 && !forceReset) {
    const reqs = (db.prepare('SELECT COUNT(*) as c FROM T_REQUIREMENT').get() as { c: number }).c;
    const acts = (db.prepare('SELECT COUNT(*) as c FROM T_ACTIVITY').get() as { c: number }).c;
    return { mode, employees: existingCount, requirements: reqs, activities: acts };
  }

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('DELETE FROM T_ACTIVITY;');
  db.exec('DELETE FROM T_REQUIREMENT;');
  db.exec('DELETE FROM M_TASK_TEMPLATE;');
  db.exec('DELETE FROM M_EMPLOYEE;');
  db.exec("DELETE FROM sqlite_sequence WHERE name IN ('T_ACTIVITY','T_REQUIREMENT','M_TASK_TEMPLATE','M_EMPLOYEE');");
  db.exec('PRAGMA foreign_keys = ON;');

  // 1. Employees from 02_insert_m_employee.sql
  const insertEmp = db.prepare(`
    INSERT INTO M_EMPLOYEE (emp_code, account_id, role, team, full_name, is_active)
    VALUES (?, ?, ?, ?, ?, 1)
  `);
  for (const row of BASE_EMPLOYEES) {
    insertEmp.run(...row);
  }

  // 2. Common Task Templates
  const insertTpl = db.prepare(`
    INSERT INTO M_TASK_TEMPLATE (step_order, task, resp_role, default_amt, default_approve_role, is_active)
    VALUES (?, ?, ?, ?, ?, 1)
  `);
  for (const tpl of DEFAULT_TASK_TEMPLATES) {
    insertTpl.run(tpl.step_order, tpl.task, tpl.resp_role, tpl.default_amt, tpl.default_approve_role);
  }

  // 3. Base 4 requirements from 03_insert_t_requirement.sql
  const insertReq = db.prepare(`
    INSERT INTO T_REQUIREMENT (req_no, created_by, assigned_sa, create_date, due_date, detail, software, software_other, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertReq.run('AR-26-0001', 'EMP-017', 'EMP-001', '2026-08-20 09:00:00', '2026-12-24', 'Mock requirement for main activity schedule', 'D365', null, 'in-progress');
  insertReq.run('AR-26-0002', 'EMP-018', 'EMP-008', '2026-10-10 10:15:00', '2026-11-15', 'Export monthly sales summary to Excel', 'EXCEL', null, 'done');
  insertReq.run('AR-26-0003', 'EMP-019', 'EMP-011', '2026-11-01 11:30:00', '2026-12-01', 'Patch legacy AX4.0 inventory report', 'AX4.0', null, 'in-progress');
  insertReq.run('AR-26-0004', 'EMP-020', null, '2026-12-15 14:00:00', '2026-12-30', 'Custom portal integration request', 'OTHERS', 'Internal Web Portal', 'open');

  // 4. Exact 19 activities for AR-26-0001 from 04_insert_t_activity.sql
  const empByAccount = new Map<string, string>();
  const allEmps = db.prepare('SELECT emp_code, account_id FROM M_EMPLOYEE').all() as Array<{
    emp_code: string;
    account_id: string;
  }>;
  allEmps.forEach((e) => empByAccount.set(e.account_id, e.emp_code));

  const req1 = db.prepare("SELECT req_id FROM T_REQUIREMENT WHERE req_no = 'AR-26-0001'").get() as { req_id: number };
  const insertAct = db.prepare(`
    INSERT INTO T_ACTIVITY (
      req_id, task, status, responsible_emp_code, resp_role, amt,
      start_date, start_time, due_date, due_time, act_date, act_time, approve_by_emp_code
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const a of AR_26_0001_ACTIVITIES) {
    insertAct.run(
      req1.req_id,
      a[0],
      a[1],
      empByAccount.get(a[2])!,
      a[3],
      a[4],
      a[5],
      a[6],
      a[7],
      a[8],
      a[9],
      a[10],
      a[11] ? empByAccount.get(a[11])! : null
    );
  }

  // Generate standard tasks for AR-26-0002, AR-26-0003, AR-26-0004
  const req2 = db.prepare("SELECT req_id FROM T_REQUIREMENT WHERE req_no = 'AR-26-0002'").get() as { req_id: number };
  const req3 = db.prepare("SELECT req_id FROM T_REQUIREMENT WHERE req_no = 'AR-26-0003'").get() as { req_id: number };
  const req4 = db.prepare("SELECT req_id FROM T_REQUIREMENT WHERE req_no = 'AR-26-0004'").get() as { req_id: number };
  generateTasksForRequirement(db, req2.req_id, 'EMP-008', 'EMP-018', '2026-10-12', 'done');
  generateTasksForRequirement(db, req3.req_id, 'EMP-011', 'EMP-019', '2026-11-05', 'in_progress');
  generateTasksForRequirement(db, req4.req_id, null, 'EMP-020', '2026-12-28', 'waiting');

  if (mode === 'mock200') {
    const saCodes = ['EMP-001', 'EMP-008', 'EMP-009', 'EMP-010', 'EMP-011', 'EMP-012', 'EMP-013', 'EMP-014'];
    const userCodes = ['EMP-017', 'EMP-018', 'EMP-019', 'EMP-020', 'EMP-021', 'EMP-022', 'EMP-023', 'EMP-024', 'EMP-025', 'EMP-026'];

    let seed = 20261227;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const q1Start = new Date(2027, 0, 4).getTime();
    const q2End = new Date(2027, 5, 30).getTime();
    const randomQ1Q2DueDate = () => formatDateISO(nextWorkday(new Date(q1Start + Math.floor(rand() * (q2End - q1Start)))));

    const addCalendarDays = (iso: string, days: number) => {
      const dt = parseDateISO(iso);
      dt.setDate(dt.getDate() + days);
      return formatDateISO(dt);
    };

    const MOCK_TODAY = '2026-12-27';

    db.exec('BEGIN TRANSACTION;');
    try {
      // 76 reqs in 2026: AR-26-0005 .. AR-26-0080
      for (let seq = 5; seq <= 80; seq++) {
        const idx = seq - 5;
        const reqNo = `AR-26-${String(seq).padStart(4, '0')}`;
        const sample = DEMO_DETAILS[idx % DEMO_DETAILS.length];
        const createdBy = userCodes[idx % userCodes.length];
        let dueDate = rand() < 0.30 ? randomQ1Q2DueDate() : null;

        let assignedSa: string | null = null;
        let progressMode: 'waiting' | 'in_progress' | 'done' = 'waiting';
        let createDate = '2026-12-20 09:30:00';
        let startDate = '2026-12-28';

        if (idx < 36) {
          assignedSa = saCodes[idx % saCodes.length];
          progressMode = 'done';
          const month = (idx % 10) + 1; // Jan..Oct 2026 so all 11 tasks finish well before 2026-12-27
          const day = ((idx * 3) % 22) + 1;
          createDate = `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} 09:00:00`;
          startDate = createDate.slice(0, 10);
        } else if (idx < 60) {
          assignedSa = saCodes[idx % saCodes.length];
          progressMode = 'in_progress';
          const day = (idx % 18) + 4; // 2026-12-04 .. 2026-12-21
          createDate = `2026-12-${String(day).padStart(2, '0')} 10:15:00`;
          startDate = createDate.slice(0, 10);
        } else {
          assignedSa = null;
          progressMode = 'waiting';
          const day = (idx % 10) + 17; // 2026-12-17 .. 2026-12-26
          createDate = `2026-12-${String(day).padStart(2, '0')} 14:00:00`;
          startDate = '2026-12-28';
        }

        // If SA has started Collect Req. (in_progress or done) and due_date is not set, auto-assign collect start + 30 days
        if (!dueDate && (progressMode === 'in_progress' || progressMode === 'done')) {
          dueDate = addCalendarDays(startDate, 30);
        }

        const reqStatus =
          progressMode === 'done'
            ? 'done'
            : progressMode === 'in_progress'
              ? 'in-progress'
              : assignedSa
                ? 'assigned'
                : 'open';

        const info = insertReq.run(reqNo, createdBy, assignedSa, createDate, dueDate, sample[2], sample[0], sample[1], reqStatus);
        generateTasksForRequirement(
          db,
          Number(info.lastInsertRowid),
          assignedSa,
          createdBy,
          startDate,
          progressMode,
          MOCK_TODAY
        );
      }

      // 120 reqs for 2027 cycle: AR-27-0001 .. AR-27-0120 (all actual dates strictly <= 2026-12-27)
      for (let seq = 1; seq <= 120; seq++) {
        const idx = seq - 1;
        const reqNo = `AR-27-${String(seq).padStart(4, '0')}`;
        const sample = DEMO_DETAILS[(idx + 7) % DEMO_DETAILS.length];
        const createdBy = userCodes[idx % userCodes.length];
        let dueDate = rand() < 0.30 ? randomQ1Q2DueDate() : null;

        const isStarted = idx < 36;
        const assignedSa = isStarted ? saCodes[idx % saCodes.length] : null;
        const progressMode: 'waiting' | 'in_progress' = isStarted ? 'in_progress' : 'waiting';

        // Created in late Dec 2026 for 2027 intake; started reqs began Collect Req. between 2026-12-15 and 2026-12-25
        const createDay = isStarted ? 15 + (idx % 11) : 20 + (idx % 8); // 15..25 or 20..27
        const createDate = `2026-12-${String(Math.min(27, createDay)).padStart(2, '0')} 09:30:00`;
        const startDate = isStarted ? createDate.slice(0, 10) : '2027-01-04';

        // If SA has started Collect Req. and due_date is not set, auto-assign collect start + 30 days
        if (!dueDate && isStarted) {
          dueDate = addCalendarDays(startDate, 30);
        }

        const reqStatus = isStarted ? 'in-progress' : 'open';
        const info = insertReq.run(reqNo, createdBy, assignedSa, createDate, dueDate, sample[2], sample[0], sample[1], reqStatus);
        generateTasksForRequirement(
          db,
          Number(info.lastInsertRowid),
          assignedSa,
          createdBy,
          startDate,
          progressMode,
          MOCK_TODAY
        );
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  } else if (mode === 'demo' || mode === 'annual500') {
    const totalExtra = mode === 'annual500' ? 516 : 44; // 4 + 44 = 48 (demo) or 4 + 516 = 520 (annual500)
    const saCodes = ['EMP-001', 'EMP-008', 'EMP-009', 'EMP-010', 'EMP-011', 'EMP-012', 'EMP-013', 'EMP-014'];
    const userCodes = ['EMP-017', 'EMP-018', 'EMP-019', 'EMP-020', 'EMP-021', 'EMP-022', 'EMP-023', 'EMP-024', 'EMP-025', 'EMP-026'];

    db.exec('BEGIN TRANSACTION;');
    try {
      for (let i = 5; i <= 4 + totalExtra; i++) {
        const reqNo = `AR-26-${String(i).padStart(4, '0')}`;
        const sample = DEMO_DETAILS[(i - 5) % DEMO_DETAILS.length];
        const createdBy = userCodes[(i - 5) % userCodes.length];

        // Distribution:
        // ~42% DONE (earlier in year), ~23% IN_PROGRESS (assigned to SAs), ~35% UNASSIGNED BACKLOG
        const ratio = (i - 5) / totalExtra;
        let assignedSa: string | null = null;
        let progressMode: 'waiting' | 'in_progress' | 'done' = 'waiting';
        let createDate = '2026-12-20 09:00:00';
        let startDate = '2026-12-28';
        let dueDate = '2027-01-25';

        if (ratio < 0.42) {
          assignedSa = saCodes[i % saCodes.length];
          progressMode = 'done';
          const month = Math.min(11, Math.floor((ratio / 0.42) * 10) + 1);
          const day = ((i * 3) % 25) + 1;
          createDate = `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} 09:30:00`;
          startDate = `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          dueDate = formatDateISO(addWorkingDays(parseDateISO(startDate), 14));
        } else if (ratio < 0.65) {
          assignedSa = saCodes[i % saCodes.length];
          progressMode = 'in_progress';
          const dayOffset = (i % 18) + 1;
          createDate = `2026-12-${String(Math.min(26, dayOffset)).padStart(2, '0')} 10:00:00`;
          startDate = `2026-12-${String(Math.min(26, dayOffset)).padStart(2, '0')}`;
          dueDate = formatDateISO(addWorkingDays(parseDateISO('2026-12-28'), (i % 20) + 4));
        } else {
          assignedSa = null;
          progressMode = 'waiting';
          const dayOffset = (i % 10) + 16;
          createDate = `2026-12-${String(Math.min(27, dayOffset)).padStart(2, '0')} 14:15:00`;
          startDate = '2026-12-28';
          dueDate = formatDateISO(addWorkingDays(parseDateISO('2026-12-28'), (i % 35) + 5));
        }

        const detailSuffix = mode === 'annual500' ? ` (Batch #${Math.floor((i - 5) / DEMO_DETAILS.length) + 1})` : '';
        const reqStatus =
          progressMode === 'done'
            ? 'done'
            : progressMode === 'in_progress'
              ? 'in-progress'
              : assignedSa
                ? 'assigned'
                : 'open';
        const info = insertReq.run(
          reqNo,
          createdBy,
          assignedSa,
          createDate,
          dueDate,
          `${sample[2]}${detailSuffix}`,
          sample[0],
          sample[1],
          reqStatus
        );
        const newReqId = Number(info.lastInsertRowid);
        generateTasksForRequirement(db, newReqId, assignedSa, createdBy, startDate, progressMode);
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }

  const employees = (db.prepare('SELECT COUNT(*) as c FROM M_EMPLOYEE').get() as { c: number }).c;
  const requirements = (db.prepare('SELECT COUNT(*) as c FROM T_REQUIREMENT').get() as { c: number }).c;
  const activities = (db.prepare('SELECT COUNT(*) as c FROM T_ACTIVITY').get() as { c: number }).c;
  return { mode, employees, requirements, activities };
}

// Working schedule: 08:00-12:00 (1st half, 4h) + 12:00-13:00 (break) + 13:00-18:00 (2nd half, 5h) = 9h/day
export const DEFAULT_WORK_HOURS_PER_DAY = 9;
export const WORK_START_HOUR = 8;
export const BREAK_START_HOUR = 12;
export const BREAK_END_HOUR = 13;
export const WORK_END_HOUR = 18;

/**
 * Computes task end time (HH:MM:00) starting from startHour (default 8:00),
 * automatically skipping the 12:00-13:00 break and capping at 18:00 for single-day display.
 */
export function computeEndTimeSkippingBreak(startHour: number, durationHours: number): string {
  if (durationHours >= DEFAULT_WORK_HOURS_PER_DAY) {
    return `${String(WORK_END_HOUR).padStart(2, '0')}:00:00`;
  }
  let cur = startHour;
  let rem = durationHours;

  // 1st half: 08:00 - 12:00
  if (cur < BREAK_START_HOUR) {
    const availMorning = BREAK_START_HOUR - cur;
    if (rem <= availMorning) {
      cur += rem;
      rem = 0;
    } else {
      rem -= availMorning;
      cur = BREAK_END_HOUR; // jump over 12:00-13:00 break
    }
  } else if (cur < BREAK_END_HOUR) {
    cur = BREAK_END_HOUR;
  }

  // 2nd half: 13:00 - 18:00
  if (rem > 0) {
    cur = Math.min(WORK_END_HOUR, cur + rem);
  }

  const hh = Math.floor(cur);
  const mm = Math.round((cur - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`;
}

/**
 * Parses Thai or English duration strings from T_ACTIVITY.amt into hours.
 * Examples: "2 ชม." -> 2, "4 ชม." -> 4, "1 วัน" -> 8, "2 วัน" -> 16, "14 วัน" -> 112, "3h" -> 3, "1.5d" -> 12
 */
export function parseAmtToHours(amt: string | null | undefined, hoursPerDay = DEFAULT_WORK_HOURS_PER_DAY): number {
  if (!amt) return 2;
  const normalized = amt.trim().toLowerCase();
  const numMatch = normalized.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return 2;
  const value = parseFloat(numMatch[1]);
  if (Number.isNaN(value) || value <= 0) return 2;

  if (normalized.includes('วัน') || normalized.includes('day') || /\bd\b/.test(normalized)) {
    return value * hoursPerDay;
  }
  if (normalized.includes('ชม') || normalized.includes('hr') || normalized.includes('hour') || /\bh\b/.test(normalized)) {
    return value;
  }
  if (normalized.includes('นาที') || normalized.includes('min')) {
    return Math.max(0.5, value / 60);
  }
  return value;
}

export function formatDateISO(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

// Standard Thailand public holidays (2026-2027) excluded from working days
export const PUBLIC_HOLIDAYS = new Set<string>([
  '2026-01-01', '2026-03-03', '2026-04-06', '2026-04-13', '2026-04-14', '2026-04-15',
  '2026-05-01', '2026-05-04', '2026-06-01', '2026-06-03', '2026-07-28', '2026-07-29',
  '2026-08-12', '2026-10-13', '2026-10-23', '2026-12-07', '2026-12-10', '2026-12-31',
  '2027-01-01', '2027-02-22', '2027-04-06', '2027-04-13', '2027-04-14', '2027-04-15',
  '2027-05-01', '2027-05-04', '2027-05-20', '2027-06-03', '2027-07-19', '2027-07-28',
  '2027-08-12', '2027-10-13', '2027-10-23', '2027-12-06', '2027-12-10', '2027-12-31',
]);

export function isWeekend(d: Date): boolean {
  const day = d.getDay();
  return day === 0 || day === 6;
}

export function isHoliday(d: Date): boolean {
  return PUBLIC_HOLIDAYS.has(formatDateISO(d));
}

export function isNonWorkingDay(d: Date): boolean {
  return isWeekend(d) || isHoliday(d);
}

export function nextWorkday(d: Date): Date {
  const res = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  while (isNonWorkingDay(res)) {
    res.setDate(res.getDate() + 1);
  }
  return res;
}

/**
 * Adds a number of working days (skipping Sat/Sun and public holidays) to a date.
 */
export function addWorkingDays(start: Date, workdays: number): Date {
  const res = nextWorkday(start);
  let remaining = Math.max(0, Math.ceil(workdays));
  while (remaining > 0) {
    res.setDate(res.getDate() + 1);
    if (!isNonWorkingDay(res)) {
      remaining--;
    }
  }
  return res;
}

/**
 * Counts working days between two dates (exclusive of start, inclusive of end),
 * skipping weekends and public holidays.
 */
export function countWorkingDays(startIso: string, endIso: string): number {
  const start = parseDateISO(startIso);
  const end = parseDateISO(endIso);
  if (end <= start) return 0;
  let count = 0;
  const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cur < end) {
    cur.setDate(cur.getDate() + 1);
    if (!isNonWorkingDay(cur)) count++;
  }
  return count;
}

export function todayISO(): string {
  return formatDateISO(new Date());
}

export function nowTimeISO(): string {
  const now = new Date();
  return [
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join(':');
}

export const KPI_TARGET_DAYS = 30;

export interface KpiMetrics {
  kpi_target_days: number;
  kpi_start_date: string | null;
  kpi_end_date: string | null;
  kpi_deadline: string | null;
  kpi_days_elapsed: number;
  kpi_days_remaining: number;
  kpi_status: 'NOT_STARTED' | 'MET' | 'MISSED' | 'ON_TRACK' | 'WARNING' | 'CRITICAL' | 'BREACHED';
}

export interface KpiActivitySample {
  activity_id: number;
  task: string;
  status: string;
  start_date: string | null;
  act_date: string | null;
}

/**
 * Team 30-day KPI rule:
 * - Starts when SA actually starts "Collect Req." (status != WAITING/CANCELLED or has act_date)
 * - Stops when SA sends the 1st "User Test" (earliest User Test task with status != WAITING/CANCELLED or has act_date)
 * - If Collect Req. hasn't started yet -> NOT_STARTED (clock paused at 30d remaining)
 */
export function computeReqKpiFromActivities(
  activities: KpiActivitySample[],
  isReqDone: boolean,
  referenceDateIso = todayISO()
): KpiMetrics {
  const ordered = [...activities].sort((a, b) => a.activity_id - b.activity_id);

  // 1. Find 1st Collect Req. task
  const collectTasks = ordered.filter((a) => a.task.toLowerCase().includes('collect'));
  const startedCollect = collectTasks.find(
    (a) =>
      a.status === 'IN_PROGRESS' ||
      a.status === 'PENDING_REVIEW' ||
      a.status === 'DONE' ||
      Boolean(a.act_date)
  );

  // Fallback: if no Collect Req. task exists in a custom req, use earliest started task
  const fallbackStarted =
    collectTasks.length === 0
      ? ordered.find(
          (a) =>
            a.status === 'IN_PROGRESS' ||
            a.status === 'PENDING_REVIEW' ||
            a.status === 'DONE' ||
            Boolean(a.act_date)
        )
      : undefined;

  const startTask = startedCollect || fallbackStarted;

  if (!startTask) {
    return {
      kpi_target_days: KPI_TARGET_DAYS,
      kpi_start_date: null,
      kpi_end_date: null,
      kpi_deadline: null,
      kpi_days_elapsed: 0,
      kpi_days_remaining: KPI_TARGET_DAYS,
      kpi_status: 'NOT_STARTED',
    };
  }

  const startIso = (startTask.start_date || startTask.act_date || referenceDateIso).slice(0, 10);
  const startDt = parseDateISO(startIso);
  const deadlineDt = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate() + KPI_TARGET_DAYS);
  const deadlineIso = formatDateISO(deadlineDt);

  // 2. Find 1st User Test task (earliest by activity_id)
  const firstUserTest = ordered.find((a) => a.task.toLowerCase().includes('user test'));
  const userTestSent =
    firstUserTest &&
    (firstUserTest.status === 'IN_PROGRESS' ||
      firstUserTest.status === 'PENDING_REVIEW' ||
      firstUserTest.status === 'DONE' ||
      Boolean(firstUserTest.act_date));

  let stopped = false;
  let endIso = referenceDateIso;

  if (userTestSent && firstUserTest) {
    stopped = true;
    endIso = (firstUserTest.start_date || firstUserTest.act_date || referenceDateIso).slice(0, 10);
  } else if (isReqDone) {
    stopped = true;
    const lastAct = [...ordered].reverse().find((a) => a.act_date || a.start_date);
    endIso = (lastAct?.act_date || lastAct?.start_date || referenceDateIso).slice(0, 10);
  }

  const endDt = parseDateISO(endIso);
  const elapsed = Math.max(0, Math.round((endDt.getTime() - startDt.getTime()) / (1000 * 60 * 60 * 24)));
  const remaining = KPI_TARGET_DAYS - elapsed;

  let status: KpiMetrics['kpi_status'];
  if (stopped) {
    status = remaining >= 0 ? 'MET' : 'MISSED';
  } else if (remaining < 0) {
    status = 'BREACHED';
  } else if (remaining <= 5) {
    status = 'CRITICAL';
  } else if (remaining <= 12) {
    status = 'WARNING';
  } else {
    status = 'ON_TRACK';
  }

  return {
    kpi_target_days: KPI_TARGET_DAYS,
    kpi_start_date: startIso,
    kpi_end_date: stopped ? endIso : null,
    kpi_deadline: deadlineIso,
    kpi_days_elapsed: elapsed,
    kpi_days_remaining: remaining,
    kpi_status: status,
  };
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import type { ActivityRow } from '../types';
import { KpiIndicator } from './StatusBadge';
import { SelectDropdown } from './SelectDropdown';

export type TimeframeMode = 'hourly' | 'monthly';
export type HourWindowMode = '8-18' | '8-17' | '7-20';

interface Props {
  tasks: ActivityRow[];
  groupBy: 'requirement' | 'sa';
  selectedSa?: string;
  today: string;
  loading?: boolean;
  timeframe: TimeframeMode;
  onTimeframeChange: (tf: TimeframeMode) => void;
  focusDate: string;
  onFocusDateChange: (d: string) => void;
  hourWindow: HourWindowMode;
  onHourWindowChange: (w: HourWindowMode) => void;
  dayWidth: number;
  onDayWidthChange: (w: number) => void;
  onOpenReq: (reqId: number) => void;
  onSelectSa?: (empCode: string) => void;
}

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function diffDays(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

function parseTimeToHours(timeStr: string | null | undefined, fallbackHour: number): number {
  if (!timeStr) return fallbackHour;
  const parts = timeStr.split(':').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0])) return fallbackHour;
  return parts[0] + (parts[1] || 0) / 60;
}

function formatHourLabel(h: number): string {
  return `${String(h).padStart(2, '0')}:00`;
}

function formatHourSlotLabel(h: number): string {
  return `${String(h).padStart(2, '0')}:01-${String(h + 1).padStart(2, '0')}:00`;
}

function formatFloatHour(h: number): string {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const WORK_HOURS_PER_DAY = 9; // 08:00-12:00 (4h) + 13:00-18:00 (5h)

function parseAmtToHoursClient(amt: string | null | undefined): number {
  if (!amt) return 2;
  const norm = amt.trim().toLowerCase();
  const m = norm.match(/(\d+(?:\.\d+)?)/);
  if (!m) return 2;
  const val = parseFloat(m[1]);
  if (Number.isNaN(val) || val <= 0) return 2;
  if (norm.includes('วัน') || norm.includes('day') || /\bd\b/.test(norm)) {
    return val * WORK_HOURS_PER_DAY;
  }
  if (norm.includes('ชม') || norm.includes('hr') || norm.includes('hour') || /\bh\b/.test(norm)) {
    return val;
  }
  if (norm.includes('นาที') || norm.includes('min')) {
    return Math.max(0.5, val / 60);
  }
  return val;
}

const BAR_COLORS: Record<string, string> = {
  IN_PROGRESS: 'bg-blue-600 text-white border-blue-700',
  PENDING_REVIEW: 'bg-violet-600 text-white border-violet-700',
  WAITING: 'bg-indigo-500/90 text-white border-indigo-600',
  ON_HOLD: 'bg-amber-500 text-white border-amber-600',
  DONE: 'bg-emerald-600 text-white border-emerald-700',
  CANCELLED: 'bg-slate-400 text-white border-slate-500 line-through',
};

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const PUBLIC_HOLIDAYS: Record<string, string> = {
  '2026-01-01': "New Year's Day",
  '2026-03-03': 'Makha Bucha Day',
  '2026-04-06': 'Chakri Memorial Day',
  '2026-04-13': 'Songkran Festival',
  '2026-04-14': 'Songkran Festival',
  '2026-04-15': 'Songkran Festival',
  '2026-05-01': 'National Labor Day',
  '2026-05-04': 'Coronation Day',
  '2026-06-01': 'Visakha Bucha Day',
  '2026-06-03': "H.M. Queen's Birthday",
  '2026-07-28': "H.M. King's Birthday",
  '2026-07-29': 'Asarnha Bucha Day',
  '2026-08-12': "Mother's Day",
  '2026-10-13': 'King Rama IX Memorial Day',
  '2026-10-23': 'Chulalongkorn Day',
  '2026-12-07': "Father's Day (Sub)",
  '2026-12-10': 'Constitution Day',
  '2026-12-31': "New Year's Eve",
  '2027-01-01': "New Year's Day",
  '2027-02-22': 'Makha Bucha Day',
  '2027-04-06': 'Chakri Memorial Day',
  '2027-04-13': 'Songkran Festival',
  '2027-04-14': 'Songkran Festival',
  '2027-04-15': 'Songkran Festival',
  '2027-05-01': 'National Labor Day',
  '2027-05-04': 'Coronation Day',
  '2027-05-20': 'Visakha Bucha Day',
  '2027-06-03': "H.M. Queen's Birthday",
  '2027-07-19': 'Asarnha Bucha Day',
  '2027-07-28': "H.M. King's Birthday",
  '2027-08-12': "Mother's Day",
  '2027-10-13': 'King Rama IX Memorial Day',
  '2027-10-23': 'Chulalongkorn Day',
  '2027-12-06': "Father's Day (Sub)",
  '2027-12-10': 'Constitution Day',
  '2027-12-31': "New Year's Eve",
};

function isNonWorkingIso(iso: string): { nonWorking: boolean; reason: string | null } {
  const holiday = PUBLIC_HOLIDAYS[iso];
  if (holiday) return { nonWorking: true, reason: holiday };
  const dow = parseIso(iso).getDay();
  if (dow === 0 || dow === 6) return { nonWorking: true, reason: dow === 0 ? 'Sunday' : 'Saturday' };
  return { nonWorking: false, reason: null };
}

function nextWorkingIso(iso: string): string {
  const d = parseIso(iso);
  while (isNonWorkingIso(formatIso(d)).nonWorking) {
    d.setDate(d.getDate() + 1);
  }
  return formatIso(d);
}

interface ProjectedTask {
  startIso: string;
  endIso: string;
  startTimeLabel: string;
  endTimeLabel: string;
  effortHours: number;
  segmentsByDate: Map<string, Array<{ s: number; e: number }>>;
}

/**
 * Projects a task strictly from (start_date + start_time) + effort (amt),
 * skipping 12:00-13:00 break, weekends, and public holidays.
 */
function projectTaskFromStartAndEffort(t: ActivityRow, today: string): ProjectedTask {
  const rawStartIso = t.start_date || t.due_date || today;
  let curIso = nextWorkingIso(rawStartIso);
  let curH = parseTimeToHours(t.start_time, 8);
  if (curH < 8) curH = 8;
  if (curH >= 12 && curH < 13) curH = 13;
  if (curH >= 18) {
    const d = parseIso(curIso);
    d.setDate(d.getDate() + 1);
    curIso = nextWorkingIso(formatIso(d));
    curH = 8;
  }

  const startIso = curIso;
  const startTimeLabel = formatFloatHour(curH);
  const effortHours = parseAmtToHoursClient(t.amt);
  let rem = effortHours;
  const segmentsByDate = new Map<string, Array<{ s: number; e: number }>>();
  let endIso = curIso;
  let endH = curH;

  let guard = 0;
  while (rem > 0.001 && guard < 120) {
    guard++;
    const segs = segmentsByDate.get(curIso) || [];

    // 1st half: 08:00 - 12:00
    if (curH < 12 && rem > 0.001) {
      const take = Math.min(rem, 12 - curH);
      segs.push({ s: curH, e: curH + take });
      curH += take;
      rem -= take;
      endIso = curIso;
      endH = curH;
      if (curH >= 12 && rem > 0.001) curH = 13;
    } else if (curH >= 12 && curH < 13) {
      curH = 13;
    }

    // 2nd half: 13:00 - 18:00
    if (curH >= 13 && curH < 18 && rem > 0.001) {
      const take = Math.min(rem, 18 - curH);
      segs.push({ s: curH, e: curH + take });
      curH += take;
      rem -= take;
      endIso = curIso;
      endH = curH;
    }

    if (segs.length > 0) segmentsByDate.set(curIso, segs);

    if (rem > 0.001) {
      const d = parseIso(curIso);
      d.setDate(d.getDate() + 1);
      curIso = nextWorkingIso(formatIso(d));
      curH = 8;
    }
  }

  return {
    startIso,
    endIso,
    startTimeLabel,
    endTimeLabel: formatFloatHour(endH),
    effortHours,
    segmentsByDate,
  };
}

export const TaskTimeline: React.FC<Props> = ({
  tasks,
  groupBy,
  selectedSa,
  today,
  loading = false,
  timeframe,
  onTimeframeChange: setTimeframe,
  focusDate,
  onFocusDateChange: setFocusDate,
  hourWindow,
  onHourWindowChange: setHourWindow,
  dayWidth,
  onDayWidthChange: setDayWidth,
  onOpenReq,
  onSelectSa,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const [hoverTip, setHoverTip] = useState<{
    x: number;
    y: number;
    badge: string;
    isOther?: boolean;
    title: string;
    subtitle?: string;
    lines: Array<{ label: string; value: string }>;
  } | null>(null);

  const startHoverTip = (
    e: React.MouseEvent<HTMLElement>,
    payload: Omit<NonNullable<typeof hoverTip>, 'x' | 'y'>
  ) => {
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(window.innerWidth - 310, Math.max(12, rect.left));
    const y = rect.bottom + 8 + 160 > window.innerHeight ? Math.max(12, rect.top - 150) : rect.bottom + 8;
    hoverTimerRef.current = window.setTimeout(() => {
      setHoverTip({ x, y, ...payload });
    }, 500);
  };

  const clearHoverTip = () => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoverTip(null);
  };

  useEffect(() => () => clearHoverTip(), []);

  const [startHourBound, endHourBound] = useMemo(() => {
    if (hourWindow === '8-17') return [8, 17];
    if (hourWindow === '7-20') return [7, 20];
    return [8, 18];
  }, [hourWindow]);

  // Per-requirement task progress (done / total) and 30-day KPI summary across all tasks of each req
  const reqMetaMap = useMemo(() => {
    const map = new Map<
      number,
      {
        done: number;
        total: number;
        pct: number;
        kpi_days_remaining?: number;
        kpi_days_elapsed?: number;
        kpi_deadline?: string | null;
        kpi_status?: string;
      }
    >();
    for (const t of tasks) {
      const cur = map.get(t.req_id) || {
        done: 0,
        total: 0,
        pct: 0,
        kpi_days_remaining: t.kpi_days_remaining,
        kpi_days_elapsed: t.kpi_days_elapsed,
        kpi_deadline: t.kpi_deadline,
        kpi_status: t.kpi_status,
      };
      cur.total += 1;
      if (t.status === 'DONE') cur.done += 1;
      cur.pct = cur.total > 0 ? Math.round((cur.done / cur.total) * 100) : 0;
      map.set(t.req_id, cur);
    }
    return map;
  }, [tasks]);

  // ---------- HOURLY TIMELINE DATA ----------
  const hourlyData = useMemo(() => {
    if (timeframe !== 'hourly') return null;

    const totalHours = endHourBound - startHourBound;
    const hours = Array.from({ length: totalHours }, (_, i) => startHourBound + i);

    const dayOff = isNonWorkingIso(focusDate);
    if (dayOff.nonWorking) {
      return {
        hours,
        totalHours,
        groups: [],
        nowHour: 0,
        showNowLine: false,
        taskCount: 0,
        dayOffReason: dayOff.reason,
      };
    }

    // Project each task from (start_date + start_time) + effort, then pick tasks with segments on focusDate
    const dayTasks = tasks
      .map((t) => ({ task: t, proj: projectTaskFromStartAndEffort(t, today) }))
      .filter((x) => x.proj.segmentsByDate.has(focusDate));

    // Group into swimlanes
    const groupMap = new Map<
      string,
      {
        key: string;
        title: string;
        subtitle: string;
        reqId?: number;
        items: Array<{
          task: ActivityRow;
          startH: number;
          endH: number;
          daySegments: Array<{ s: number; e: number }>;
          startIso: string;
          endIso: string;
          startTimeLabel: string;
          endTimeLabel: string;
        }>;
      }
    >();

    for (const item of dayTasks) {
      const t = item.task;
      const rawSegs = item.proj.segmentsByDate.get(focusDate) || [];
      const clampedSegs = rawSegs
        .map((seg) => ({
          s: Math.max(startHourBound, Math.min(endHourBound, seg.s)),
          e: Math.max(startHourBound, Math.min(endHourBound, seg.e)),
        }))
        .filter((seg) => seg.e > seg.s + 0.01);

      if (clampedSegs.length === 0) continue;

      const startH = clampedSegs[0].s;
      const endH = clampedSegs[clampedSegs.length - 1].e;

      const key = groupBy === 'sa' ? t.responsible_emp_code : String(t.req_id);
      const title =
        groupBy === 'sa'
          ? `${t.responsible_name || t.responsible_emp_code}`
          : `${t.req_no || `REQ-${t.req_id}`}`;
      const subtitle =
        groupBy === 'sa'
          ? `${t.responsible_account || ''} · ${t.responsible_team || ''}`
          : t.req_detail || '';

      const existing = groupMap.get(key);
      const entry = {
        task: t,
        startH,
        endH,
        daySegments: clampedSegs,
        startIso: item.proj.startIso,
        endIso: item.proj.endIso,
        startTimeLabel: item.proj.startTimeLabel,
        endTimeLabel: item.proj.endTimeLabel,
      };
      if (existing) existing.items.push(entry);
      else {
        groupMap.set(key, {
          key,
          title,
          subtitle,
          reqId: groupBy === 'requirement' ? t.req_id : undefined,
          items: [entry],
        });
      }
    }

    const isSaTask = (t: ActivityRow) =>
      selectedSa && selectedSa !== 'ALL' ? t.responsible_emp_code === selectedSa : t.resp_role === 'SA';

    const groups = Array.from(groupMap.values()).map((g) => {
      g.items.sort((a, b) => a.startH - b.startH || a.endH - b.endH);

      if (groupBy === 'requirement') {
        const saItems = g.items.filter((it) => isSaTask(it.task));
        const otherItems = g.items.filter((it) => !isSaTask(it.task));

        const saEnds: number[] = [];
        const placedSa = saItems.map((it) => {
          let lane = 0;
          while (lane < saEnds.length && saEnds[lane] > it.startH + 0.01) lane++;
          saEnds[lane] = it.endH;
          return { ...it, lane, isOther: false };
        });
        const saLaneCount = Math.max(1, saEnds.length);

        const otherEnds: number[] = [];
        const placedOther = otherItems.map((it) => {
          let lane = 0;
          while (lane < otherEnds.length && otherEnds[lane] > it.startH + 0.01) lane++;
          otherEnds[lane] = it.endH;
          return { ...it, lane: saLaneCount + lane, isOther: true };
        });
        const otherLaneCount = otherEnds.length;

        return {
          ...g,
          saLaneCount,
          otherLaneCount,
          laneCount: saLaneCount + otherLaneCount,
          placed: [...placedSa, ...placedOther],
          hourlySummary: new Map<number, { reqIds: Set<number>; taskCount: number; busyHours: number; hasOverdue: boolean; reqNos: Set<string> }>(),
        };
      }

      const laneEnd: number[] = [];
      const placed = g.items.map((it) => {
        let lane = 0;
        while (lane < laneEnd.length && laneEnd[lane] > it.startH + 0.01) {
          lane++;
        }
        laneEnd[lane] = it.endH;
        return { ...it, lane, isOther: false };
      });
      const hourlySummary = new Map<
        number,
        { reqIds: Set<number>; taskCount: number; busyHours: number; hasOverdue: boolean; reqNos: Set<string> }
      >();

      for (const it of placed) {
        const isOverdue =
          it.task.status !== 'DONE' &&
          it.task.status !== 'CANCELLED' &&
          !!it.task.due_date &&
          it.task.due_date < today;
        for (let h = startHourBound; h < endHourBound; h++) {
          if (h === 12) continue; // Do not count working tasks during 12:01-13:00 Break
          const overlap = Math.max(0, Math.min(it.endH, h + 1) - Math.max(it.startH, h));
          if (overlap > 0.001) {
            const cell = hourlySummary.get(h) || {
              reqIds: new Set<number>(),
              taskCount: 0,
              busyHours: 0,
              hasOverdue: false,
              reqNos: new Set<string>(),
            };
            cell.reqIds.add(it.task.req_id);
            cell.taskCount += 1;
            cell.busyHours += overlap;
            if (isOverdue) cell.hasOverdue = true;
            if (it.task.req_no) cell.reqNos.add(it.task.req_no);
            hourlySummary.set(h, cell);
          }
        }
      }

      return { ...g, saLaneCount: Math.max(1, laneEnd.length), otherLaneCount: 0, laneCount: Math.max(1, laneEnd.length), placed, hourlySummary };
    });

    if (groupBy === 'sa') {
      groups.sort((a, b) => a.subtitle.localeCompare(b.subtitle));
    }

    const now = new Date();
    const nowHour = now.getHours() + now.getMinutes() / 60;
    const showNowLine = focusDate === today && nowHour >= startHourBound && nowHour <= endHourBound;

    return { hours, totalHours, groups, nowHour, showNowLine, taskCount: dayTasks.length, dayOffReason: null as string | null };
  }, [timeframe, tasks, focusDate, groupBy, selectedSa, today, startHourBound, endHourBound]);

  // ---------- MULTI-DAY TIMELINE DATA ----------
  const timeline = useMemo(() => {
    if (timeframe === 'hourly') return null;

    // Project every task from (start_date + start_time) + effort (amt), skipping breaks/weekends/holidays
    const datedTasks = tasks.map((t) => {
      const proj = projectTaskFromStartAndEffort(t, today);
      return {
        task: t,
        proj,
        startIso: proj.startIso,
        endIso: proj.endIso,
        startTimeLabel: proj.startTimeLabel,
        endTimeLabel: proj.endTimeLabel,
        startDate: parseIso(proj.startIso),
        endDate: parseIso(proj.endIso),
      };
    });

    if (datedTasks.length === 0) return null;

    const todayDt = parseIso(today);
    let minDate = todayDt;
    let maxDate = todayDt;
    for (const dt of datedTasks) {
      if (dt.startDate < minDate) minDate = dt.startDate;
      if (dt.endDate > maxDate) maxDate = dt.endDate;
    }
    const startBound = new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate() - 2);
    let endBound = new Date(maxDate.getFullYear(), maxDate.getMonth(), maxDate.getDate() + 4);
    if (diffDays(startBound, endBound) < 30) {
      endBound = new Date(startBound.getFullYear(), startBound.getMonth(), startBound.getDate() + 30);
    }

    const totalDays = Math.min(240, diffDays(startBound, endBound) + 1);
    const days: Array<{
      iso: string;
      date: Date;
      dayNum: number;
      isWeekend: boolean;
      holidayName: string | null;
      isNonWorking: boolean;
      isToday: boolean;
    }> = [];
    const months: Array<{ label: string; startIdx: number; span: number }> = [];

    for (let i = 0; i < totalDays; i++) {
      const d = new Date(startBound.getFullYear(), startBound.getMonth(), startBound.getDate() + i);
      const iso = formatIso(d);
      const dow = d.getDay();
      const isWeekend = dow === 0 || dow === 6;
      const holidayName = PUBLIC_HOLIDAYS[iso] || null;
      days.push({
        iso,
        date: d,
        dayNum: d.getDate(),
        isWeekend,
        holidayName,
        isNonWorking: isWeekend || Boolean(holidayName),
        isToday: iso === today,
      });

      const mLabel = `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
      const lastM = months[months.length - 1];
      if (!lastM || lastM.label !== mLabel) {
        months.push({ label: mLabel, startIdx: i, span: 1 });
      } else {
        lastM.span++;
      }
    }

    const todayIdx = diffDays(startBound, todayDt);
    const startBoundIso = formatIso(startBound);
    const endBoundIso = formatIso(new Date(startBound.getFullYear(), startBound.getMonth(), startBound.getDate() + totalDays - 1));

    // Only keep tasks overlapping the visible timeframe window
    const visibleDated = datedTasks.filter((dt) => dt.endIso >= startBoundIso && dt.startIso <= endBoundIso);

    const groupMap = new Map<
      string,
      {
        key: string;
        title: string;
        subtitle: string;
        reqId?: number;
        items: typeof datedTasks;
      }
    >();

    for (const dt of visibleDated) {
      const key = groupBy === 'sa' ? dt.task.responsible_emp_code : String(dt.task.req_id);
      const title =
        groupBy === 'sa'
          ? `${dt.task.responsible_name || dt.task.responsible_emp_code}`
          : `${dt.task.req_no || `REQ-${dt.task.req_id}`}`;
      const subtitle =
        groupBy === 'sa'
          ? `${dt.task.responsible_account || ''} · ${dt.task.responsible_team || ''}`
          : dt.task.req_detail || '';

      const existing = groupMap.get(key);
      if (existing) existing.items.push(dt);
      else {
        groupMap.set(key, {
          key,
          title,
          subtitle,
          reqId: groupBy === 'requirement' ? dt.task.req_id : undefined,
          items: [dt],
        });
      }
    }

    const isSaTask = (t: ActivityRow) =>
      selectedSa && selectedSa !== 'ALL' ? t.responsible_emp_code === selectedSa : t.resp_role === 'SA';

    // Compute SA free (no-workload) hours per day for the timeline header
    const activeSaCodesForHeader = new Set<string>();
    if (groupBy === 'sa') {
      for (const dt of datedTasks) {
        if (dt.task.responsible_emp_code) activeSaCodesForHeader.add(dt.task.responsible_emp_code);
      }
    } else if (selectedSa && selectedSa !== 'ALL') {
      activeSaCodesForHeader.add(selectedSa);
    }
    const headerSaList = Array.from(activeSaCodesForHeader);
    const busyByDaySa = new Map<string, Map<string, number>>();
    for (const dt of datedTasks) {
      if (!isSaTask(dt.task)) continue;
      const emp = dt.task.responsible_emp_code;
      for (const [dayIso, segs] of dt.proj.segmentsByDate.entries()) {
        const hrs = segs.reduce((acc, s) => acc + (s.e - s.s), 0);
        if (hrs <= 0) continue;
        let empMap = busyByDaySa.get(dayIso);
        if (!empMap) {
          empMap = new Map<string, number>();
          busyByDaySa.set(dayIso, empMap);
        }
        empMap.set(emp, (empMap.get(emp) || 0) + hrs);
      }
    }

    const freeHoursByDay = days.map((d) => {
      if (d.isNonWorking || d.iso < today) {
        return { free: 0, busy: 0, capacity: 0, isNonWorking: d.isNonWorking, isPast: d.iso < today };
      }
      const saCount = Math.max(1, headerSaList.length);
      const capacity = saCount * WORK_HOURS_PER_DAY;
      const empMap = busyByDaySa.get(d.iso);
      let totalFree = 0;
      let totalBusy = 0;
      for (const emp of headerSaList.length > 0 ? headerSaList : ['__single__']) {
        const b = empMap?.get(emp) || 0;
        totalBusy += b;
        totalFree += Math.max(0, WORK_HOURS_PER_DAY - b);
      }
      return {
        free: Math.round(totalFree * 10) / 10,
        busy: Math.round(totalBusy * 10) / 10,
        capacity,
        isNonWorking: false,
        isPast: false,
      };
    });

    const groups = Array.from(groupMap.values()).map((g) => {
      g.items.sort((a, b) => a.startIso.localeCompare(b.startIso) || a.endIso.localeCompare(b.endIso));

      if (groupBy === 'requirement') {
        const saItems = g.items.filter((it) => isSaTask(it.task));
        const otherItems = g.items.filter((it) => !isSaTask(it.task));

        const saEnds: number[] = [];
        const placedSa = saItems.map((item) => {
          const startIdx = Math.max(0, diffDays(startBound, item.startDate));
          const endIdx = Math.min(totalDays - 1, Math.max(startIdx, diffDays(startBound, item.endDate)));
          let lane = 0;
          while (lane < saEnds.length && saEnds[lane] >= startIdx) lane++;
          saEnds[lane] = endIdx;
          return { ...item, startIdx, spanDays: Math.max(1, endIdx - startIdx + 1), lane, isOther: false };
        });
        const saLaneCount = Math.max(1, saEnds.length);

        const otherEnds: number[] = [];
        const placedOther = otherItems.map((item) => {
          const startIdx = Math.max(0, diffDays(startBound, item.startDate));
          const endIdx = Math.min(totalDays - 1, Math.max(startIdx, diffDays(startBound, item.endDate)));
          let lane = 0;
          while (lane < otherEnds.length && otherEnds[lane] >= startIdx) lane++;
          otherEnds[lane] = endIdx;
          return {
            ...item,
            startIdx,
            spanDays: Math.max(1, endIdx - startIdx + 1),
            lane: saLaneCount + lane,
            isOther: true,
          };
        });
        const otherLaneCount = otherEnds.length;

        return {
          ...g,
          saLaneCount,
          otherLaneCount,
          laneCount: saLaneCount + otherLaneCount,
          placed: [...placedSa, ...placedOther],
          dailySummary: new Map<number, { reqIds: Set<number>; taskCount: number; busyHours: number; freeHours: number; hasOverdue: boolean; reqNos: Set<string> }>(),
        };
      }

      const laneEndIdx: number[] = [];
      const placed = g.items.map((item) => {
        const startIdx = Math.max(0, diffDays(startBound, item.startDate));
        const endIdx = Math.min(totalDays - 1, Math.max(startIdx, diffDays(startBound, item.endDate)));

        let lane = 0;
        while (lane < laneEndIdx.length && laneEndIdx[lane] >= startIdx) {
          lane++;
        }
        laneEndIdx[lane] = endIdx;

        return {
          ...item,
          startIdx,
          spanDays: Math.max(1, endIdx - startIdx + 1),
          lane,
          isOther: false,
        };
      });

      const dailySummary = new Map<
        number,
        { reqIds: Set<number>; taskCount: number; busyHours: number; freeHours: number; hasOverdue: boolean; reqNos: Set<string> }
      >();

      for (let dIdx = 0; dIdx < days.length; dIdx++) {
        const d = days[dIdx];
        if (d.isNonWorking || d.iso < today) continue;
        const busy = busyByDaySa.get(d.iso)?.get(g.key) || 0;
        const free = Math.max(0, Math.round((WORK_HOURS_PER_DAY - busy) * 10) / 10);
        dailySummary.set(dIdx, {
          reqIds: new Set<number>(),
          taskCount: 0,
          busyHours: Math.round(busy * 10) / 10,
          freeHours: free,
          hasOverdue: false,
          reqNos: new Set<string>(),
        });
      }

      for (const item of placed) {
        const isOverdue =
          item.task.status !== 'DONE' &&
          item.task.status !== 'CANCELLED' &&
          !!item.task.due_date &&
          item.task.due_date < today;
        for (let dIdx = item.startIdx; dIdx < item.startIdx + item.spanDays; dIdx++) {
          const cell = dailySummary.get(dIdx);
          if (!cell) continue;
          cell.reqIds.add(item.task.req_id);
          cell.taskCount += 1;
          if (isOverdue) cell.hasOverdue = true;
          if (item.task.req_no) cell.reqNos.add(item.task.req_no);
        }
      }

      return { ...g, saLaneCount: Math.max(1, laneEndIdx.length), otherLaneCount: 0, laneCount: Math.max(1, laneEndIdx.length), placed, dailySummary };
    });

    if (groupBy === 'sa') {
      groups.sort((a, b) => a.subtitle.localeCompare(b.subtitle));
    }

    return { days, months, totalDays, todayIdx, groups, freeHoursByDay };
  }, [timeframe, tasks, groupBy, selectedSa, today]);

  // Default horizontal scroll position to (today - 5 days) for multi-day view
  useEffect(() => {
    if (!timeline || !scrollRef.current) return;
    const targetIdx = Math.max(0, timeline.todayIdx - 5);
    scrollRef.current.scrollLeft = targetIdx * dayWidth;
  }, [timeline, dayWidth]);

  const shiftFocusDate = (deltaDays: number) => {
    const dt = parseIso(focusDate);
    dt.setDate(dt.getDate() + deltaDays);
    setFocusDate(formatIso(dt));
  };

  const ROW_H = 34;
  const HOUR_COL_W = 104;
  const MAX_VISIBLE_ROWS = 5;

  const hourlyMaxHeight = useMemo(() => {
    if (groupBy === 'sa') return undefined; // Expand all SA members in All Team view
    if (!hourlyData || hourlyData.groups.length === 0) return 380;
    const topRows = hourlyData.groups.slice(0, MAX_VISIBLE_ROWS);
    const rowsPx = topRows.reduce((sum, g) => sum + (g.laneCount * ROW_H + 14), 0);
    return rowsPx + 48 + 14;
  }, [hourlyData, groupBy]);

  const monthlyMaxHeight = useMemo(() => {
    if (groupBy === 'sa') return undefined; // Expand all SA members in All Team view
    if (!timeline || timeline.groups.length === 0) return 420;
    const topRows = timeline.groups.slice(0, MAX_VISIBLE_ROWS);
    const rowsPx = topRows.reduce((sum, g) => sum + (g.laneCount * ROW_H + 14), 0);
    return rowsPx + 80 + 14;
  }, [timeline, groupBy]);

  return (
    <div className={`rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden transition-opacity ${loading ? 'opacity-60' : 'opacity-100'}`}>
      {/* Top Toolbar: Timeframe Selector + Legend + Zoom/Date Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
        {/* Timeframe Selector */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-700">Timeframe:</span>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {(
              [
                { id: 'hourly', label: 'Daily (hourly)' },
                { id: 'monthly', label: 'Monthly' },
              ] as const
            ).map((tf) => (
              <button
                key={tf.id}
                onClick={() => setTimeframe(tf.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  timeframe === tf.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {/* Hourly Day Navigator & Working Hours Window */}
          {timeframe === 'hourly' && (
            <div className="flex flex-wrap items-center gap-1.5 ml-1">
              <button
                onClick={() => shiftFocusDate(-1)}
                className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                title="Previous day"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <input
                type="date"
                value={focusDate}
                onChange={(e) => e.target.value && setFocusDate(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-800"
              />
              <button
                onClick={() => shiftFocusDate(1)}
                className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                title="Next day"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              {focusDate !== today && (
                <button
                  onClick={() => setFocusDate(today)}
                  className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  Today
                </button>
              )}
              <SelectDropdown
                compact
                value={hourWindow}
                onChange={(e) => setHourWindow(e.target.value as '8-18' | '8-17' | '7-20')}
                title="Hourly display window"
              >
                <option value="8-17">08:00 – 17:00</option>
                <option value="8-18">08:00 – 18:00</option>
                <option value="7-20">07:00 – 20:00</option>
              </SelectDropdown>
            </div>
          )}
        </div>

        {/* Right Side: Legend & Multi-day Zoom */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="hidden xl:flex items-center gap-2.5">
            {[
              { label: 'SA In Prog', cls: 'bg-blue-600' },
              { label: 'SA Review', cls: 'bg-violet-600' },
              { label: 'SA Waiting', cls: 'bg-indigo-500' },
              { label: 'SA Done', cls: 'bg-emerald-600' },
            ].map((s) => (
              <span key={s.label} className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                <span className={`h-2 w-2 rounded-sm ${s.cls}`} />
                {s.label}
              </span>
            ))}
            {groupBy === 'requirement' && (
              <span
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600"
                title="Tasks handled by other roles (PGM / Sup / Vice / Mgr) — SA is free for other work during these windows"
              >
                <span className="h-2.5 w-3.5 rounded-sm border border-dashed border-slate-400 bg-slate-100" />
                Other Role (SA Free)
              </span>
            )}
          </div>

          {timeframe !== 'hourly' && (
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-slate-500">Zoom:</span>
              {[
                { label: 'Compact', w: 26 },
                { label: 'Normal', w: 38 },
                { label: 'Wide', w: 54 },
              ].map((z) => (
                <button
                  key={z.label}
                  onClick={() => setDayWidth(z.w)}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    dayWidth === z.w
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {z.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* VIEW A: HOURLY DAY PLAN TIMELINE */}
      {timeframe === 'hourly' && hourlyData && (
        hourlyData.groups.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <Clock className="mx-auto h-7 w-7 text-slate-300" />
            <div className="text-sm font-medium text-slate-600">
              {hourlyData.dayOffReason ? (
                <>
                  <span className="font-mono font-semibold text-amber-700">{focusDate}</span> is a non-working day (
                  <strong>{hourlyData.dayOffReason}</strong>) — no working hours scheduled.
                </>
              ) : (
                <>
                  No tasks scheduled on <span className="font-mono font-semibold text-slate-900">{focusDate}</span>
                </>
              )}
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                onClick={() => shiftFocusDate(1)}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                Next Day →
              </button>
              <button
                onClick={() => setTimeframe('monthly')}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Switch to Monthly
              </button>
            </div>
          </div>
        ) : (
          <div
            className="overflow-x-auto overflow-y-auto"
            style={hourlyMaxHeight ? { maxHeight: `${hourlyMaxHeight}px` } : undefined}
          >
            <div style={{ minWidth: `${240 + hourlyData.totalHours * HOUR_COL_W}px` }}>
              {/* Sticky Hourly Header */}
              <div className="sticky top-0 z-30 flex border-b border-slate-200 bg-white">
                <div className="sticky left-0 z-40 w-60 shrink-0 border-r border-slate-200 bg-slate-50 px-4 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]">
                  <span>{groupBy === 'sa' ? 'SA Member' : 'Requirement'} ({hourlyData.groups.length})</span>
                  <span className="font-mono text-[10px] text-indigo-600">{focusDate}</span>
                </div>
                <div className="flex" style={{ width: `${hourlyData.totalHours * HOUR_COL_W}px` }}>
                  {hourlyData.hours.map((h) => (
                    <div
                      key={h}
                      style={{ width: `${HOUR_COL_W}px` }}
                      className={`border-r border-slate-200 py-1.5 text-center font-mono text-[11px] font-semibold ${
                        h === 12
                          ? 'bg-amber-100/80 text-amber-800'
                          : h < 12
                            ? 'bg-slate-50/70 text-slate-700'
                            : 'bg-sky-50/40 text-slate-700'
                      }`}
                    >
                      <div>{formatHourSlotLabel(h)}</div>
                      <div className="text-[9px] font-normal opacity-75">
                        {h === 12 ? 'Break' : h < 12 ? '1st half' : '2nd half'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hourly Swimlanes */}
              <div className="divide-y divide-slate-200">
                {hourlyData.groups.map((g) => {
                  const isSaSummary = groupBy === 'sa';
                  const rowHeight = isSaSummary ? 52 : g.laneCount * ROW_H + 14;
                  const gridW = hourlyData.totalHours * HOUR_COL_W;
                  return (
                    <div key={g.key} className="flex hover:bg-slate-50/40">
                      <div
                        className="sticky left-0 z-20 w-60 shrink-0 border-r border-slate-200 bg-white px-4 py-2 flex flex-col justify-center shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]"
                        style={{ minHeight: `${rowHeight}px` }}
                      >
                        {g.reqId ? (
                          <button
                            onClick={() => onOpenReq(g.reqId!)}
                            className="text-left font-mono text-xs font-bold text-indigo-700 hover:underline"
                          >
                            {g.title}
                          </button>
                        ) : onSelectSa ? (
                          <button
                            onClick={() => onSelectSa(g.key)}
                            className="text-left text-xs font-bold text-slate-900 hover:text-indigo-700 hover:underline"
                            title="Click to inspect this SA's hourly plan"
                          >
                            {g.title}
                          </button>
                        ) : (
                          <div className="text-xs font-bold text-slate-900">{g.title}</div>
                        )}
                        <div className="text-[11px] text-slate-500 truncate" title={g.subtitle}>
                          {g.subtitle}
                        </div>
                        {!isSaSummary && g.reqId && reqMetaMap.has(g.reqId) && (() => {
                          const meta = reqMetaMap.get(g.reqId)!;
                          return (
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <KpiIndicator
                                remaining={meta.kpi_days_remaining}
                                elapsed={meta.kpi_days_elapsed}
                                deadline={meta.kpi_deadline}
                                status={meta.kpi_status}
                              />
                              <div className="flex items-center gap-1.5 min-w-[74px]" title={`Task progress: ${meta.done}/${meta.total} (${meta.pct}%)`}>
                                <div className="h-1.5 w-10 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${meta.pct === 100 ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                                    style={{ width: `${meta.pct}%` }}
                                  />
                                </div>
                                <span className="font-mono text-[10px] font-semibold text-slate-600">
                                  {meta.done}/{meta.total}
                                </span>
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      <div
                        className="relative shrink-0 self-stretch overflow-hidden"
                        style={{ width: `${gridW}px`, minHeight: `${rowHeight}px` }}
                      >
                        {!isSaSummary && g.otherLaneCount > 0 && (
                          <div
                            className="absolute left-0 right-0 border-t border-dashed border-slate-300/90 bg-slate-50/40 pointer-events-none"
                            style={{ top: `${g.saLaneCount * ROW_H + 5}px`, bottom: 0 }}
                          />
                        )}
                        {/* Hour Grid Lines */}
                        <div className="absolute inset-0 flex pointer-events-none">
                          {hourlyData.hours.map((h) => (
                            <div
                              key={h}
                              style={{ width: `${HOUR_COL_W}px` }}
                              className={`h-full border-r border-slate-100 ${
                                h === 12 ? 'bg-amber-100/45 border-x border-amber-200/70' : ''
                              }`}
                            />
                          ))}
                        </div>

                        {/* Current Time Vertical Line */}
                        {hourlyData.showNowLine && (
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-rose-500 z-[2] pointer-events-none"
                            style={{ left: `${(hourlyData.nowHour - startHourBound) * HOUR_COL_W}px` }}
                          />
                        )}

                        {/* All Team mode: show hourly free time per SA (date >= today, skipping 12:00 Break) */}
                        {isSaSummary ? (
                          focusDate >= today
                            ? hourlyData.hours
                                .filter((h) => h !== 12)
                                .map((h) => {
                                  const cell = g.hourlySummary.get(h);
                                  const busy = Math.round((cell?.busyHours || 0) * 10) / 10;
                                  const free = Math.max(0, Math.round((1 - busy) * 10) / 10);
                                  const reqCount = cell?.reqIds.size || 0;
                                  const taskCount = cell?.taskCount || 0;
                                  const cellColor =
                                    free <= 0
                                      ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                                      : free < 1
                                        ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                                        : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100';

                                  return (
                                    <button
                                      key={h}
                                      onClick={() => {
                                        clearHoverTip();
                                        onSelectSa?.(g.key);
                                      }}
                                      onMouseEnter={(e) =>
                                        startHoverTip(e, {
                                          badge: 'SA Free Time (Hourly)',
                                          title: `${g.title} · ${focusDate} (${formatHourSlotLabel(h)})`,
                                          lines: [
                                            { label: 'Free Time', value: `${free}h / 1h` },
                                            { label: 'Workload', value: `${busy}h (${reqCount} req · ${taskCount} task)` },
                                            ...(cell && cell.reqNos.size > 0
                                              ? [
                                                  {
                                                    label: 'Reqs',
                                                    value: `${Array.from(cell.reqNos).slice(0, 6).join(', ')}`,
                                                  },
                                                ]
                                              : []),
                                          ],
                                        })
                                      }
                                      onMouseLeave={clearHoverTip}
                                      style={{
                                        left: `${(h - startHourBound) * HOUR_COL_W + 3}px`,
                                        width: `${HOUR_COL_W - 6}px`,
                                        top: '7px',
                                        height: `${rowHeight - 14}px`,
                                      }}
                                      className={`absolute z-[1] flex items-center justify-center rounded-md border font-mono text-xs font-bold transition overflow-hidden ${cellColor}`}
                                    >
                                      {free}h
                                    </button>
                                  );
                                })
                            : null
                        ) : (
                          /* Individual SA mode: render exact projected segments (already split around 12:00-13:00 Break) */
                          g.placed.flatMap((item) => {
                            const barCls = item.isOther
                              ? 'bg-slate-100 text-slate-700 border-dashed border-slate-400 hover:bg-slate-200'
                              : BAR_COLORS[item.task.status] || BAR_COLORS.WAITING;
                            const topPx = 7 + item.lane * ROW_H;
                            const segments = item.daySegments;

                            return segments.map((seg, segIdx) => {
                              const leftPx = (seg.s - startHourBound) * HOUR_COL_W + 2;
                              const widthPx = Math.max(40, (seg.e - seg.s) * HOUR_COL_W - 4);
                              const isLast = segIdx === segments.length - 1;
                              return (
                                <button
                                  key={`${item.task.activity_id}-${segIdx}`}
                                  onClick={() => {
                                    clearHoverTip();
                                    onOpenReq(item.task.req_id);
                                  }}
                                  onMouseEnter={(e) =>
                                    startHoverTip(e, {
                                      badge: item.isOther ? 'Other Role — SA Free' : 'SA Response',
                                      isOther: item.isOther,
                                      title: `${item.task.req_no} · ${item.task.task}`,
                                      subtitle: item.task.req_detail,
                                      lines: [
                                        {
                                          label: 'Owner',
                                          value: `${item.task.responsible_name || item.task.responsible_emp_code} (${item.task.resp_role})`,
                                        },
                                        { label: 'Status', value: `${item.task.status} (${item.task.amt || '—'})` },
                                        {
                                          label: 'Plan',
                                          value: `${item.startIso} ${item.startTimeLabel} → ${item.endIso} ${item.endTimeLabel}`,
                                        },
                                      ],
                                    })
                                  }
                                  onMouseLeave={clearHoverTip}
                                  style={{
                                    left: `${leftPx}px`,
                                    width: `${widthPx}px`,
                                    top: `${topPx}px`,
                                    height: `${ROW_H - 6}px`,
                                  }}
                                  className={`absolute z-[1] flex items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium shadow-xs transition hover:brightness-95 overflow-hidden whitespace-nowrap ${barCls}`}
                                >
                                  <span className="truncate">
                                    {item.isOther
                                      ? `${item.task.task} (${item.task.responsible_name || item.task.resp_role})`
                                      : item.task.task}
                                  </span>
                                  {isLast && item.task.amt && widthPx > 105 && (
                                    <span
                                      className={`ml-auto shrink-0 rounded px-1 text-[10px] ${
                                        item.isOther ? 'bg-slate-200 text-slate-600' : 'bg-black/15'
                                      }`}
                                    >
                                      {item.task.amt}
                                    </span>
                                  )}
                                </button>
                              );
                            });
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )
      )}

      {/* VIEW B: MULTI-DAY TIMELINE */}
      {timeframe !== 'hourly' && (
        !timeline || timeline.groups.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            No tasks scheduled in this timeframe.
          </div>
        ) : (
          <div
            ref={scrollRef}
            className="overflow-x-auto overflow-y-auto"
            style={monthlyMaxHeight ? { maxHeight: `${monthlyMaxHeight}px` } : undefined}
          >
            <div style={{ minWidth: `${240 + timeline.totalDays * dayWidth}px` }}>
              {/* Sticky Calendar Header */}
              <div className="sticky top-0 z-30 flex border-b border-slate-200 bg-white">
                <div className="sticky left-0 z-40 w-60 shrink-0 border-r border-slate-200 bg-slate-50 px-4 py-2 flex flex-col justify-between text-xs font-semibold text-slate-700 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]">
                  <span>{groupBy === 'sa' ? 'SA Member' : 'Requirement'} ({timeline.groups.length})</span>
                  <span className="text-[10px] font-medium text-emerald-700">
                    {groupBy === 'sa' ? 'Team Free Time / Day' : 'SA Free Time / Day'}
                  </span>
                </div>
                <div className="relative" style={{ width: `${timeline.totalDays * dayWidth}px` }}>
                  {/* Month Strip */}
                  <div className="flex border-b border-slate-100 bg-slate-50/80">
                    {timeline.months.map((m) => (
                      <div
                        key={`${m.label}-${m.startIdx}`}
                        style={{ width: `${m.span * dayWidth}px` }}
                        className="border-r border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 truncate"
                      >
                        {m.label}
                      </div>
                    ))}
                  </div>
                  {/* Day Strip (click any day to jump to Daily hourly view for that date) */}
                  <div className="flex border-b border-slate-100">
                    {timeline.days.map((d) => (
                      <button
                        type="button"
                        key={d.iso}
                        onClick={() => {
                          setFocusDate(d.iso);
                          setTimeframe('hourly');
                        }}
                        style={{ width: `${dayWidth}px` }}
                        title={`${d.holidayName ? `Holiday: ${d.holidayName}` : d.isWeekend ? 'Weekend' : d.iso} — Click for Daily (hourly) view`}
                        className={`border-r border-slate-100 py-1 text-center font-mono text-[10px] cursor-pointer transition hover:bg-indigo-100/80 hover:text-indigo-800 ${
                          d.isToday
                            ? 'bg-rose-50 font-bold text-rose-700'
                            : d.holidayName
                              ? 'bg-amber-100/80 font-semibold text-amber-800'
                              : d.isWeekend
                                ? 'bg-slate-100/80 text-slate-400'
                                : 'text-slate-600'
                        }`}
                      >
                        {d.dayNum}
                      </button>
                    ))}
                  </div>
                  {/* Free Time (No Workload) Strip (also clickable to open that day's hourly view) */}
                  <div className="flex bg-white">
                    {timeline.days.map((d, i) => {
                      const fh = timeline.freeHoursByDay[i];
                      if (!fh || fh.isNonWorking || fh.isPast) {
                        return (
                          <button
                            type="button"
                            key={`free-${d.iso}`}
                            onClick={() => {
                              setFocusDate(d.iso);
                              setTimeframe('hourly');
                            }}
                            style={{ width: `${dayWidth}px` }}
                            title={`${d.iso} (${d.holidayName || (d.isWeekend ? 'Weekend' : 'Past date')}) — Click to inspect`}
                            className={`border-r border-slate-100 py-1 text-center font-mono text-[9px] text-slate-300 cursor-pointer hover:bg-indigo-50/60 ${
                              d.holidayName ? 'bg-amber-50/70' : d.isWeekend ? 'bg-slate-100/70' : 'bg-slate-50/40'
                            }`}
                          >
                            —
                          </button>
                        );
                      }
                      const ratio = fh.capacity > 0 ? fh.free / fh.capacity : 0;
                      const cls =
                        fh.free <= 0
                          ? 'bg-rose-50 text-rose-700 font-bold hover:bg-rose-100'
                          : ratio <= 0.35
                            ? 'bg-amber-50 text-amber-800 font-semibold hover:bg-amber-100'
                            : 'bg-emerald-50/70 text-emerald-700 font-semibold hover:bg-emerald-100';
                      return (
                        <button
                          type="button"
                          key={`free-${d.iso}`}
                          onClick={() => {
                            setFocusDate(d.iso);
                            setTimeframe('hourly');
                          }}
                          style={{ width: `${dayWidth}px` }}
                          title={`${d.iso} · Free: ${fh.free}h / ${fh.capacity}h (SA workload: ${fh.busy}h) — Click for Daily (hourly) view`}
                          className={`border-r border-slate-100 py-1 text-center font-mono text-[9px] cursor-pointer transition ${cls}`}
                        >
                          {fh.free}h
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Swimlane Rows */}
              <div className="divide-y divide-slate-200">
                {timeline.groups.map((g) => {
                  const isSaSummary = groupBy === 'sa';
                  const rowHeight = isSaSummary ? 52 : g.laneCount * ROW_H + 14;
                  const gridWidth = timeline.totalDays * dayWidth;
                  return (
                    <div key={g.key} className="flex hover:bg-slate-50/40">
                      {/* Sticky Left Label */}
                      <div
                        className="sticky left-0 z-20 w-60 shrink-0 border-r border-slate-200 bg-white px-4 py-2 flex flex-col justify-center shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]"
                        style={{ minHeight: `${rowHeight}px` }}
                      >
                        {g.reqId ? (
                          <button
                            onClick={() => onOpenReq(g.reqId!)}
                            className="text-left font-mono text-xs font-bold text-indigo-700 hover:underline"
                          >
                            {g.title}
                          </button>
                        ) : onSelectSa ? (
                          <button
                            onClick={() => onSelectSa(g.key)}
                            className="text-left text-xs font-bold text-slate-900 hover:text-indigo-700 hover:underline"
                            title="Click to inspect this SA's requirements timeline"
                          >
                            {g.title}
                          </button>
                        ) : (
                          <div className="text-xs font-bold text-slate-900">{g.title}</div>
                        )}
                        <div className="text-[11px] text-slate-500 truncate" title={g.subtitle}>
                          {g.subtitle}
                        </div>
                        {!isSaSummary && g.reqId && reqMetaMap.has(g.reqId) && (() => {
                          const meta = reqMetaMap.get(g.reqId)!;
                          return (
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <KpiIndicator
                                remaining={meta.kpi_days_remaining}
                                elapsed={meta.kpi_days_elapsed}
                                deadline={meta.kpi_deadline}
                                status={meta.kpi_status}
                              />
                              <div className="flex items-center gap-1.5 min-w-[74px]" title={`Task progress: ${meta.done}/${meta.total} (${meta.pct}%)`}>
                                <div className="h-1.5 w-10 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${meta.pct === 100 ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                                    style={{ width: `${meta.pct}%` }}
                                  />
                                </div>
                                <span className="font-mono text-[10px] font-semibold text-slate-600">
                                  {meta.done}/{meta.total}
                                </span>
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {/* Timeline Grid Track */}
                      <div
                        className="relative shrink-0 self-stretch overflow-hidden"
                        style={{ width: `${gridWidth}px`, minHeight: `${rowHeight}px` }}
                      >
                        {!isSaSummary && g.otherLaneCount > 0 && (
                          <div
                            className="absolute left-0 right-0 border-t border-dashed border-slate-300/90 bg-slate-50/40 pointer-events-none"
                            style={{ top: `${g.saLaneCount * ROW_H + 5}px`, bottom: 0 }}
                          />
                        )}
                        {/* Weekend & Holiday Grid Background */}
                        <div className="absolute inset-0 flex pointer-events-none">
                          {timeline.days.map((d) => (
                            <div
                              key={d.iso}
                              style={{ width: `${dayWidth}px` }}
                              className={`h-full border-r border-slate-100 ${
                                d.holidayName
                                  ? 'bg-amber-50/70'
                                  : d.isWeekend
                                    ? 'bg-slate-100/70'
                                    : ''
                              }`}
                            />
                          ))}
                        </div>

                        {/* Today Vertical Line */}
                        {timeline.todayIdx >= 0 && timeline.todayIdx < timeline.totalDays && (
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-rose-500/80 z-[2] pointer-events-none"
                            style={{ left: `${timeline.todayIdx * dayWidth + dayWidth / 2}px` }}
                          />
                        )}

                        {/* All Team mode: daily SA Free Time per cell (date >= today, skipping weekends & holidays) */}
                        {isSaSummary ? (
                          Array.from(g.dailySummary.entries()).map(([dIdx, cell]) => {
                            const reqCount = cell.reqIds.size;
                            const taskCount = cell.taskCount;
                            const free = cell.freeHours;
                            const busy = cell.busyHours;
                            const dayIso = timeline.days[dIdx]?.iso || '';
                            const cellColor =
                              free <= 0
                                ? 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
                                : free <= 3
                                  ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                                  : free < WORK_HOURS_PER_DAY
                                    ? 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100'
                                    : 'bg-emerald-50/80 border-emerald-200 text-emerald-700 hover:bg-emerald-100';

                            return (
                              <button
                                key={dIdx}
                                onClick={() => {
                                  clearHoverTip();
                                  onSelectSa?.(g.key);
                                }}
                                onMouseEnter={(e) =>
                                  startHoverTip(e, {
                                    badge: 'SA Daily Free Time',
                                    title: `${g.title} · ${dayIso}`,
                                    lines: [
                                      { label: 'Free Time', value: `${free}h / ${WORK_HOURS_PER_DAY}h` },
                                      { label: 'SA Workload', value: `${busy}h (${reqCount} req · ${taskCount} task)` },
                                      ...(cell.reqNos.size > 0
                                        ? [
                                            {
                                              label: 'Requirements',
                                              value: `${Array.from(cell.reqNos).slice(0, 8).join(', ')}${cell.reqNos.size > 8 ? ' ...' : ''}`,
                                            },
                                          ]
                                        : []),
                                    ],
                                  })
                                }
                                onMouseLeave={clearHoverTip}
                                style={{
                                  left: `${dIdx * dayWidth + 2}px`,
                                  width: `${dayWidth - 4}px`,
                                  top: '7px',
                                  height: `${rowHeight - 14}px`,
                                }}
                                className={`absolute z-[1] flex items-center justify-center rounded-md border font-mono text-[11px] font-bold transition overflow-hidden ${cellColor}`}
                              >
                                {free}h
                              </button>
                            );
                          })
                        ) : (
                          /* Individual SA mode: split multi-day bars around weekends & holidays so non-working days stay clear */
                          g.placed.flatMap((item) => {
                            const isOverdue =
                              item.task.status !== 'DONE' &&
                              item.task.status !== 'CANCELLED' &&
                              !!item.task.due_date &&
                              item.task.due_date < today;
                            const barCls = item.isOther
                              ? 'bg-slate-100 text-slate-700 border-dashed border-slate-400 hover:bg-slate-200'
                              : BAR_COLORS[item.task.status] || BAR_COLORS.WAITING;
                            const topPx = 7 + item.lane * ROW_H;

                            // Split contiguous working-day runs so weekends & holidays have no bar drawn across them
                            const runs: Array<{ start: number; len: number }> = [];
                            let curStart: number | null = null;
                            for (let dIdx = item.startIdx; dIdx < item.startIdx + item.spanDays; dIdx++) {
                              if (!timeline.days[dIdx]?.isNonWorking) {
                                if (curStart === null) curStart = dIdx;
                              } else if (curStart !== null) {
                                runs.push({ start: curStart, len: dIdx - curStart });
                                curStart = null;
                              }
                            }
                            if (curStart !== null) {
                              runs.push({ start: curStart, len: item.startIdx + item.spanDays - curStart });
                            }

                            return runs.map((run, rIdx) => {
                              const leftPx = run.start * dayWidth + 2;
                              const widthPx = Math.max(dayWidth - 4, run.len * dayWidth - 4);
                              return (
                                <button
                                  key={`${item.task.activity_id}-${rIdx}`}
                                  onClick={() => {
                                    clearHoverTip();
                                    onOpenReq(item.task.req_id);
                                  }}
                                  onMouseEnter={(e) =>
                                    startHoverTip(e, {
                                      badge: item.isOther ? 'Other Role — SA Free' : 'SA Response',
                                      isOther: item.isOther,
                                      title: `${item.task.req_no} · ${item.task.task}`,
                                      subtitle: item.task.req_detail,
                                      lines: [
                                        {
                                          label: 'Owner',
                                          value: `${item.task.responsible_name || item.task.responsible_emp_code} (${item.task.resp_role})`,
                                        },
                                        { label: 'Status', value: `${item.task.status} (${item.task.amt || '—'})` },
                                        {
                                          label: 'Plan',
                                          value: `${item.startIso} ${item.startTimeLabel} → ${item.endIso} ${item.endTimeLabel}`,
                                        },
                                      ],
                                    })
                                  }
                                  onMouseLeave={clearHoverTip}
                                  style={{
                                    left: `${leftPx}px`,
                                    width: `${widthPx}px`,
                                    top: `${topPx}px`,
                                    height: `${ROW_H - 6}px`,
                                  }}
                                  className={`absolute z-[1] flex items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium shadow-xs transition hover:brightness-95 overflow-hidden whitespace-nowrap ${barCls} ${
                                    isOverdue && !item.isOther ? 'ring-2 ring-rose-400 ring-offset-1' : ''
                                  }`}
                                >
                                  <span className="truncate">
                                    {item.isOther
                                      ? `${item.task.task} (${item.task.responsible_name || item.task.resp_role})`
                                      : item.task.task}
                                  </span>
                                  {rIdx === runs.length - 1 && item.task.amt && widthPx > 95 && (
                                    <span
                                      className={`ml-auto shrink-0 rounded px-1 text-[10px] ${
                                        item.isOther ? 'bg-slate-200 text-slate-600' : 'bg-black/15'
                                      }`}
                                    >
                                      {item.task.amt}
                                    </span>
                                  )}
                                </button>
                              );
                            });
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )
      )}
      {/* 1-Second Delayed Hover Detail Popover */}
      {hoverTip && (
        <div
          style={{ left: `${hoverTip.x}px`, top: `${hoverTip.y}px` }}
          className="fixed z-50 w-72 pointer-events-none rounded-xl border border-slate-700 bg-slate-900/95 p-3 text-xs text-slate-100 shadow-2xl backdrop-blur"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                hoverTip.isOther
                  ? 'bg-slate-700 text-slate-200'
                  : 'bg-indigo-500/30 text-indigo-200'
              }`}
            >
              {hoverTip.badge}
            </span>
          </div>
          <div className="font-semibold text-white leading-snug">{hoverTip.title}</div>
          {hoverTip.subtitle && (
            <div className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">{hoverTip.subtitle}</div>
          )}
          <div className="mt-2 space-y-1 border-t border-slate-700/80 pt-2 text-[11px]">
            {hoverTip.lines.map((line) => (
              <div key={line.label} className="flex justify-between gap-2">
                <span className="text-slate-400 shrink-0">{line.label}:</span>
                <span className="font-mono text-right text-slate-100 truncate">{line.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

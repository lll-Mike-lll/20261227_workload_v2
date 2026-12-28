import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange, CheckCircle2, Clock, LayoutList, PauseCircle, Play, Search, Send } from 'lucide-react';
import { api } from '../api';
import type { ActivityRow, ActivityStatus, Employee, SaWorkload } from '../types';
import { KpiIndicator, SoftwareBadge, StatusBadge } from '../components/StatusBadge';
import { HourWindowMode, TaskTimeline, TimeframeMode } from '../components/TaskTimeline';

interface Props {
  refreshKey: number;
  activeEmployee: Employee | null;
  onOpenReq: (reqId: number) => void;
  onMutated: () => void;
}

export const SaTasksPage: React.FC<Props> = ({ refreshKey, activeEmployee, onOpenReq, onMutated }) => {
  const [workloads, setWorkloads] = useState<SaWorkload[]>([]);
  const [selectedSa, setSelectedSa] = useState<string>(
    activeEmployee?.role === 'SA' ? activeEmployee.emp_code : 'ALL'
  );
  const today = new Date().toISOString().slice(0, 10);
  const [viewMode, setViewMode] = useState<'list' | 'timeline'>('timeline');
  const [timeframe, setTimeframe] = useState<TimeframeMode>('monthly');
  const [focusDate, setFocusDate] = useState<string>(today);
  const [hourWindow, setHourWindow] = useState<HourWindowMode>('8-18');
  const [dayWidth, setDayWidth] = useState<number>(38);
  const [search, setSearch] = useState('');
  const [tasks, setTasks] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  // Sync with top persona switcher if user switches to an SA
  useEffect(() => {
    if (activeEmployee?.role === 'SA') {
      setSelectedSa(activeEmployee.emp_code);
    }
  }, [activeEmployee]);

  useEffect(() => {
    api.getSaWorkloads().then(setWorkloads);
  }, [refreshKey]);

  useEffect(() => {
    setLoading(true);
    api
      .getActivities({
        emp_code: selectedSa,
        status: 'ALL',
        assigned_only: 'true',
        active_req_only: 'true',
        sa_team_only: selectedSa === 'ALL' ? 'true' : undefined,
        include_req_other_tasks: selectedSa !== 'ALL' && viewMode === 'timeline' ? 'true' : undefined,
        search,
      })
      .then((res) => setTasks(res.items))
      .finally(() => setLoading(false));
  }, [refreshKey, selectedSa, viewMode, search]);

  const currentSaInfo = useMemo(
    () => workloads.find((w) => w.emp_code === selectedSa),
    [workloads, selectedSa]
  );

  const handleStatusChange = async (activityId: number, status: ActivityStatus) => {
    setUpdatingId(activityId);
    try {
      await api.updateActivity(activityId, { status });
      onMutated();
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* Compact SA Selector Bar */}
      <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <h2 className="text-xs font-semibold text-slate-800">Select SA Member</h2>
          {currentSaInfo && (
            <div className="text-[11px] whitespace-nowrap">
              <span className="text-slate-500">Rem: </span>
              <strong className="font-mono text-indigo-700">{currentSaInfo.remaining_hours}h</strong>
              <span className="mx-1.5 text-slate-300">|</span>
              <span className="text-slate-500">Free: </span>
              <strong className="font-mono text-slate-800">{currentSaInfo.projected_free_date}</strong>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <button
            onClick={() => setSelectedSa('ALL')}
            className={`shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition ${
              selectedSa === 'ALL'
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            All Team
          </button>

          {(['Team A', 'Team B'] as const).map((teamName) => {
            const members = workloads.filter((w) => w.team === teamName);
            if (members.length === 0) return null;
            const isTeamA = teamName === 'Team A';
            return (
              <div
                key={teamName}
                className="flex flex-wrap items-center gap-1.5 border-l border-slate-200 pl-3"
              >
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    isTeamA ? 'bg-indigo-50 text-indigo-700' : 'bg-sky-50 text-sky-700'
                  }`}
                >
                  {teamName}
                </span>
                {members.map((w) => {
                  const active = selectedSa === w.emp_code;
                  const openTasks = w.in_progress_tasks + w.waiting_tasks + w.pending_review_tasks;
                  return (
                    <button
                      key={w.emp_code}
                      onClick={() => setSelectedSa(w.emp_code)}
                      title={`${w.full_name} (${w.account_id} · ${w.team}) — ${openTasks} open tasks, ${w.remaining_hours}h`}
                      className={`shrink-0 flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                        active
                          ? isTeamA
                            ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                            : 'border-sky-600 bg-sky-600 text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-slate-50'
                      }`}
                    >
                      <span>{w.full_name}</span>
                      <span
                        className={`rounded-full px-1.5 py-0 text-[10px] font-bold ${
                          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {openTasks}·{w.remaining_hours}h
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* View Switcher & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0">
          <button
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              viewMode === 'list' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" />
            List
          </button>
          <button
            onClick={() => setViewMode('timeline')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              viewMode === 'timeline' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarRange className="h-3.5 w-3.5" />
            Timeline
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tasks or req no..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Tasks List or Timeline */}
      {viewMode === 'timeline' ? (
        <TaskTimeline
          tasks={tasks}
          groupBy={selectedSa === 'ALL' ? 'sa' : 'requirement'}
          selectedSa={selectedSa}
          today={today}
          loading={loading}
          timeframe={timeframe}
          onTimeframeChange={setTimeframe}
          focusDate={focusDate}
          onFocusDateChange={setFocusDate}
          hourWindow={hourWindow}
          onHourWindowChange={setHourWindow}
          dayWidth={dayWidth}
          onDayWidthChange={setDayWidth}
          onOpenReq={onOpenReq}
          onSelectSa={(empCode) => setSelectedSa(empCode)}
        />
      ) : loading ? (
        <div className="rounded-xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
          Loading tasks on-hand...
        </div>
      ) : (
        <div className="space-y-2.5">
          {tasks.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
            No tasks found in this view.
          </div>
        ) : (
          tasks.map((t) => {
            const isOverdue = t.status !== 'DONE' && t.status !== 'CANCELLED' && !!t.due_date && t.due_date < today;
            return (
              <div
                key={t.activity_id}
                className={`rounded-xl border bg-white p-4 shadow-sm transition flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  isOverdue ? 'border-rose-200 bg-rose-50/20' : 'border-slate-200 hover:border-indigo-200'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => onOpenReq(t.req_id)}
                      className="font-mono text-xs font-bold text-indigo-700 hover:underline"
                    >
                      {t.req_no}
                    </button>
                    {t.software && <SoftwareBadge software={t.software} />}
                    <StatusBadge status={t.status} />
                    <KpiIndicator
                      remaining={t.kpi_days_remaining}
                      elapsed={t.kpi_days_elapsed}
                      deadline={t.kpi_deadline}
                      status={t.kpi_status}
                    />
                    {isOverdue && (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                        OVERDUE
                      </span>
                    )}
                    <span className="text-[11px] text-slate-400">
                      Assignee: <strong className="text-slate-600">{t.responsible_name}</strong> ({t.responsible_account})
                    </span>
                  </div>

                  <div className="text-sm font-semibold text-slate-900">{t.task}</div>
                  <p className="text-xs text-slate-600 truncate" title={t.req_detail}>
                    {t.req_detail}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-slate-400" />
                      Effort: <strong className="text-slate-700">{t.amt || '—'}</strong>
                    </span>
                    <span>
                      Due: <strong className="font-mono text-slate-700">{t.due_date || '—'}</strong>
                    </span>
                    {t.approve_by_name && (
                      <span>
                        Approver: <strong className="text-slate-700">{t.approve_by_name}</strong>
                      </span>
                    )}
                    {t.act_date && (
                      <span className="text-emerald-700 font-medium">
                        Completed: {t.act_date} {t.act_time || ''}
                      </span>
                    )}
                  </div>
                </div>

                {/* Quick Workflow Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {t.status === 'WAITING' && (
                    <button
                      disabled={updatingId === t.activity_id}
                      onClick={() => handleStatusChange(t.activity_id, 'IN_PROGRESS')}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5" /> Start
                    </button>
                  )}
                  {(t.status === 'IN_PROGRESS' || t.status === 'WAITING') && (
                    <button
                      disabled={updatingId === t.activity_id}
                      onClick={() => handleStatusChange(t.activity_id, 'PENDING_REVIEW')}
                      className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" /> Review
                    </button>
                  )}
                  {t.status !== 'DONE' && t.status !== 'CANCELLED' && (
                    <button
                      disabled={updatingId === t.activity_id}
                      onClick={() => handleStatusChange(t.activity_id, 'DONE')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Done
                    </button>
                  )}
                  {t.status === 'IN_PROGRESS' && (
                    <button
                      disabled={updatingId === t.activity_id}
                      onClick={() => handleStatusChange(t.activity_id, 'ON_HOLD')}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                    >
                      <PauseCircle className="h-3.5 w-3.5" /> Hold
                    </button>
                  )}
                  {t.status === 'ON_HOLD' && (
                    <button
                      disabled={updatingId === t.activity_id}
                      onClick={() => handleStatusChange(t.activity_id, 'IN_PROGRESS')}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Play className="h-3.5 w-3.5" /> Resume
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        </div>
      )}
    </div>
  );
};

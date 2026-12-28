import React, { useEffect, useState } from 'react';
import { Calendar, Clock, FolderKanban, ListChecks, Users } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';

interface Props {
  refreshKey: number;
}

type P1Data = Awaited<ReturnType<typeof api.getP1Summary>>;

export const P1Page: React.FC<Props> = ({ refreshKey }) => {
  const [data, setData] = useState<P1Data | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getP1Summary()
      .then(setData)
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading || !data) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading p1 metrics...</div>;
  }

  const {
    activeSaCount,
    totalRequirements,
    assignedOpenReqs,
    unassignedReqs,
    excludedDoneReqs,
    totalTasks,
    doneTasks,
    remainingTasks,
    avgTasksPerReq,
    dueDateByMonth,
    timeMetrics,
    perActiveSa,
  } = data;

  return (
    <div className="space-y-8">
      {/* Row 1: Overall Open Totals (Excluding Done Reqs) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Open Requirements Totals (Excluding Done)
          </div>
          <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            Excluded {excludedDoneReqs} done reqs
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: Count open requirements */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Open Requirements
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <FolderKanban className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4 text-4xl font-bold text-slate-900">
              {totalRequirements.toLocaleString()}
            </div>
            <div className="mt-2 text-xs text-slate-500">
              <span className="font-semibold text-blue-600">{assignedOpenReqs}</span> assigned ·{' '}
              <span className="font-semibold text-amber-600">{unassignedReqs}</span> backlog
            </div>
          </div>

          {/* Card 2: Sum of tasks of open requirements */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Tasks (Open Req)
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <ListChecks className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4 text-4xl font-bold text-slate-900">
              {totalTasks.toLocaleString()}
            </div>
            <div className="mt-2 space-y-0.5 text-xs text-slate-500">
              <div>
                <span className="font-semibold text-slate-700">{remainingTasks.toLocaleString()}</span> remaining ·{' '}
                <span className="font-semibold text-emerald-600">{doneTasks.toLocaleString()}</span> done · avg{' '}
                <span className="font-semibold text-slate-700">{avgTasksPerReq}</span>/req
              </div>
              <div>
                Avg effort / req:{' '}
                <span className="font-semibold text-sky-700">{timeMetrics.avgEffortHoursPerReq} hrs</span> (~
                {timeMetrics.avgEffortWorkdaysPerReq} workdays)
              </div>
            </div>
          </div>

          {/* Card 3: Total time from start to done of open requirements */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Time (Start → Done)
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Clock className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-4xl font-bold text-slate-900">
                {timeMetrics.allReqsSpanCalendarDays.toLocaleString()}
              </span>
              <span className="text-sm font-medium text-slate-500">days</span>
            </div>
            <div className="mt-2 space-y-0.5 text-xs text-slate-500">
              <div>
                Avg span:{' '}
                <span className="font-semibold text-slate-700">{timeMetrics.avgDaysPerReq} days</span> / req
              </div>
              <div>
                Remaining effort:{' '}
                <span className="font-semibold text-indigo-700">
                  {timeMetrics.remainingEffortHours.toLocaleString()} hrs
                </span>{' '}
                (~{timeMetrics.remainingEffortWorkdays.toLocaleString()} workdays)
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Row 2: Balanced per Active SA (Excluding Done Reqs) */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-700">
          <Users className="h-4 w-4" />
          Balanced per Active SA ({activeSaCount} Active SAs · Excluding Done)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1B: Open Requirements per Active SA */}
          <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/30 p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                Open Requirements / SA
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                <FolderKanban className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-4xl font-bold text-slate-900">
                {perActiveSa.requirementsPerSa.toLocaleString()}
              </span>
              <span className="text-sm font-medium text-slate-500">reqs / SA</span>
            </div>
            <div className="mt-2 text-xs text-slate-600">
              <span className="font-semibold text-blue-700">{perActiveSa.assignedPerSa}</span> assigned ·{' '}
              <span className="font-semibold text-amber-700">{perActiveSa.unassignedPerSa}</span> backlog per SA
            </div>
          </div>

          {/* Card 2B: Tasks per Active SA */}
          <div className="rounded-2xl border border-sky-200/80 bg-sky-50/30 p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-sky-700">
                Total Tasks / SA
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                <ListChecks className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-4xl font-bold text-slate-900">
                {perActiveSa.tasksPerSa.toLocaleString()}
              </span>
              <span className="text-sm font-medium text-slate-500">tasks / SA</span>
            </div>
            <div className="mt-2 space-y-0.5 text-xs text-slate-600">
              <div>
                <span className="font-semibold text-slate-800">{perActiveSa.remainingTasksPerSa}</span> remaining ·{' '}
                <span className="font-semibold text-emerald-700">{perActiveSa.doneTasksPerSa}</span> done per SA
              </div>
              <div>
                Avg effort / req:{' '}
                <span className="font-semibold text-sky-700">{timeMetrics.avgEffortHoursPerReq} hrs</span> (rem:{' '}
                {timeMetrics.avgRemainingEffortHoursPerReq} hrs/req)
              </div>
            </div>
          </div>

          {/* Card 3B: Balanced Time (Start -> Done) per Active SA */}
          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/30 p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Time (Start → Done) / SA
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Clock className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-4xl font-bold text-slate-900">
                {perActiveSa.spanCalendarDaysPerSa.toLocaleString()}
              </span>
              <span className="text-sm font-medium text-slate-500">days / SA</span>
            </div>
            <div className="mt-2 space-y-0.5 text-xs text-slate-600">
              <div>
                Remaining effort:{' '}
                <span className="font-semibold text-indigo-700">
                  {perActiveSa.remainingEffortHoursPerSa.toLocaleString()} hrs / SA
                </span>
              </div>
              <div>
                Est. workload:{' '}
                <span className="font-semibold text-slate-800">
                  ~{perActiveSa.remainingWorkdaysPerSa.toLocaleString()} workdays
                </span>{' '}
                (~{perActiveSa.remainingMonthsPerSa} mo / SA)
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Row 3: Count of Open Requirements Due Date by Month */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Requirements Due Date by Month (Excluding Done)
              </h3>
              <p className="text-xs text-slate-500">
                Count of open requirements due in each month, split by Assigned vs. Backlog
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Total Open: <strong className="text-slate-900">{totalRequirements.toLocaleString()}</strong> reqs
          </span>
        </div>

        {dueDateByMonth.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">No open requirements with due dates.</div>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dueDateByMonth} margin={{ top: 24, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
                  formatter={(value: number, name: string) => [`${value} reqs`, name]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="assigned" name="Assigned (On-Hand)" stackId="a" fill="#4f46e5" maxBarSize={56} />
                <Bar
                  dataKey="backlog"
                  name="Unassigned Backlog"
                  stackId="a"
                  fill="#f59e0b"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={56}
                >
                  <LabelList
                    dataKey="total"
                    position="top"
                    content={(props) => {
                      const x = Number(props.x || 0);
                      const y = Number(props.y || 0);
                      const width = Number(props.width || 0);
                      const value = props.value;
                      if (value === undefined || value === null) return null;
                      return (
                        <text
                          x={x + width / 2}
                          y={y - 6}
                          textAnchor="middle"
                          fill="#1e293b"
                          fontSize={12}
                          fontWeight={700}
                        >
                          {value}
                        </text>
                      );
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
};

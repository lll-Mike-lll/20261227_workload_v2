import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  Inbox,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import type { OverviewData } from '../types';
import { KpiIndicator, SoftwareBadge } from '../components/StatusBadge';

interface Props {
  refreshKey: number;
  onOpenReq: (reqId: number) => void;
  onNavigate: (tab: 'overview' | 'requirements' | 'sa-tasks' | 'draft-assign' | 'templates') => void;
}

const SW_COLORS = ['#0284c7', '#10b981', '#f97316', '#8b5cf6'];

export const OverviewPage: React.FC<Props> = ({ refreshKey, onOpenReq, onNavigate }) => {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getOverview()
      .then(setData)
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading || !data) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading overview metrics...</div>;
  }

  const { kpis, statusBreakdown, softwareBreakdown, monthlyTrend, saWorkloads, upcomingDeadlines } = data;

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Requirements</span>
            <FolderKanban className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{kpis.totalReqs}</div>
          <div className="mt-1 text-[11px] text-slate-500">
            Active SA Team: {kpis.activeSaCount} members
          </div>
        </div>

        <button
          onClick={() => onNavigate('draft-assign')}
          className="text-left rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-sm hover:border-amber-300 transition"
        >
          <div className="flex items-center justify-between text-xs font-medium text-amber-800">
            <span>Unassigned Backlog</span>
            <Inbox className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-900">{kpis.unassignedCount}</div>
          <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-700">
            Simulate & forecast <ArrowRight className="h-3 w-3" />
          </div>
        </button>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>In Progress / Assigned</span>
            <Clock className="h-4 w-4 text-blue-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {kpis.inProgressCount + kpis.waitingAssignedCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {kpis.inProgressCount} active · {kpis.waitingAssignedCount} queued
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">{kpis.doneCount}</div>
          <div className="mt-1 text-[11px] text-slate-500">
            {kpis.totalReqs > 0 ? Math.round((kpis.doneCount / kpis.totalReqs) * 100) : 0}% completion rate
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Overdue / Avg Load</span>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className={`text-2xl font-bold ${kpis.overdueCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
              {kpis.overdueCount}
            </span>
            <span className="text-xs font-medium text-slate-500">overdue</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Avg SA Utilization: <strong>{kpis.avgUtilization}%</strong>
          </div>
        </div>
      </div>

      {/* 30-Day Team KPI Watch Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 font-bold text-sm">
            30d
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Team KPI Watch — 30 Days (Collect Req. Start → 1st User Test Sent)
            </div>
            <div className="text-xs text-slate-500">
              Clock starts when SA starts <strong>Collect Req.</strong> and stops on <strong>1st User Test</strong> ·
              Hit Rate: <strong className="text-emerald-700">{kpis.kpiDoneMetPct}%</strong> · Not Started:{' '}
              <strong>{kpis.kpiNotStartedCount}</strong>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700">
            Missed: {kpis.kpiBreachedCount}
          </span>
          <span className="rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-1.5 font-semibold text-rose-600">
            ≤5d Left: {kpis.kpiCriticalCount}
          </span>
          <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 font-semibold text-amber-800">
            6–12d Left: {kpis.kpiWarningCount}
          </span>
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700">
            &gt;12d Left: {kpis.kpiOnTrackCount}
          </span>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* SA Remaining Workload Hours */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">SA Team On-Hand Workload (Remaining Hours)</h3>
              <p className="text-xs text-slate-500">Open tasks across Team A & Team B</p>
            </div>
            <button
              onClick={() => onNavigate('sa-tasks')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              View SA Tasks →
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={saWorkloads} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="full_name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit="h" />
                <Tooltip
                  formatter={(value: number) => [`${value} hrs`, 'Remaining Effort']}
                  contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
                />
                <Bar dataKey="remaining_hours" radius={[6, 6, 0, 0]} maxBarSize={42}>
                  {saWorkloads.map((entry) => (
                    <Cell key={entry.emp_code} fill={entry.team === 'Team A' ? '#4f46e5' : '#0ea5e9'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex items-center justify-end gap-4 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" /> Team A
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> Team B
            </span>
          </div>
        </div>

        {/* Status & Software Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Requirement Status Mix</h3>
            <p className="text-xs text-slate-500 mb-2">Current portfolio breakdown</p>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusBreakdown.filter((s) => s.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={44}
                    outerRadius={68}
                    paddingAngle={2}
                  >
                    {statusBreakdown
                      .filter((s) => s.value > 0)
                      .map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 mt-2">
            <div className="text-xs font-semibold text-slate-700 mb-2">By Software</div>
            <div className="grid grid-cols-2 gap-2">
              {softwareBreakdown.map((sw, i) => (
                <div
                  key={sw.name}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                >
                  <span className="flex items-center gap-1.5 font-medium text-slate-700">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: SW_COLORS[i % SW_COLORS.length] }}
                    />
                    {sw.name}
                  </span>
                  <span className="font-bold text-slate-900">{sw.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: SA Capacity Table + Upcoming Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* SA Capacity Table */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">SA Resource Capacity Overview</h3>
            </div>
            <span className="text-xs text-slate-500">Based on 9h/day (08:00–12:00, 13:00–18:00) · 22 workdays/mo</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">SA Member</th>
                  <th className="px-3 py-2.5 font-semibold">Team</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Active Reqs</th>
                  <th className="px-3 py-2.5 font-semibold text-right">In Prog / Wait</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Rem. Hours</th>
                  <th className="px-3 py-2.5 font-semibold">Load</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Est. Free Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {saWorkloads.map((sa) => (
                  <tr key={sa.emp_code} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{sa.full_name}</div>
                      <div className="text-[11px] font-mono text-slate-400">{sa.account_id}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          sa.team === 'Team A'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {sa.team}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-800">{sa.active_reqs}</td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      <span className="font-medium text-blue-600">{sa.in_progress_tasks}</span> /{' '}
                      <span>{sa.waiting_tasks}</span>
                      {sa.overdue_tasks > 0 && (
                        <span className="ml-1.5 rounded bg-rose-100 px-1 py-0.5 text-[10px] font-bold text-rose-700">
                          {sa.overdue_tasks} late
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-800">
                      {sa.remaining_hours}h
                    </td>
                    <td className="px-3 py-2.5 w-28">
                      <div className="flex items-center gap-1.5">
                        <div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              sa.utilization_pct > 100
                                ? 'bg-rose-500'
                                : sa.utilization_pct > 75
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, sa.utilization_pct)}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-slate-600 w-8 text-right">
                          {sa.utilization_pct}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-700">
                      {sa.projected_free_date}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Upcoming Deadlines & 30d KPI Watch */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">30-Day KPI Watch (Most Urgent)</h3>
            <button
              onClick={() => onNavigate('requirements')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              All Reqs →
            </button>
          </div>
          <div className="divide-y divide-slate-100 flex-1 overflow-y-auto max-h-[360px]">
            {upcomingDeadlines.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">All requirements completed!</div>
            ) : (
              upcomingDeadlines.map((item) => (
                <button
                  key={item.req_id}
                  onClick={() => onOpenReq(item.req_id)}
                  className="w-full text-left px-4 py-3 hover:bg-slate-50 transition flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-700">{item.req_no}</span>
                      <SoftwareBadge software={item.software} />
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-700">{item.detail}</p>
                    <div className="mt-1 text-[11px] text-slate-500">
                      SA: <span className="font-medium text-slate-700">{item.assigned_sa_name || 'Unassigned'}</span> ·{' '}
                      {item.progress_pct}% done
                    </div>
                  </div>
                  <div className="shrink-0 text-right space-y-1">
                    <KpiIndicator
                      remaining={item.kpi_days_remaining}
                      elapsed={item.kpi_days_elapsed}
                      deadline={item.kpi_deadline}
                      status={item.kpi_status}
                    />
                    <div className="font-mono text-[10px] text-slate-400">
                      KPI by {item.kpi_deadline}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Monthly Volume Trend (especially helpful at 500+ scale) */}
      {monthlyTrend.length > 1 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">Monthly Requirement Intake vs. Completed</h3>
          <p className="text-xs text-slate-500 mb-3">Annual volume tracking across the year</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrend} margin={{ top: 5, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="created" name="Created" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Bar dataKey="done" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};

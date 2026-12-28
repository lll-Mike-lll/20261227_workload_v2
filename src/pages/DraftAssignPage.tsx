import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  PlayCircle,
  RotateCcw,
  Sliders,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import type { Employee, SimulationResult } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { SelectDropdown } from '../components/SelectDropdown';

interface Props {
  refreshKey: number;
  employees: Employee[];
  onCommitted: () => void;
  onOpenReq: (reqId: number) => void;
}

export const DraftAssignPage: React.FC<Props> = ({ refreshKey, employees, onCommitted, onOpenReq }) => {
  const saEmployees = useMemo(() => employees.filter((e) => e.role === 'SA'), [employees]);

  const [strategy, setStrategy] = useState<'balanced' | 'due_date' | 'fifo'>('balanced');
  const [hoursPerDay, setHoursPerDay] = useState(9);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [extraHypothetical, setExtraHypothetical] = useState(0);
  const [includedSas, setIncludedSas] = useState<string[]>([]);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [sim, setSim] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [commitBanner, setCommitBanner] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'ON_HAND' | 'BACKLOG'>('ALL');
  const [expandedReqNo, setExpandedReqNo] = useState<string | null>(null);

  useEffect(() => {
    if (saEmployees.length > 0 && includedSas.length === 0) {
      setIncludedSas(saEmployees.map((e) => e.emp_code));
    }
  }, [saEmployees]);

  const runSimulation = async (
    overrideMap: Record<string, string> = overrides,
    saCodes: string[] = includedSas
  ) => {
    setLoading(true);
    try {
      const res = await api.simulateDraftAssign({
        strategy,
        hoursPerDay,
        startDate,
        includedSaCodes: saCodes.length > 0 ? saCodes : undefined,
        extraHypotheticalReqs: extraHypothetical,
        overrides: overrideMap,
      });
      setSim(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (saEmployees.length === 0) return;
    const timer = setTimeout(() => {
      runSimulation(overrides, includedSas);
    }, 120);
    return () => clearTimeout(timer);
  }, [refreshKey, strategy, hoursPerDay, startDate, extraHypothetical, includedSas, overrides, saEmployees.length]);

  const toggleSa = (empCode: string) => {
    setIncludedSas((prev) => {
      if (prev.includes(empCode)) {
        if (prev.length <= 1) return prev; // Keep at least 1 SA
        return prev.filter((c) => c !== empCode);
      }
      return [...prev, empCode];
    });
  };

  const handleOverride = (reqNo: string, empCode: string) => {
    setOverrides((prev) => ({ ...prev, [reqNo]: empCode }));
  };

  const handleCommit = async () => {
    if (!sim) return;
    // Commit all real backlog assignments plus any on-hand requirements explicitly overridden
    const realItems = sim.assignments
      .filter((a) => !a.is_hypothetical && a.req_id !== null && (a.source === 'BACKLOG' || a.is_overridden))
      .map((a) => ({ req_id: a.req_id, assigned_sa: a.assigned_sa, start_date: a.start_date }));

    if (realItems.length === 0) return;
    setCommitting(true);
    setCommitBanner('');
    try {
      const res = await api.commitDraftAssign(realItems);
      setOverrides({});
      setCommitBanner(`Successfully committed ${res.committed} requirement assignments to the live SQLite database!`);
      onCommitted();
    } finally {
      setCommitting(false);
    }
  };

  const maxTimelineHours = useMemo(() => {
    if (!sim) return 1;
    return Math.max(1, ...sim.saTimeline.map((s) => s.total_hours));
  }, [sim]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-700 via-indigo-600 to-sky-600 p-5 text-white shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5" /> Predictive Capacity & Draft Assignment Sandbox
            </div>
            <h2 className="mt-2 text-xl font-bold">
              Mock Auto-Assign Scenario & Backlog Clear Forecast
            </h2>
            <p className="mt-1 text-xs text-indigo-100 max-w-2xl">
              Simulate auto-assigning all unassigned backlog requirements (plus optional what-if future intake) across
              available SAs until the backlog is cleared. Nothing is saved until you click Commit.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setOverrides({});
                setExtraHypothetical(0);
                setHoursPerDay(9);
                setStrategy('balanced');
                setIncludedSas(saEmployees.map((e) => e.emp_code));
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/25"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Scenario
            </button>
            <button
              disabled={committing || !sim || sim.summary.backlogCount === 0}
              onClick={handleCommit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 shadow hover:bg-emerald-300 disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4" />
              {committing
                ? 'Committing...'
                : `Commit ${sim?.summary.backlogCount || 0} Backlog Assignments`}
            </button>
          </div>
        </div>
      </div>

      {commitBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 flex items-center justify-between">
          <span>{commitBanner}</span>
          <button onClick={() => setCommitBanner('')} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Simulation Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Sliders className="h-4 w-4 text-indigo-600" />
          Scenario Parameters
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Assignment Strategy</label>
            <SelectDropdown
              wrapperClassName="w-full"
              value={strategy}
              onChange={(e) => setStrategy(e.target.value as 'balanced' | 'due_date' | 'fifo')}
            >
              <option value="balanced">Balanced Load + Due Date (Recommended)</option>
              <option value="due_date">Earliest Due Date First (EDF)</option>
              <option value="fifo">FIFO (Creation Order)</option>
            </SelectDropdown>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Simulation Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              SA Working Hours / Day: <strong className="text-indigo-700">{hoursPerDay}h</strong>
            </label>
            <input
              type="range"
              min={4}
              max={11}
              step={1}
              value={hoursPerDay}
              onChange={(e) => setHoursPerDay(Number(e.target.value))}
              className="w-full accent-indigo-600 mt-1.5"
            />
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>4h (Part)</span>
              <span>9h (8-12, 13-18)</span>
              <span>11h (OT)</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              What-If Future Intake: <strong className="text-indigo-700">+{extraHypothetical} reqs</strong>
            </label>
            <input
              type="range"
              min={0}
              max={500}
              step={25}
              value={extraHypothetical}
              onChange={(e) => setExtraHypothetical(Number(e.target.value))}
              className="w-full accent-indigo-600 mt-1.5"
            />
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>Backlog only</span>
              <span>+250</span>
              <span>+500/yr</span>
            </div>
          </div>
        </div>

        {/* Available SA toggles */}
        <div className="border-t border-slate-100 pt-3">
          <div className="text-xs font-semibold text-slate-600 mb-2">
            Available SA Resources ({includedSas.length}/{saEmployees.length} active in scenario):
          </div>
          <div className="flex flex-wrap gap-2">
            {saEmployees.map((sa) => {
              const checked = includedSas.includes(sa.emp_code);
              return (
                <button
                  key={sa.emp_code}
                  type="button"
                  onClick={() => toggleSa(sa.emp_code)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    checked
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                      : 'border-slate-200 bg-slate-50 text-slate-400 line-through'
                  }`}
                >
                  {sa.full_name} ({sa.account_id} · {sa.team})
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Forecast KPIs */}
      {sim && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-indigo-800">
                <span>Predicted Backlog Clear Date</span>
                <CalendarCheck className="h-4 w-4 text-indigo-600" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-indigo-950">
                {sim.summary.predictedClearDate}
              </div>
              <div className="mt-1 text-xs text-indigo-700">
                <strong>{sim.summary.totalWorkdaysToClear}</strong> working days (~
                {Math.round((sim.summary.totalWorkdaysToClear / 22) * 10) / 10} months)
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Simulated Queue & Open Tasks</span>
                <Clock className="h-4 w-4 text-sky-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {sim.summary.totalSimulatedReqs} <span className="text-sm font-normal text-slate-500">reqs</span>
                <span className="ml-2 text-sm font-semibold text-indigo-600">
                  ({sim.summary.totalOpenTasks.toLocaleString()} tasks)
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                <strong>{sim.summary.onHandCount}</strong> on-hand + <strong>{sim.summary.backlogCount}</strong> backlog
                {sim.summary.hypotheticalCount > 0 ? ` + ${sim.summary.hypotheticalCount} sim` : ''} ·{' '}
                <strong>{sim.summary.totalAllTaskHours.toLocaleString()}h</strong> total ({sim.summary.totalSaHours.toLocaleString()}h SA)
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Delivery SLA Forecast</span>
                <AlertTriangle className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="text-lg font-bold text-emerald-600">{sim.summary.onTimeCount} On Time</span>
                <span className="text-sm font-semibold text-amber-600">{sim.summary.atRiskCount} Risk</span>
                <span className="text-sm font-semibold text-rose-600">{sim.summary.lateCount} Late</span>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Comparing predicted finish vs. target due date
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Team Predictive Throughput</span>
                <TrendingDown className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {sim.summary.annualizedCapacityReqs}{' '}
                <span className="text-sm font-normal text-slate-500">reqs/yr</span>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                ~<strong>{sim.summary.throughputReqsPerMonth}</strong> reqs/mo with {sim.summary.activeSaCount} SAs
              </div>
            </div>
          </div>

          {/* Charts: Burndown + SA Swimlane Timeline */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Backlog Burndown */}
            <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900">Backlog Burndown Forecast</h3>
              <p className="text-xs text-slate-500 mb-3">Remaining backlog requirements over time until cleared</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={sim.burndown} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="burnGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip
                      contentStyle={{ borderRadius: 10, fontSize: 12 }}
                      labelFormatter={(label, payload) => payload?.[0]?.payload?.date || label}
                    />
                    <Area
                      type="monotone"
                      dataKey="remaining"
                      name="Remaining Backlog"
                      stroke="#4f46e5"
                      strokeWidth={2.5}
                      fill="url(#burnGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* SA Swimlane Capacity Forecast */}
            <div className="lg:col-span-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">SA Resource Timeline (Existing + Draft Load)</h3>
                  <p className="text-xs text-slate-500">Projected completion date per SA after clearing backlog</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-slate-400" /> Existing Load
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" /> Draft Assigned
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                {sim.saTimeline.map((row) => {
                  const existPct = (row.existing_hours / maxTimelineHours) * 100;
                  const draftPct = (row.draft_hours / maxTimelineHours) * 100;
                  return (
                    <div key={row.emp_code} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="font-medium text-slate-800">
                          {row.full_name}{' '}
                          <span className="font-mono text-[11px] text-slate-400">
                            ({row.account_id} · {row.team})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          <span className="font-medium text-slate-700">{row.existing_req_count} on-hand</span> +{' '}
                          <span className="font-semibold text-indigo-700">{row.draft_req_count} backlog</span> ·{' '}
                          {row.total_hours}h SA · Finishes{' '}
                          <strong className="font-mono text-slate-900">{row.final_finish_date}</strong>
                        </div>
                      </div>
                      <div className="h-5 w-full rounded-md bg-slate-100 overflow-hidden flex">
                        {row.existing_hours > 0 && (
                          <div
                            style={{ width: `${existPct}%` }}
                            title={`Existing on-hand: ${row.existing_hours}h (free ${row.existing_free_date})`}
                            className="h-full bg-slate-400 flex items-center justify-center text-[10px] font-semibold text-white overflow-hidden"
                          >
                            {existPct > 12 ? `${row.existing_hours}h` : ''}
                          </div>
                        )}
                        {row.draft_hours > 0 && (
                          <div
                            style={{ width: `${draftPct}%` }}
                            title={`Draft assigned: ${row.draft_hours}h (${row.draft_req_count} reqs)`}
                            className="h-full bg-indigo-500 flex items-center justify-center text-[10px] font-semibold text-white overflow-hidden border-l border-white/40"
                          >
                            {draftPct > 12 ? `+${row.draft_hours}h` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Interactive Draft Assignment Table (On-Hand + Backlog with Expandable Tasks) */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Draft Assignment & On-Hand Schedule ({sim.assignments.length} reqs ·{' '}
                  {sim.summary.totalOpenTasks.toLocaleString()} open tasks)
                </h3>
                <p className="text-xs text-slate-500">
                  Includes on-hand/in-progress requirements and backlog. Click any row to expand all scheduled tasks.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                  {(
                    [
                      { id: 'ALL', label: `All (${sim.assignments.length})` },
                      { id: 'ON_HAND', label: `On-Hand (${sim.summary.onHandCount})` },
                      { id: 'BACKLOG', label: `Backlog (${sim.summary.backlogCount + sim.summary.hypotheticalCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setSourceFilter(f.id)}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${
                        sourceFilter === f.id ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                {Object.keys(overrides).length > 0 && (
                  <button
                    onClick={() => setOverrides({})}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    Clear {Object.keys(overrides).length} Override(s)
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <div className="py-10 text-center text-sm text-slate-500">Simulating schedule...</div>
            ) : sim.assignments.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                <PlayCircle className="mx-auto h-8 w-8 text-emerald-500 mb-2" />
                All on-hand and backlog requirements are completely clear!
              </div>
            ) : (
              (() => {
                const visibleList = sim.assignments.filter((a) => {
                  if (sourceFilter === 'ON_HAND') return a.source === 'ON_HAND';
                  if (sourceFilter === 'BACKLOG') return a.source === 'BACKLOG' || a.source === 'HYPOTHETICAL';
                  return true;
                });
                return (
                  <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-50 text-slate-600 border-b border-slate-200 z-10">
                        <tr>
                          <th className="px-3 py-2.5 w-8"></th>
                          <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Req No.</th>
                          <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Type</th>
                          <th className="px-3 py-2.5 font-semibold">Detail</th>
                          <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Assigned / Proposed SA</th>
                          <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Open Tasks</th>
                          <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">SA / Total</th>
                          <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Est. Start</th>
                          <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Predicted Done</th>
                          <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Target Due</th>
                          <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Forecast</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleList.slice(0, 150).map((a) => {
                          const isExpanded = expandedReqNo === a.req_no;
                          return (
                            <React.Fragment key={a.req_no}>
                              <tr
                                className={`hover:bg-slate-50/80 ${
                                  a.source === 'ON_HAND'
                                    ? 'bg-sky-50/20'
                                    : a.is_hypothetical
                                      ? 'bg-indigo-50/20'
                                      : ''
                                }`}
                              >
                                <td className="px-3 py-2">
                                  <button
                                    onClick={() => setExpandedReqNo(isExpanded ? null : a.req_no)}
                                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                                    title="Expand all scheduled tasks"
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="h-4 w-4" />
                                    ) : (
                                      <ChevronRight className="h-4 w-4" />
                                    )}
                                  </button>
                                </td>
                                <td className="px-3 py-2 font-mono font-bold whitespace-nowrap">
                                  {a.req_id ? (
                                    <button
                                      onClick={() => onOpenReq(a.req_id!)}
                                      className="text-indigo-700 hover:underline"
                                    >
                                      {a.req_no}
                                    </button>
                                  ) : (
                                    <span className="text-slate-500">{a.req_no}</span>
                                  )}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {a.source === 'ON_HAND' ? (
                                    <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                                      On-Hand
                                    </span>
                                  ) : a.source === 'HYPOTHETICAL' ? (
                                    <span className="rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                                      What-If
                                    </span>
                                  ) : (
                                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                      Backlog
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 max-w-xs truncate text-slate-700" title={a.detail}>
                                  {a.detail}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  <SelectDropdown
                                    compact
                                    value={a.assigned_sa}
                                    onChange={(e) => handleOverride(a.req_no, e.target.value)}
                                    className={
                                      a.is_overridden
                                        ? 'border-indigo-400 bg-indigo-50 font-semibold text-indigo-800'
                                        : 'border-slate-200 text-slate-800'
                                    }
                                  >
                                    {saEmployees
                                      .filter((s) => includedSas.includes(s.emp_code))
                                      .map((sa) => (
                                        <option key={sa.emp_code} value={sa.emp_code}>
                                          {sa.full_name} ({sa.account_id})
                                        </option>
                                      ))}
                                  </SelectDropdown>
                                </td>
                                <td className="px-3 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                                  <button
                                    onClick={() => setExpandedReqNo(isExpanded ? null : a.req_no)}
                                    className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-indigo-700 hover:bg-indigo-100"
                                  >
                                    {a.remaining_task_count}/{a.total_task_count}
                                  </button>
                                </td>
                                <td className="px-3 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                                  <strong>{a.sa_hours}h</strong> / {a.total_hours}h
                                </td>
                                <td className="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">{a.start_date}</td>
                                <td className="px-3 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">
                                  {a.predicted_finish_date}
                                </td>
                                <td className="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">
                                  {a.due_date || '—'}
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap">
                                  <StatusBadge status={a.status_flag} />
                                </td>
                              </tr>
                              {isExpanded && (
                                <tr className="bg-slate-50/90">
                                  <td colSpan={11} className="px-8 py-3">
                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                                      Simulated Remaining Tasks for {a.req_no} ({a.tasks.length} open tasks)
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                      {a.tasks.map((t, idx) => (
                                        <div
                                          key={`${a.req_no}-${idx}`}
                                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px]"
                                        >
                                          <div className="min-w-0">
                                            <div className="font-semibold text-slate-800 truncate">
                                              {idx + 1}. {t.task}
                                            </div>
                                            <div className="text-[10px] text-slate-500">
                                              {t.resp_role} · {t.amt} ({t.hours}h)
                                            </div>
                                          </div>
                                          <div className="text-right shrink-0 space-y-0.5">
                                            <StatusBadge status={t.status} />
                                            <div className="font-mono text-[10px] text-slate-500">
                                              {t.start_date} → {t.finish_date}
                                            </div>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                    {visibleList.length > 150 && (
                      <div className="bg-slate-50 px-4 py-2.5 text-center text-xs text-slate-500 border-t border-slate-200">
                        Showing first 150 of {visibleList.length} simulated requirements (all {sim.assignments.length}{' '}
                        reqs & {sim.summary.totalOpenTasks.toLocaleString()} open tasks are included in the forecast).
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </div>
        </>
      )}
    </div>
  );
};

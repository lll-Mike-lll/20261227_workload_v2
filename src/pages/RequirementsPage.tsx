import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ListTodo, Plus, RotateCcw, Search, X, Zap } from 'lucide-react';
import { api } from '../api';
import type { Employee, RequirementRow } from '../types';
import { KpiIndicator, SoftwareBadge, StatusBadge } from '../components/StatusBadge';
import { SelectDropdown } from '../components/SelectDropdown';

interface Props {
  refreshKey: number;
  employees: Employee[];
  onOpenCreate: () => void;
  onOpenReq: (reqId: number) => void;
  onMutated: () => void;
}

export const RequirementsPage: React.FC<Props> = ({
  refreshKey,
  employees,
  onOpenCreate,
  onOpenReq,
  onMutated,
}) => {
  const [items, setItems] = useState<RequirementRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [software, setSoftware] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [kpiFilter, setKpiFilter] = useState('ALL');
  const [assignedSa, setAssignedSa] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [assigningId, setAssigningId] = useState<number | null>(null);

  const saList = useMemo(() => employees.filter((e) => e.role === 'SA'), [employees]);

  const fetchReqs = async () => {
    setLoading(true);
    try {
      const data = await api.getRequirements({
        search,
        software,
        status,
        kpi: kpiFilter,
        assigned_sa: assignedSa,
        page,
        limit: 10,
      });
      setItems(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReqs();
  }, [refreshKey, search, software, status, kpiFilter, assignedSa, page]);

  const handleManualAssign = async (reqId: number, empCode: string) => {
    setAssigningId(reqId);
    try {
      await api.updateRequirement(reqId, { assigned_sa: empCode || null });
      onMutated();
    } finally {
      setAssigningId(null);
    }
  };

  const handleAutoAssign = async (reqId: number) => {
    setAssigningId(reqId);
    try {
      await api.autoAssignRequirement(reqId);
      onMutated();
    } finally {
      setAssigningId(null);
    }
  };

  const hasActiveFilters =
    search.trim() !== '' ||
    status !== 'ALL' ||
    software !== 'ALL' ||
    kpiFilter !== 'ALL' ||
    assignedSa !== 'ALL';

  const handleClearFilters = () => {
    setSearch('');
    setStatus('ALL');
    setSoftware('ALL');
    setKpiFilter('ALL');
    setAssignedSa('ALL');
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search AR-26-xxxx, detail, SA..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-8 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                title="Clear search"
                className="absolute right-2 top-2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="relative">
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="appearance-none rounded-lg border border-slate-300 bg-white pl-3 pr-8 py-2 text-xs font-medium text-slate-700 hover:border-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="open">Open</option>
              <option value="assigned">Assigned</option>
              <option value="in-progress">In-Progress</option>
              <option value="done">Done</option>
              <option value="cancel">Cancel</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          </div>

          <div className="relative">
            <select
              value={software}
              onChange={(e) => {
                setSoftware(e.target.value);
                setPage(1);
              }}
              className="appearance-none rounded-lg border border-slate-300 bg-white pl-3 pr-8 py-2 text-xs font-medium text-slate-700 hover:border-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 cursor-pointer"
            >
              <option value="ALL">All Software</option>
              <option value="D365">D365</option>
              <option value="EXCEL">EXCEL</option>
              <option value="AX4.0">AX4.0</option>
              <option value="OTHERS">OTHERS</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          </div>

          <div className="relative">
            <select
              value={kpiFilter}
              onChange={(e) => {
                setKpiFilter(e.target.value);
                setPage(1);
              }}
              className="appearance-none rounded-lg border border-slate-300 bg-white pl-3 pr-8 py-2 text-xs font-medium text-slate-700 hover:border-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 cursor-pointer"
            >
              <option value="ALL">All 30d KPI</option>
              <option value="AT_RISK">KPI Watch (≤12d / Missed)</option>
              <option value="BREACHED">Missed KPI Only</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          </div>

          <div className="relative">
            <select
              value={assignedSa}
              onChange={(e) => {
                setAssignedSa(e.target.value);
                setPage(1);
              }}
              className="appearance-none rounded-lg border border-slate-300 bg-white pl-3 pr-8 py-2 text-xs font-medium text-slate-700 hover:border-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 cursor-pointer"
            >
              <option value="ALL">All SAs</option>
              <option value="UNASSIGNED">Unassigned Only</option>
              {saList.map((sa) => (
                <option key={sa.emp_code} value={sa.emp_code}>
                  {sa.full_name} ({sa.account_id})
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          </div>

          <button
            type="button"
            onClick={handleClearFilters}
            disabled={!hasActiveFilters}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              hasActiveFilters
                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>

        <button
          onClick={onOpenCreate}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Requirement
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Req No.</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Software</th>
                <th className="px-3 py-2.5 font-semibold">Detail & Requester</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Assigned SA (Manual / Auto)</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Due Date</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">30d KPI Watch</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Task Progress</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Status</th>
                <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">Tasks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-500">
                    Loading requirements...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-500">
                    No requirements match the current filters.
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr key={r.req_id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-2 whitespace-nowrap">
                      <button
                        onClick={() => onOpenReq(r.req_id)}
                        className="font-mono font-bold text-indigo-700 hover:underline whitespace-nowrap"
                      >
                        {r.req_no}
                      </button>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap" title={r.software_other || r.software}>
                      <SoftwareBadge software={r.software} />
                    </td>
                    <td className="px-3 py-2 max-w-xs">
                      <div className="font-medium text-slate-900 truncate" title={r.detail}>
                        {r.detail}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        By {r.created_by_name} ({r.created_by_account})
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <SelectDropdown
                          compact
                          value={r.assigned_sa || ''}
                          disabled={assigningId === r.req_id}
                          onChange={(e) => handleManualAssign(r.req_id, e.target.value)}
                          className={
                            r.assigned_sa
                              ? 'border-slate-200 text-slate-800'
                              : 'border-amber-300 bg-amber-50 text-amber-800 font-medium'
                          }
                        >
                          <option value="">Unassigned</option>
                          {saList.map((sa) => (
                            <option key={sa.emp_code} value={sa.emp_code}>
                              {sa.full_name} ({sa.account_id})
                            </option>
                          ))}
                        </SelectDropdown>
                        {!r.assigned_sa && (
                          <button
                            onClick={() => handleAutoAssign(r.req_id)}
                            disabled={assigningId === r.req_id}
                            title="Auto-Assign to best available SA"
                            className="inline-flex items-center gap-1 rounded-md bg-indigo-50 border border-indigo-200 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                          >
                            <Zap className="h-3 w-3" />
                            Auto
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-700 whitespace-nowrap">{r.due_date || '—'}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <KpiIndicator
                        remaining={r.kpi_days_remaining}
                        elapsed={r.kpi_days_elapsed}
                        deadline={r.kpi_deadline}
                        status={r.kpi_status}
                        showBar
                      />
                    </td>
                    <td className="px-3 py-2 w-36">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              r.progress_pct === 100 ? 'bg-emerald-500' : 'bg-indigo-500'
                            }`}
                            style={{ width: `${r.progress_pct || 0}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-slate-600">
                          {r.done_tasks}/{r.total_tasks}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <StatusBadge status={r.status || r.derived_status} />
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button
                        onClick={() => onOpenReq(r.req_id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                      >
                        <ListTodo className="h-3.5 w-3.5" />
                        Tasks
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <div>
            Showing <strong>{items.length}</strong> of <strong>{total}</strong> requirements
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="font-medium">
              Page {page} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

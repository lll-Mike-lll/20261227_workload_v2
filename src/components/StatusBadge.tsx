import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  DONE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200',
  PENDING_REVIEW: 'bg-violet-50 text-violet-700 border-violet-200',
  WAITING: 'bg-slate-100 text-slate-700 border-slate-200',
  ON_HOLD: 'bg-amber-50 text-amber-700 border-amber-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  BACKLOG: 'bg-amber-50 text-amber-700 border-amber-200',
  ASSIGNED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  open: 'bg-amber-50 text-amber-700 border-amber-200',
  assigned: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'in-progress': 'bg-blue-50 text-blue-700 border-blue-200',
  done: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancel: 'bg-rose-50 text-rose-700 border-rose-200',
  ON_TIME: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  AT_RISK: 'bg-amber-50 text-amber-700 border-amber-200',
  LATE: 'bg-rose-50 text-rose-700 border-rose-200',
  NO_DUE: 'bg-slate-100 text-slate-600 border-slate-200',
};

const LABELS: Record<string, string> = {
  DONE: 'Done',
  IN_PROGRESS: 'In Progress',
  PENDING_REVIEW: 'Pending Review',
  WAITING: 'Waiting',
  ON_HOLD: 'On Hold',
  CANCELLED: 'Cancelled',
  BACKLOG: 'Unassigned Backlog',
  ASSIGNED: 'Assigned',
  open: 'Open',
  assigned: 'Assigned',
  'in-progress': 'In-Progress',
  done: 'Done',
  cancel: 'Cancel',
  ON_TIME: 'On Time',
  AT_RISK: 'At Risk',
  LATE: 'Late',
  NO_DUE: 'No Due Date',
};

export const StatusBadge: React.FC<{ status?: string; size?: 'sm' | 'xs' }> = ({
  status = 'WAITING',
  size = 'xs',
}) => {
  const cls = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  const sz = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]';
  return (
    <span className={`inline-flex items-center rounded-full border font-medium whitespace-nowrap ${cls} ${sz}`}>
      {LABELS[status] || status}
    </span>
  );
};

export const SoftwareBadge: React.FC<{ software: string; other?: string | null }> = ({ software, other }) => {
  const map: Record<string, string> = {
    D365: 'bg-sky-50 text-sky-700 border-sky-200',
    EXCEL: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'AX4.0': 'bg-orange-50 text-orange-700 border-orange-200',
    OTHERS: 'bg-purple-50 text-purple-700 border-purple-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium ${
        map[software] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
      title={other || software}
    >
      {software}
      {software === 'OTHERS' && other ? ` · ${other}` : ''}
    </span>
  );
};

export const KpiIndicator: React.FC<{
  remaining?: number;
  elapsed?: number;
  deadline?: string | null;
  status?: string;
  showBar?: boolean;
}> = ({ remaining, elapsed = 0, deadline, status, showBar = false }) => {
  if (remaining === undefined || !status) return null;

  let cls = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  let barCls = 'bg-emerald-500';
  let label = `${remaining}d left`;

  if (status === 'NOT_STARTED') {
    cls = 'bg-slate-100 text-slate-600 border-slate-200';
    barCls = 'bg-slate-400';
    label = 'Not Started (30d)';
  } else if (status === 'MET') {
    cls = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    barCls = 'bg-emerald-500';
    label = `KPI Met (${elapsed}d)`;
  } else if (status === 'MISSED') {
    cls = 'bg-rose-50 text-rose-700 border-rose-200';
    barCls = 'bg-rose-500';
    label = `KPI Missed (${elapsed}d)`;
  } else if (status === 'BREACHED') {
    cls = 'bg-rose-100 text-rose-800 border-rose-300 font-semibold';
    barCls = 'bg-rose-600';
    label = `Missed KPI (+${Math.abs(remaining)}d)`;
  } else if (status === 'CRITICAL') {
    cls = 'bg-rose-50 text-rose-700 border-rose-300 font-semibold';
    barCls = 'bg-rose-500';
    label = `${remaining}d left`;
  } else if (status === 'WARNING') {
    cls = 'bg-amber-50 text-amber-800 border-amber-300 font-medium';
    barCls = 'bg-amber-500';
    label = `${remaining}d left`;
  }

  const pct = Math.min(100, Math.max(0, Math.round((elapsed / 30) * 100)));

  return (
    <div
      className="inline-flex flex-col gap-1"
      title={
        status === 'NOT_STARTED'
          ? '30-Day KPI clock starts when SA starts Collect Req. and stops at 1st User Test'
          : `30-Day KPI (Collect Req. → 1st User Test) · Day ${elapsed}/30${deadline ? ` · KPI Deadline: ${deadline}` : ''}`
      }
    >
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] whitespace-nowrap ${cls}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${barCls}`} />
        {label}
      </span>
      {showBar && !['MET', 'MISSED', 'NOT_STARTED'].includes(status) && (
        <div className="h-1.5 w-24 rounded-full bg-slate-100 overflow-hidden">
          <div className={`h-full rounded-full ${barCls}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
};

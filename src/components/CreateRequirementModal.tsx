import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles, UserCheck, Users, X, Zap } from 'lucide-react';
import { api } from '../api';
import type { Employee, SaWorkload, Software } from '../types';
import { SelectDropdown } from './SelectDropdown';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (reqId: number) => void;
  employees: Employee[];
}

export const CreateRequirementModal: React.FC<Props> = ({ open, onClose, onCreated, employees }) => {
  const [reqNo, setReqNo] = useState('');
  const [createdBy, setCreatedBy] = useState('EMP-017');
  const [software, setSoftware] = useState<Software>('D365');
  const [softwareOther, setSoftwareOther] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [detail, setDetail] = useState('');
  const [assignMode, setAssignMode] = useState<'backlog' | 'manual' | 'auto'>('auto');
  const [manualSa, setManualSa] = useState('');
  const [autoTeam, setAutoTeam] = useState<'ALL' | 'Team A' | 'Team B'>('ALL');
  const [generateTasks, setGenerateTasks] = useState(true);
  const [workloads, setWorkloads] = useState<SaWorkload[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const businessUsers = useMemo(
    () => employees.filter((e) => e.role === 'user'),
    [employees]
  );

  useEffect(() => {
    if (!open) return;
    setError('');
    setDetail('');
    setSoftwareOther('');
    // Default due date = +14 days
    const d = new Date();
    d.setDate(d.getDate() + 14);
    setDueDate(d.toISOString().slice(0, 10));

    Promise.all([api.getNextReqNo(), api.getSaWorkloads()]).then(([next, wls]) => {
      setReqNo(next.req_no);
      setWorkloads(wls);
      if (wls.length > 0 && !manualSa) setManualSa(wls[0].emp_code);
    });
  }, [open]);

  const predictedAutoSa = useMemo(() => {
    let list = [...workloads];
    if (autoTeam !== 'ALL') list = list.filter((w) => w.team === autoTeam);
    list.sort((a, b) => a.remaining_hours - b.remaining_hours || a.active_reqs - b.active_reqs);
    return list[0] || null;
  }, [workloads, autoTeam]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!detail.trim()) {
      setError('Please enter requirement details.');
      return;
    }
    if (software === 'OTHERS' && !softwareOther.trim()) {
      setError('Please specify the software name for OTHERS.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.createRequirement({
        req_no: reqNo.trim(),
        created_by: createdBy,
        software,
        software_other: software === 'OTHERS' ? softwareOther.trim() : null,
        due_date: dueDate || null,
        detail: detail.trim(),
        assigned_sa: assignMode === 'manual' ? manualSa : null,
        auto_assign: assignMode === 'auto',
        auto_assign_team: autoTeam,
        generate_tasks: generateTasks,
      });
      onCreated(res.requirement.req_id);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create requirement');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Create New Requirement</h2>
            <p className="text-xs text-slate-500">
              Auto-generates common SA lifecycle tasks (editable anytime by Sup.SA)
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Requirement No.</label>
              <input
                type="text"
                value={reqNo}
                onChange={(e) => setReqNo(e.target.value)}
                pattern="AR-[0-9]{2}-[0-9]{4}"
                placeholder="AR-26-0005"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Requested By (User)</label>
              <SelectDropdown
                wrapperClassName="w-full"
                value={createdBy}
                onChange={(e) => setCreatedBy(e.target.value)}
                className="text-sm"
              >
                {businessUsers.map((u) => (
                  <option key={u.emp_code} value={u.emp_code}>
                    {u.full_name} ({u.account_id})
                  </option>
                ))}
              </SelectDropdown>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Target Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Software System</label>
              <SelectDropdown
                wrapperClassName="w-full"
                value={software}
                onChange={(e) => setSoftware(e.target.value as Software)}
                className="text-sm"
              >
                <option value="D365">D365</option>
                <option value="EXCEL">EXCEL</option>
                <option value="AX4.0">AX4.0</option>
                <option value="OTHERS">OTHERS</option>
              </SelectDropdown>
            </div>
            {software === 'OTHERS' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Specify Software <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={softwareOther}
                  onChange={(e) => setSoftwareOther(e.target.value)}
                  placeholder="e.g. Internal Web Portal, Power BI..."
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Requirement Detail <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="Describe the business requirement, expected output, and scope..."
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          {/* SA Assignment Section */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              SA Assignment Mode
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setAssignMode('auto')}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition ${
                  assignMode === 'auto'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-800 ring-2 ring-indigo-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Zap className="h-4 w-4 text-indigo-600 shrink-0" />
                <div>
                  <div className="font-semibold">Auto-Assign SA</div>
                  <div className="text-[11px] opacity-75">Lowest workload</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setAssignMode('manual')}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition ${
                  assignMode === 'manual'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-800 ring-2 ring-indigo-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <UserCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <div>
                  <div className="font-semibold">Manual Select</div>
                  <div className="text-[11px] opacity-75">Pick specific SA</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setAssignMode('backlog')}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition ${
                  assignMode === 'backlog'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-800 ring-2 ring-indigo-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Users className="h-4 w-4 text-amber-600 shrink-0" />
                <div>
                  <div className="font-semibold">Leave in Backlog</div>
                  <div className="text-[11px] opacity-75">Assign later / Draft</div>
                </div>
              </button>
            </div>

            {assignMode === 'auto' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg bg-white border border-indigo-100 p-3">
                <div className="flex items-center gap-2 text-xs text-slate-700">
                  <Sparkles className="h-4 w-4 text-indigo-500 shrink-0" />
                  {predictedAutoSa ? (
                    <span>
                      Recommended: <strong className="text-indigo-700">{predictedAutoSa.full_name}</strong> (
                      {predictedAutoSa.account_id} · {predictedAutoSa.team}) —{' '}
                      <span className="font-medium">{predictedAutoSa.remaining_hours}h</span> remaining, free{' '}
                      <span className="font-mono">{predictedAutoSa.projected_free_date}</span>
                    </span>
                  ) : (
                    <span>Calculating best SA...</span>
                  )}
                </div>
                <SelectDropdown
                  compact
                  value={autoTeam}
                  onChange={(e) => setAutoTeam(e.target.value as 'ALL' | 'Team A' | 'Team B')}
                >
                  <option value="ALL">Any Team</option>
                  <option value="Team A">Team A only</option>
                  <option value="Team B">Team B only</option>
                </SelectDropdown>
              </div>
            )}

            {assignMode === 'manual' && (
              <SelectDropdown
                wrapperClassName="w-full"
                value={manualSa}
                onChange={(e) => setManualSa(e.target.value)}
                className="text-sm"
              >
                {workloads.map((w) => (
                  <option key={w.emp_code} value={w.emp_code}>
                    {w.full_name} ({w.account_id} · {w.team}) — {w.active_reqs} reqs, {w.remaining_hours}h load, free{' '}
                    {w.projected_free_date}
                  </option>
                ))}
              </SelectDropdown>
            )}
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={generateTasks}
              onChange={(e) => setGenerateTasks(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>
              Auto-generate workflow tasks from <strong>Common Task Template</strong> (editable after creation)
            </span>
          </label>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Requirement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

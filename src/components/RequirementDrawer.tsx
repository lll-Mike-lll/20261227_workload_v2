import React, { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Trash2, X, Zap } from 'lucide-react';
import { api } from '../api';
import type { ActivityRow, ActivityStatus, Employee, RequirementRow, Role } from '../types';
import { SoftwareBadge } from './StatusBadge';
import { SelectDropdown } from './SelectDropdown';

interface Props {
  reqId: number | null;
  onClose: () => void;
  onUpdated: () => void;
  employees: Employee[];
}

const ALL_STATUSES: ActivityStatus[] = [
  'WAITING',
  'IN_PROGRESS',
  'PENDING_REVIEW',
  'DONE',
  'ON_HOLD',
  'CANCELLED',
];

const ALL_ROLES: Role[] = [
  'SA',
  'supSA',
  'viceSA',
  'mgr',
  'programer',
  'supProgramer',
  'viceProgramer',
  'user',
];

function toTimeInput(val: string | null | undefined): string {
  if (!val) return '';
  return val.slice(0, 5); // HH:MM for <input type="time">
}

function fromTimeInput(val: string): string | null {
  if (!val) return null;
  return val.length === 5 ? `${val}:00` : val;
}

export const RequirementDrawer: React.FC<Props> = ({ reqId, onClose, onUpdated, employees }) => {
  const [req, setReq] = useState<RequirementRow | null>(null);
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [addingTask, setAddingTask] = useState(false);
  const [newTask, setNewTask] = useState({
    task: '',
    status: 'WAITING' as ActivityStatus,
    resp_role: 'SA' as Role,
    responsible_emp_code: '',
    amt: '2 ชม.',
    start_date: '',
    start_time: '08:00',
    due_date: '',
    due_time: '',
    approve_by_emp_code: '',
  });

  const saList = useMemo(() => employees.filter((e) => e.role === 'SA'), [employees]);

  const loadDetail = async (id: number) => {
    setLoading(true);
    try {
      const data = await api.getRequirementDetail(id);
      setReq(data.requirement);
      setActivities(data.activities);
      setNewTask((prev) => ({
        ...prev,
        responsible_emp_code: data.requirement.assigned_sa || 'EMP-002',
        start_date: new Date().toISOString().slice(0, 10),
        start_time: '08:00',
        due_date: '',
        due_time: '',
        approve_by_emp_code: '',
      }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (reqId !== null) loadDetail(reqId);
  }, [reqId]);

  if (reqId === null) return null;

  const handleAssignSa = async (empCode: string) => {
    if (!req) return;
    await api.updateRequirement(req.req_id, { assigned_sa: empCode || null });
    await loadDetail(req.req_id);
    onUpdated();
  };

  const handleStatusChange = async (nextStatus: string) => {
    if (!req) return;
    await api.updateRequirement(req.req_id, { status: nextStatus });
    await loadDetail(req.req_id);
    onUpdated();
  };

  const handleAutoAssign = async () => {
    if (!req) return;
    await api.autoAssignRequirement(req.req_id);
    await loadDetail(req.req_id);
    onUpdated();
  };

  const handleUpdateTask = async (activityId: number, patch: Partial<ActivityRow>) => {
    setSavingId(activityId);
    try {
      const updated = await api.updateActivity(activityId, patch);
      setActivities((prev) => prev.map((a) => (a.activity_id === activityId ? updated : a)));
      onUpdated();
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteTask = async (activityId: number) => {
    await api.deleteActivity(activityId);
    setActivities((prev) => prev.filter((a) => a.activity_id !== activityId));
    onUpdated();
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!req || !newTask.task.trim()) return;
    const created = await api.createActivity(req.req_id, {
      task: newTask.task.trim(),
      status: newTask.status,
      resp_role: newTask.resp_role,
      responsible_emp_code: newTask.responsible_emp_code,
      amt: newTask.amt,
      start_date: newTask.start_date || null,
      start_time: fromTimeInput(newTask.start_time),
      due_date: newTask.due_date || undefined,
      due_time: fromTimeInput(newTask.due_time) || undefined,
      approve_by_emp_code: newTask.approve_by_emp_code || null,
    });
    setActivities((prev) => [...prev, created]);
    setNewTask((prev) => ({ ...prev, task: '', due_date: '', due_time: '' }));
    setAddingTask(false);
    onUpdated();
  };

  const doneCount = activities.filter((a) => a.status === 'DONE').length;
  const pct = activities.length > 0 ? Math.round((doneCount / activities.length) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-6xl flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-base font-bold text-indigo-700">
                {req?.req_no || 'Loading...'}
              </span>
              {req && <SoftwareBadge software={req.software} other={req.software_other} />}
              <span className="text-xs text-slate-500">
                Progress: <strong>{doneCount}/{activities.length}</strong> ({pct}%)
              </span>
            </div>
            <p className="mt-1 text-sm font-medium text-slate-800">{req?.detail}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading || !req ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading requirement details...</div>
          ) : (
            <>
              {/* Metadata & Assignment Bar */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Requester & Dates
                  </div>
                  <div className="mt-1 text-sm font-medium text-slate-800">
                    {req.created_by_name} ({req.created_by_account})
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    Due: <span className="font-mono font-medium text-slate-700">{req.due_date || 'Not set'}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase text-slate-500">Status:</span>
                    <SelectDropdown
                      compact
                      value={req.status || 'open'}
                      onChange={(e) => handleStatusChange(e.target.value)}
                      className="font-semibold text-slate-800"
                    >
                      <option value="open">open</option>
                      <option value="assigned">assigned</option>
                      <option value="in-progress">in-progress</option>
                      <option value="done">done</option>
                      <option value="cancel">cancel</option>
                    </SelectDropdown>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Assigned SA (changing updates all open SA tasks)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SelectDropdown
                      wrapperClassName="flex-1 min-w-[200px]"
                      value={req.assigned_sa || ''}
                      onChange={(e) => handleAssignSa(e.target.value)}
                      className="text-sm"
                    >
                      <option value="">-- Unassigned (Backlog) --</option>
                      {saList.map((sa) => (
                        <option key={sa.emp_code} value={sa.emp_code}>
                          {sa.full_name} ({sa.account_id} · {sa.team})
                        </option>
                      ))}
                    </SelectDropdown>
                    <button
                      onClick={handleAutoAssign}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      Auto-Assign Best SA
                    </button>
                  </div>
                </div>
              </div>

              {/* Tasks Section */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Workflow Tasks — All <code className="font-mono text-indigo-700">T_ACTIVITY</code> Columns ({activities.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Edit any field inline (task, status, responsible, role, amt, start/due/actual date & time, approver).
                    </p>
                  </div>
                  <button
                    onClick={() => setAddingTask((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Task
                  </button>
                </div>

                {addingTask && (
                  <form
                    onSubmit={handleAddTask}
                    className="mb-4 grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3"
                  >
                    <input
                      type="text"
                      placeholder="Task name (e.g. SA Test)"
                      value={newTask.task}
                      onChange={(e) => setNewTask({ ...newTask, task: e.target.value })}
                      required
                      className="col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <SelectDropdown
                      compact
                      wrapperClassName="w-full"
                      value={newTask.resp_role}
                      onChange={(e) => setNewTask({ ...newTask, resp_role: e.target.value as Role })}
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </SelectDropdown>
                    <SelectDropdown
                      compact
                      wrapperClassName="w-full"
                      value={newTask.responsible_emp_code}
                      onChange={(e) => setNewTask({ ...newTask, responsible_emp_code: e.target.value })}
                    >
                      {employees.map((e) => (
                        <option key={e.emp_code} value={e.emp_code}>
                          {e.full_name} ({e.account_id})
                        </option>
                      ))}
                    </SelectDropdown>
                    <input
                      type="text"
                      placeholder="Effort (2 ชม.)"
                      value={newTask.amt}
                      onChange={(e) => setNewTask({ ...newTask, amt: e.target.value })}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />

                    <input
                      type="date"
                      value={newTask.start_date}
                      onChange={(e) => setNewTask({ ...newTask, start_date: e.target.value })}
                      title="Start Date"
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                    />
                    <input
                      type="time"
                      value={newTask.start_time}
                      onChange={(e) => setNewTask({ ...newTask, start_time: e.target.value })}
                      title="Start Time"
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                    />
                    <SelectDropdown
                      compact
                      wrapperClassName="col-span-2 w-full"
                      value={newTask.approve_by_emp_code}
                      onChange={(e) => setNewTask({ ...newTask, approve_by_emp_code: e.target.value })}
                    >
                      <option value="">Approver: None</option>
                      {employees.map((e) => (
                        <option key={e.emp_code} value={e.emp_code}>
                          Appr: {e.full_name} ({e.account_id})
                        </option>
                      ))}
                    </SelectDropdown>
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Check className="h-3.5 w-3.5" /> Save Task
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-max min-w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="sticky left-0 z-20 bg-slate-50 px-2.5 py-2.5 font-semibold whitespace-nowrap w-12">ID</th>
                        <th className="sticky left-12 z-20 bg-slate-50 px-2.5 py-2.5 font-semibold whitespace-nowrap border-r border-slate-200">
                          Task
                        </th>
                        <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Status</th>
                        <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Responsible</th>
                        <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Resp. Role</th>
                        <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Effort (amt)</th>
                        <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Start Date</th>
                        <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Start Time</th>
                        <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Due Date</th>
                        <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Due Time</th>
                        <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Actual Date</th>
                        <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Actual Time</th>
                        <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Approve By</th>
                        <th className="px-2 py-2.5"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activities.map((a) => (
                        <tr key={a.activity_id} className="hover:bg-slate-50/70">
                          <td className="sticky left-0 z-10 bg-white px-2.5 py-2 text-slate-400 font-mono whitespace-nowrap w-12">
                            {a.activity_id}
                          </td>
                          <td className="sticky left-12 z-10 bg-white px-2.5 py-2 border-r border-slate-200 whitespace-nowrap">
                            <input
                              type="text"
                              defaultValue={a.task}
                              onBlur={(e) => {
                                if (e.target.value.trim() && e.target.value !== a.task) {
                                  handleUpdateTask(a.activity_id, { task: e.target.value.trim() });
                                }
                              }}
                              className="w-44 rounded border border-transparent bg-transparent px-1.5 py-0.5 font-medium text-slate-800 hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:outline-none"
                            />
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <SelectDropdown
                              compact
                              wrapperClassName="min-w-[140px]"
                              value={a.status}
                              disabled={savingId === a.activity_id}
                              onChange={(e) =>
                                handleUpdateTask(a.activity_id, { status: e.target.value as ActivityStatus })
                              }
                            >
                              {ALL_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </SelectDropdown>
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <SelectDropdown
                              compact
                              wrapperClassName="min-w-[165px]"
                              value={a.responsible_emp_code}
                              onChange={(e) =>
                                handleUpdateTask(a.activity_id, { responsible_emp_code: e.target.value })
                              }
                            >
                              {employees.map((emp) => (
                                <option key={emp.emp_code} value={emp.emp_code}>
                                  {emp.full_name} ({emp.account_id})
                                </option>
                              ))}
                            </SelectDropdown>
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <SelectDropdown
                              compact
                              wrapperClassName="min-w-[130px]"
                              value={a.resp_role}
                              onChange={(e) =>
                                handleUpdateTask(a.activity_id, { resp_role: e.target.value as Role })
                              }
                            >
                              {ALL_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </SelectDropdown>
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <input
                              type="text"
                              defaultValue={a.amt || ''}
                              onBlur={(e) => {
                                if (e.target.value !== (a.amt || '')) {
                                  handleUpdateTask(a.activity_id, { amt: e.target.value });
                                }
                              }}
                              className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-slate-700 focus:border-indigo-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <input
                              type="date"
                              value={a.start_date || ''}
                              onChange={(e) => handleUpdateTask(a.activity_id, { start_date: e.target.value || null })}
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px]"
                            />
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <input
                              type="time"
                              value={toTimeInput(a.start_time)}
                              onChange={(e) =>
                                handleUpdateTask(a.activity_id, { start_time: fromTimeInput(e.target.value) })
                              }
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px]"
                            />
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <input
                              type="date"
                              value={a.due_date || ''}
                              onChange={(e) => handleUpdateTask(a.activity_id, { due_date: e.target.value || null })}
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px]"
                            />
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <input
                              type="time"
                              value={toTimeInput(a.due_time)}
                              onChange={(e) =>
                                handleUpdateTask(a.activity_id, { due_time: fromTimeInput(e.target.value) })
                              }
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px]"
                            />
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <input
                              type="date"
                              value={a.act_date || ''}
                              onChange={(e) => handleUpdateTask(a.activity_id, { act_date: e.target.value || null })}
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] text-emerald-700"
                            />
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <input
                              type="time"
                              value={toTimeInput(a.act_time)}
                              onChange={(e) =>
                                handleUpdateTask(a.activity_id, { act_time: fromTimeInput(e.target.value) })
                              }
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] text-emerald-700"
                            />
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <SelectDropdown
                              compact
                              wrapperClassName="min-w-[165px]"
                              value={a.approve_by_emp_code || ''}
                              onChange={(e) =>
                                handleUpdateTask(a.activity_id, {
                                  approve_by_emp_code: e.target.value || null,
                                })
                              }
                            >
                              <option value="">—</option>
                              {employees.map((emp) => (
                                <option key={emp.emp_code} value={emp.emp_code}>
                                  {emp.full_name} ({emp.account_id})
                                </option>
                              ))}
                            </SelectDropdown>
                          </td>
                          <td className="px-2 py-2 text-right whitespace-nowrap">
                            <button
                              onClick={() => handleDeleteTask(a.activity_id)}
                              title="Delete task"
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Plus, Save, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { Role, TaskTemplate } from '../types';
import { SelectDropdown } from '../components/SelectDropdown';

const ROLES: Role[] = [
  'SA',
  'supSA',
  'viceSA',
  'mgr',
  'programer',
  'supProgramer',
  'viceProgramer',
  'user',
];

export const TemplatePage: React.FC = () => {
  const [steps, setSteps] = useState<TaskTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    api
      .getTemplates()
      .then(setSteps)
      .finally(() => setLoading(false));
  }, []);

  const updateStep = (idx: number, patch: Partial<TaskTemplate>) => {
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next.map((s, i) => ({ ...s, step_order: i + 1 }));
    });
  };

  const addStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        step_order: prev.length + 1,
        task: 'New Task Step',
        resp_role: 'SA',
        default_amt: '2 ชม.',
        default_approve_role: null,
      },
    ]);
  };

  const removeStep = (idx: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== idx).map((s, i) => ({ ...s, step_order: i + 1 })));
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg('');
    try {
      const updated = await api.saveTemplates(steps);
      setSteps(updated);
      setSavedMsg('Common task template saved! New requirements will auto-generate these steps.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Loading template...</div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Common Requirement Task Template</h2>
          <p className="text-xs text-slate-500">
            Whenever Sup.SA creates a new requirement, these steps are automatically generated into{' '}
            <code className="font-mono text-indigo-700">T_ACTIVITY</code> (and can still be edited per requirement).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={addStep}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add Step
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save Template'}
          </button>
        </div>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <Check className="h-4 w-4 text-emerald-600" /> {savedMsg}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold w-16">Order</th>
                <th className="px-3 py-3 font-semibold">Task Name</th>
                <th className="px-3 py-3 font-semibold">Responsible Role</th>
                <th className="px-3 py-3 font-semibold">Default Effort (amt)</th>
                <th className="px-3 py-3 font-semibold">Approver Role</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {steps.map((s, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-mono font-bold text-slate-500">#{idx + 1}</td>
                  <td className="px-3 py-2.5">
                    <input
                      type="text"
                      value={s.task}
                      onChange={(e) => updateStep(idx, { task: e.target.value })}
                      className="w-full max-w-xs rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <SelectDropdown
                      compact
                      value={s.resp_role}
                      onChange={(e) => updateStep(idx, { resp_role: e.target.value as Role })}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </SelectDropdown>
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="text"
                      value={s.default_amt}
                      onChange={(e) => updateStep(idx, { default_amt: e.target.value })}
                      placeholder="e.g. 2 ชม. or 1 วัน"
                      className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <SelectDropdown
                      compact
                      value={s.default_approve_role || ''}
                      onChange={(e) =>
                        updateStep(idx, { default_approve_role: (e.target.value || null) as Role | null })
                      }
                    >
                      <option value="">None</option>
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </SelectDropdown>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => moveStep(idx, -1)}
                        disabled={idx === 0}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => moveStep(idx, 1)}
                        disabled={idx === steps.length - 1}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => removeStep(idx)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

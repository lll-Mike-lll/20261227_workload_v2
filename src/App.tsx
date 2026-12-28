import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Database,
  File,
  FileSpreadsheet,
  FolderKanban,
  LayoutDashboard,
  Plus,
  Sparkles,
  UserCircle2,
} from 'lucide-react';
import { api } from './api';
import type { Employee } from './types';
import { CreateRequirementModal } from './components/CreateRequirementModal';
import { RequirementDrawer } from './components/RequirementDrawer';
import { SelectDropdown } from './components/SelectDropdown';
import { OverviewPage } from './pages/OverviewPage';
import { RequirementsPage } from './pages/RequirementsPage';
import { SaTasksPage } from './pages/SaTasksPage';
import { DraftAssignPage } from './pages/DraftAssignPage';
import { TemplatePage } from './pages/TemplatePage';
import { P1Page } from './pages/P1Page';
import { DbTracePage } from './pages/DbTracePage';

type Tab = 'overview' | 'requirements' | 'sa-tasks' | 'draft-assign' | 'templates' | 'p1' | 'db-trace';

export default function App() {
  const [tab, setTab] = useState<Tab>('overview');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [activeEmpCode, setActiveEmpCode] = useState<string>('EMP-002'); // Default: Dol (supSA)
  const [refreshKey, setRefreshKey] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedReqId, setSelectedReqId] = useState<number | null>(null);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    api.getEmployees().then(setEmployees);
  }, [refreshKey]);

  const activeEmployee = useMemo(
    () => employees.find((e) => e.emp_code === activeEmpCode) || null,
    [employees, activeEmpCode]
  );

  const personaOptions = useMemo(
    () => employees.filter((e) => ['supSA', 'SA', 'viceSA', 'mgr'].includes(e.role)),
    [employees]
  );

  const triggerRefresh = () => setRefreshKey((k) => k + 1);

  const handleSeed = async (mode: 'base' | 'demo' | 'mock200' | 'annual500') => {
    setSeeding(true);
    try {
      await api.seedDataset(mode);
      setSelectedReqId(null);
      triggerRefresh();
    } finally {
      setSeeding(false);
    }
  };

  const navItems: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'requirements', label: 'Requirements', icon: <FolderKanban className="h-4 w-4" /> },
    { id: 'sa-tasks', label: 'SA tasks', icon: <CheckSquare className="h-4 w-4" /> },
    { id: 'draft-assign', label: 'Draft Assign & Forecast', icon: <Sparkles className="h-4 w-4" /> },
    { id: 'templates', label: 'Task Template', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { id: 'p1', label: 'p1', icon: <File className="h-4 w-4" /> },
    { id: 'db-trace', label: 'DB Trace', icon: <Database className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 lg:h-screen bg-slate-900 text-slate-100 flex flex-col shrink-0 lg:overflow-hidden">
        <div className="px-5 py-5 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 font-bold text-white shadow">
              SA
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">SA Workload Hub</div>
              <div className="text-[11px] text-slate-400">500+ Req/Year Manager</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Dataset Mode Switcher */}
        <div className="p-4 border-t border-slate-800 space-y-2 shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Database className="h-3.5 w-3.5" /> SQLite Mock Dataset
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              disabled={seeding}
              onClick={() => handleSeed('base')}
              className="rounded-lg bg-slate-800 px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              title="Exact 4 requirements & 19 activities from mock_data/*.sql"
            >
              Base (4)
            </button>
            <button
              disabled={seeding}
              onClick={() => handleSeed('demo')}
              className="rounded-lg bg-slate-800 px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              title="48 realistic requirements with backlog"
            >
              Demo (48)
            </button>
            <button
              disabled={seeding}
              onClick={() => handleSeed('mock200')}
              className="rounded-lg bg-emerald-900/80 border border-emerald-700 px-2 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-800 disabled:opacity-40"
              title="200 reqs (AR-26/AR-27, 30/70 due dates in Q1-Q2)"
            >
              200 (Q1-Q2)
            </button>
            <button
              disabled={seeding}
              onClick={() => handleSeed('annual500')}
              className="rounded-lg bg-indigo-900/80 border border-indigo-700 px-2 py-1.5 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-800 disabled:opacity-40"
              title="520 requirements annual scale test"
            >
              520/yr
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 lg:h-screen lg:overflow-hidden">
        {/* Top Bar */}
        <header className="shrink-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-6 py-3.5 backdrop-blur">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {/* Active Persona Switcher */}
            <div className="flex items-center gap-2">
              <UserCircle2 className="h-4 w-4 text-indigo-600 shrink-0" />
              <span className="text-[11px] font-medium text-slate-500 hidden sm:inline">View as:</span>
              <SelectDropdown
                value={activeEmpCode}
                onChange={(e) => setActiveEmpCode(e.target.value)}
                className="font-semibold text-slate-800"
              >
                {personaOptions.map((e) => (
                  <option key={e.emp_code} value={e.emp_code}>
                    {e.full_name} ({e.role} · {e.account_id})
                  </option>
                ))}
              </SelectDropdown>
            </div>

            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              New Req
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-[1440px] w-full mx-auto">
            {tab === 'overview' && (
              <OverviewPage
                refreshKey={refreshKey}
                onOpenReq={(id) => setSelectedReqId(id)}
                onNavigate={(t) => setTab(t)}
              />
            )}
            {tab === 'requirements' && (
              <RequirementsPage
                refreshKey={refreshKey}
                employees={employees}
                onOpenCreate={() => setCreateOpen(true)}
                onOpenReq={(id) => setSelectedReqId(id)}
                onMutated={triggerRefresh}
              />
            )}
            {tab === 'sa-tasks' && (
              <SaTasksPage
                refreshKey={refreshKey}
                activeEmployee={activeEmployee}
                onOpenReq={(id) => setSelectedReqId(id)}
                onMutated={triggerRefresh}
              />
            )}
            {tab === 'draft-assign' && (
              <DraftAssignPage
                refreshKey={refreshKey}
                employees={employees}
                onCommitted={triggerRefresh}
                onOpenReq={(id) => setSelectedReqId(id)}
              />
            )}
            {tab === 'templates' && <TemplatePage />}
            {tab === 'p1' && <P1Page refreshKey={refreshKey} />}
            {tab === 'db-trace' && <DbTracePage refreshKey={refreshKey} />}
          </div>
        </main>
      </div>

      {/* Modals & Drawers */}
      <CreateRequirementModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        employees={employees}
        onCreated={(newId) => {
          triggerRefresh();
          setSelectedReqId(newId);
        }}
      />

      <RequirementDrawer
        reqId={selectedReqId}
        onClose={() => setSelectedReqId(null)}
        onUpdated={triggerRefresh}
        employees={employees}
      />
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Play,
  RefreshCw,
  Search,
  Table2,
  Terminal,
} from 'lucide-react';
import { api } from '../api';

interface Props {
  refreshKey: number;
}

const PRESET_QUERIES: Array<{ label: string; sql: string }> = [
  {
    label: 'AR-26-0001 Full Activity Trace',
    sql: `SELECT r.req_no, a.activity_id, a.task, a.status, e.account_id AS resp_acct, e.full_name AS resp_name, a.amt, a.start_date, a.due_date, a.act_date
FROM T_ACTIVITY a
JOIN T_REQUIREMENT r ON r.req_id = a.req_id
JOIN M_EMPLOYEE e ON e.emp_code = a.responsible_emp_code
WHERE r.req_no = 'AR-26-0001'
ORDER BY a.activity_id ASC;`,
  },
  {
    label: 'KPI Trace (Collect Req → 1st User Test)',
    sql: `SELECT
  r.req_no,
  r.assigned_sa,
  MIN(CASE WHEN a.task LIKE '%Collect%' AND a.status <> 'WAITING' THEN a.start_date END) AS collect_start,
  MIN(CASE WHEN a.task LIKE '%User Test%' AND a.status <> 'WAITING' THEN a.start_date END) AS first_user_test
FROM T_REQUIREMENT r
LEFT JOIN T_ACTIVITY a ON a.req_id = r.req_id
GROUP BY r.req_id
ORDER BY r.req_id ASC
LIMIT 50;`,
  },
  {
    label: 'Unassigned Backlog Requirements',
    sql: `SELECT req_id, req_no, software, software_other, created_by, create_date, due_date, detail
FROM T_REQUIREMENT
WHERE assigned_sa IS NULL
ORDER BY due_date ASC;`,
  },
  {
    label: 'Active SA Task Counts',
    sql: `SELECT e.emp_code, e.account_id, e.full_name, e.team,
  COUNT(a.activity_id) AS open_tasks,
  SUM(CASE WHEN a.status = 'IN_PROGRESS' THEN 1 ELSE 0 END) AS in_progress,
  SUM(CASE WHEN a.status = 'WAITING' THEN 1 ELSE 0 END) AS waiting
FROM M_EMPLOYEE e
LEFT JOIN T_ACTIVITY a ON a.responsible_emp_code = e.emp_code AND a.status NOT IN ('DONE','CANCELLED')
WHERE e.role = 'SA'
GROUP BY e.emp_code
ORDER BY e.emp_code;`,
  },
];

function exportToCsv(filename: string, columns: string[], rows: Array<Record<string, unknown>>) {
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.join(','), ...rows.map((r) => columns.map((c) => esc(r[c])).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const DbTracePage: React.FC<Props> = ({ refreshKey }) => {
  const [mode, setMode] = useState<'tables' | 'sql'>('tables');
  const [dbPath, setDbPath] = useState('data/workload.db');
  const [tables, setTables] = useState<
    Array<{
      name: string;
      count: number;
      columns: Array<{ cid: number; name: string; type: string; notnull: number; pk: number }>;
    }>
  >([]);
  const [selectedTable, setSelectedTable] = useState('T_REQUIREMENT');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [tableData, setTableData] = useState<{
    columns: Array<{ name: string; type: string; pk: number }>;
    rows: Array<Record<string, unknown>>;
    total: number;
    totalPages: number;
    elapsedMs: number;
  } | null>(null);
  const [loadingTable, setLoadingTable] = useState(false);

  // SQL Runner state
  const [sql, setSql] = useState(PRESET_QUERIES[0].sql);
  const [queryRes, setQueryRes] = useState<{
    columns: string[];
    rows: Array<Record<string, unknown>>;
    totalRows: number;
    truncated: boolean;
    elapsedMs: number;
  } | null>(null);
  const [queryError, setQueryError] = useState('');
  const [runningQuery, setRunningQuery] = useState(false);

  const loadTablesMeta = () => {
    api.getDbTables().then((res) => {
      setDbPath(res.dbPath);
      setTables(res.tables);
    });
  };

  useEffect(() => {
    loadTablesMeta();
  }, [refreshKey]);

  const loadTableRows = () => {
    setLoadingTable(true);
    api
      .getDbTableRows(selectedTable, { page, limit: 15, search })
      .then(setTableData)
      .finally(() => setLoadingTable(false));
  };

  useEffect(() => {
    if (mode === 'tables') loadTableRows();
  }, [refreshKey, mode, selectedTable, page, search]);

  const handleRunQuery = async (sqlText = sql) => {
    setRunningQuery(true);
    setQueryError('');
    try {
      const res = await api.runDbQuery(sqlText);
      setQueryRes(res);
    } catch (err: unknown) {
      setQueryError(err instanceof Error ? err.message : 'Query failed');
      setQueryRes(null);
    } finally {
      setRunningQuery(false);
    }
  };

  const renderCell = (val: unknown) => {
    if (val === null || val === undefined) {
      return <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">NULL</span>;
    }
    return <span className="font-mono text-[11px] text-slate-800">{String(val)}</span>;
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
            <Database className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">Direct SQLite Database Trace</div>
            <div className="text-xs text-slate-500 font-mono">
              Source: {dbPath} · Read-only raw table inspection & SQL query runner
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              onClick={() => setMode('tables')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'tables' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" /> Raw Tables
            </button>
            <button
              onClick={() => setMode('sql')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'sql' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Terminal className="h-3.5 w-3.5" /> SQL Query
            </button>
          </div>
          <button
            onClick={() => {
              loadTablesMeta();
              if (mode === 'tables') loadTableRows();
              else handleRunQuery();
            }}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
            title="Refresh live DB data"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* MODE 1: RAW TABLE BROWSER */}
      {mode === 'tables' && (
        <div className="space-y-4">
          {/* Table Selector Pills & Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {tables.map((t) => {
                const active = selectedTable === t.name;
                return (
                  <button
                    key={t.name}
                    onClick={() => {
                      setSelectedTable(t.name);
                      setPage(1);
                    }}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-mono font-semibold transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
                    }`}
                  >
                    <span>{t.name}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {t.count.toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-64">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={`Search in ${selectedTable}...`}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
              {tableData && tableData.rows.length > 0 && (
                <button
                  onClick={() =>
                    exportToCsv(
                      `${selectedTable.toLowerCase()}.csv`,
                      tableData.columns.map((c) => c.name),
                      tableData.rows
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
              )}
            </div>
          </div>

          {/* Raw Table Grid */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    {tableData?.columns.map((col) => (
                      <th key={col.name} className="px-3 py-2.5 font-mono font-semibold whitespace-nowrap">
                        <span>{col.name}</span>
                        {col.pk === 1 && (
                          <span className="ml-1 rounded bg-amber-100 px-1 py-0.5 text-[9px] text-amber-800">PK</span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingTable || !tableData ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-10 text-center text-slate-500">
                        Reading raw SQLite rows...
                      </td>
                    </tr>
                  ) : tableData.rows.length === 0 ? (
                    <tr>
                      <td colSpan={tableData.columns.length} className="px-4 py-10 text-center text-slate-500">
                        No matching rows in {selectedTable}.
                      </td>
                    </tr>
                  ) : (
                    tableData.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/80">
                        {tableData.columns.map((col) => (
                          <td key={col.name} className="px-3 py-2 whitespace-nowrap max-w-xs truncate" title={String(row[col.name] ?? 'NULL')}>
                            {renderCell(row[col.name])}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {tableData && (
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                <div>
                  Showing <strong>{tableData.rows.length}</strong> of <strong>{tableData.total.toLocaleString()}</strong>{' '}
                  rows · <span className="font-mono text-slate-400">{tableData.elapsedMs}ms</span>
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
                    Page {page} / {tableData.totalPages}
                  </span>
                  <button
                    disabled={page >= tableData.totalPages}
                    onClick={() => setPage((p) => Math.min(tableData.totalPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 2: READ-ONLY SQL QUERY RUNNER */}
      {mode === 'sql' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Quick Trace Queries:</span>
              {PRESET_QUERIES.map((q) => (
                <button
                  key={q.label}
                  onClick={() => {
                    setSql(q.sql);
                    handleRunQuery(q.sql);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  {q.label}
                </button>
              ))}
            </div>

            <textarea
              rows={5}
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleRunQuery();
                }
              }}
              spellCheck={false}
              className="w-full rounded-xl border border-slate-300 bg-slate-950 p-3.5 font-mono text-xs text-emerald-300 focus:border-indigo-500 focus:outline-none"
            />

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                Read-only (`SELECT` / `WITH` / `PRAGMA`). Press <kbd className="rounded border px-1 py-0.5 bg-slate-100">Ctrl+Enter</kbd> to run.
              </span>
              <div className="flex items-center gap-2">
                {queryRes && queryRes.rows.length > 0 && (
                  <button
                    onClick={() => exportToCsv('db-trace-query.csv', queryRes.columns, queryRes.rows)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </button>
                )}
                <button
                  disabled={runningQuery}
                  onClick={() => handleRunQuery()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" /> {runningQuery ? 'Running...' : 'Run Query'}
                </button>
              </div>
            </div>
          </div>

          {queryError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 font-mono text-xs text-rose-700">
              {queryError}
            </div>
          )}

          {queryRes && (
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
                <span>
                  Returned <strong>{queryRes.totalRows.toLocaleString()}</strong> rows
                  {queryRes.truncated ? ' (showing first 500)' : ''}
                </span>
                <span className="font-mono text-slate-400">{queryRes.elapsedMs}ms</span>
              </div>
              <div className="overflow-x-auto max-h-[46vh] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      {queryRes.columns.map((c) => (
                        <th key={c} className="px-3 py-2 font-mono font-semibold whitespace-nowrap">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {queryRes.rows.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50/70">
                        {queryRes.columns.map((c) => (
                          <td key={c} className="px-3 py-1.5 whitespace-nowrap">
                            {renderCell(r[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

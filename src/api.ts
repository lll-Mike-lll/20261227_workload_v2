import type {
  ActivityRow,
  Employee,
  OverviewData,
  RequirementRow,
  SaWorkload,
  SimulationResult,
  TaskTemplate,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getOverview: () => request<OverviewData>('/api/overview'),
  getP1Summary: () =>
    request<{
      activeSaCount: number;
      totalRequirements: number;
      assignedOpenReqs: number;
      unassignedReqs: number;
      excludedDoneReqs: number;
      totalTasks: number;
      doneTasks: number;
      remainingTasks: number;
      avgTasksPerReq: number;
      dueDateByMonth: Array<{ month: string; total: number; assigned: number; backlog: number }>;
      timeMetrics: {
        totalEffortHours: number;
        totalEffortWorkdays: number;
        avgEffortHoursPerReq: number;
        avgEffortWorkdaysPerReq: number;
        remainingEffortHours: number;
        remainingEffortWorkdays: number;
        avgRemainingEffortHoursPerReq: number;
        allReqsSpanCalendarDays: number;
        allReqsSpanWorkdays: number;
        avgDaysPerReq: number;
      };
      perActiveSa: {
        requirementsPerSa: number;
        assignedPerSa: number;
        unassignedPerSa: number;
        tasksPerSa: number;
        doneTasksPerSa: number;
        remainingTasksPerSa: number;
        spanCalendarDaysPerSa: number;
        effortHoursPerSa: number;
        remainingEffortHoursPerSa: number;
        remainingWorkdaysPerSa: number;
        remainingMonthsPerSa: number;
      };
    }>('/api/p1-summary'),
  getEmployees: (role?: string) =>
    request<Employee[]>(role ? `/api/employees?role=${encodeURIComponent(role)}` : '/api/employees'),
  getSaWorkloads: () => request<SaWorkload[]>('/api/sa-workloads'),

  getRequirements: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return request<{
      items: RequirementRow[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/api/requirements?${qs.toString()}`);
  },
  getNextReqNo: () => request<{ req_no: string }>('/api/requirements/next-no'),
  getRequirementDetail: (id: number) =>
    request<{ requirement: RequirementRow; activities: ActivityRow[] }>(`/api/requirements/${id}`),
  createRequirement: (body: Record<string, unknown>) =>
    request<{ requirement: RequirementRow; activities: ActivityRow[]; autoAssigned: SaWorkload | null }>(
      '/api/requirements',
      { method: 'POST', body: JSON.stringify(body) }
    ),
  updateRequirement: (id: number, body: Record<string, unknown>) =>
    request<RequirementRow>(`/api/requirements/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  autoAssignRequirement: (id: number, team?: string) =>
    request<{ req_id: number; assigned_sa: SaWorkload }>(`/api/requirements/${id}/auto-assign`, {
      method: 'POST',
      body: JSON.stringify({ team }),
    }),
  deleteRequirement: (id: number) =>
    request<{ deleted: boolean }>(`/api/requirements/${id}`, { method: 'DELETE' }),

  getActivities: (params: Record<string, string | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, v);
    });
    return request<{ items: ActivityRow[]; total: number }>(`/api/activities?${qs.toString()}`);
  },
  createActivity: (reqId: number, body: Record<string, unknown>) =>
    request<ActivityRow>(`/api/requirements/${reqId}/activities`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateActivity: (activityId: number, body: Record<string, unknown>) =>
    request<ActivityRow>(`/api/activities/${activityId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteActivity: (activityId: number) =>
    request<{ deleted: boolean }>(`/api/activities/${activityId}`, { method: 'DELETE' }),

  getTemplates: () => request<TaskTemplate[]>('/api/templates'),
  saveTemplates: (steps: TaskTemplate[]) =>
    request<TaskTemplate[]>('/api/templates', {
      method: 'PUT',
      body: JSON.stringify({ steps }),
    }),

  simulateDraftAssign: (body: Record<string, unknown>) =>
    request<SimulationResult>('/api/draft-assign/simulate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  commitDraftAssign: (assignments: Array<{ req_id: number | null; assigned_sa: string; start_date: string }>) =>
    request<{ committed: number }>('/api/draft-assign/commit', {
      method: 'POST',
      body: JSON.stringify({ assignments }),
    }),

  seedDataset: (mode: 'base' | 'demo' | 'mock200' | 'annual500') =>
    request<{ mode: string; employees: number; requirements: number; activities: number }>('/api/seed', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  getDbTables: () =>
    request<{
      dbPath: string;
      tables: Array<{
        name: string;
        count: number;
        columns: Array<{ cid: number; name: string; type: string; notnull: number; pk: number }>;
      }>;
    }>('/api/db/tables'),

  getDbTableRows: (name: string, params: { page?: number; limit?: number; search?: string }) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.search) qs.set('search', params.search);
    return request<{
      table: string;
      columns: Array<{ name: string; type: string; pk: number }>;
      rows: Array<Record<string, unknown>>;
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      elapsedMs: number;
    }>(`/api/db/table/${encodeURIComponent(name)}?${qs.toString()}`);
  },

  runDbQuery: (sql: string) =>
    request<{
      columns: string[];
      rows: Array<Record<string, unknown>>;
      totalRows: number;
      truncated: boolean;
      elapsedMs: number;
    }>('/api/db/query', {
      method: 'POST',
      body: JSON.stringify({ sql }),
    }),
};

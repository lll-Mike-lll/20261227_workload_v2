export type Role =
  | 'SA'
  | 'supSA'
  | 'viceSA'
  | 'mgr'
  | 'programer'
  | 'supProgramer'
  | 'viceProgramer'
  | 'user';

export type Software = 'EXCEL' | 'AX4.0' | 'D365' | 'OTHERS';

export type ReqStatus = 'open' | 'assigned' | 'in-progress' | 'done' | 'cancel';

export type ActivityStatus =
  | 'WAITING'
  | 'IN_PROGRESS'
  | 'PENDING_REVIEW'
  | 'DONE'
  | 'ON_HOLD'
  | 'CANCELLED';

export interface Employee {
  emp_id: number;
  emp_code: string;
  account_id: string;
  role: Role;
  team: string | null;
  full_name: string;
  is_active: number;
}

export interface SaWorkload {
  emp_code: string;
  account_id: string;
  full_name: string;
  team: string;
  active_reqs: number;
  waiting_tasks: number;
  in_progress_tasks: number;
  pending_review_tasks: number;
  overdue_tasks: number;
  remaining_hours: number;
  projected_free_date: string;
  utilization_pct: number;
}

export interface RequirementRow {
  req_id: number;
  req_no: string;
  created_by: string;
  created_by_name?: string;
  created_by_account?: string;
  assigned_sa: string | null;
  assigned_sa_name?: string | null;
  assigned_sa_account?: string | null;
  assigned_sa_team?: string | null;
  create_date: string;
  due_date: string | null;
  detail: string;
  software: Software;
  software_other: string | null;
  status?: ReqStatus;
  total_tasks?: number;
  done_tasks?: number;
  in_progress_tasks?: number;
  review_tasks?: number;
  derived_status?: ReqStatus | 'BACKLOG' | 'ASSIGNED' | 'IN_PROGRESS' | 'DONE';
  progress_pct?: number;
  kpi_target_days?: number;
  kpi_start_date?: string | null;
  kpi_end_date?: string | null;
  kpi_deadline?: string | null;
  kpi_days_elapsed?: number;
  kpi_days_remaining?: number;
  kpi_status?: 'NOT_STARTED' | 'MET' | 'MISSED' | 'ON_TRACK' | 'WARNING' | 'CRITICAL' | 'BREACHED';
}

export interface ActivityRow {
  activity_id: number;
  req_id: number;
  task: string;
  status: ActivityStatus;
  responsible_emp_code: string;
  responsible_name?: string;
  responsible_account?: string;
  responsible_team?: string;
  resp_role: Role;
  amt: string | null;
  start_date: string | null;
  start_time: string | null;
  due_date: string | null;
  due_time: string | null;
  act_date: string | null;
  act_time: string | null;
  approve_by_emp_code: string | null;
  approve_by_name?: string | null;
  approve_by_account?: string | null;
  // Joined from requirement on /api/activities
  req_no?: string;
  req_detail?: string;
  software?: Software;
  req_due_date?: string | null;
  kpi_deadline?: string | null;
  kpi_days_elapsed?: number;
  kpi_days_remaining?: number;
  kpi_status?: 'NOT_STARTED' | 'MET' | 'MISSED' | 'ON_TRACK' | 'WARNING' | 'CRITICAL' | 'BREACHED';
}

export interface TaskTemplate {
  template_id?: number;
  step_order: number;
  task: string;
  resp_role: Role;
  default_amt: string;
  default_approve_role: Role | null;
  is_active?: number;
}

export interface OverviewData {
  kpis: {
    totalReqs: number;
    unassignedCount: number;
    inProgressCount: number;
    waitingAssignedCount: number;
    doneCount: number;
    overdueCount: number;
    avgUtilization: number;
    activeSaCount: number;
    kpiTargetDays: number;
    kpiBreachedCount: number;
    kpiCriticalCount: number;
    kpiWarningCount: number;
    kpiOnTrackCount: number;
    kpiNotStartedCount: number;
    kpiDoneMetPct: number;
  };
  statusBreakdown: Array<{ name: string; value: number; color: string }>;
  softwareBreakdown: Array<{ name: string; value: number }>;
  monthlyTrend: Array<{ month: string; created: number; done: number }>;
  saWorkloads: SaWorkload[];
  upcomingDeadlines: Array<{
    req_id: number;
    req_no: string;
    detail: string;
    software: string;
    due_date: string;
    assigned_sa_name: string | null;
    progress_pct: number;
    is_overdue: boolean;
    kpi_days_remaining: number;
    kpi_days_elapsed: number;
    kpi_deadline: string | null;
    kpi_start_date: string | null;
    kpi_status: 'NOT_STARTED' | 'MET' | 'MISSED' | 'ON_TRACK' | 'WARNING' | 'CRITICAL' | 'BREACHED';
  }>;
}

export interface SimulatedTaskStep {
  activity_id: number | null;
  task: string;
  resp_role: string;
  status: string;
  amt: string;
  hours: number;
  start_date: string;
  finish_date: string;
}

export interface SimulatedAssignment {
  req_id: number | null;
  req_no: string;
  detail: string;
  software: string;
  due_date: string | null;
  source: 'ON_HAND' | 'BACKLOG' | 'HYPOTHETICAL';
  is_hypothetical: boolean;
  assigned_sa: string;
  sa_name: string;
  sa_team: string;
  sa_hours: number;
  total_hours: number;
  remaining_task_count: number;
  total_task_count: number;
  start_date: string;
  sa_finish_date: string;
  predicted_finish_date: string;
  status_flag: 'ON_TIME' | 'AT_RISK' | 'LATE' | 'NO_DUE';
  is_overridden: boolean;
  tasks: SimulatedTaskStep[];
}

export interface SaTimelineRow {
  emp_code: string;
  account_id: string;
  full_name: string;
  team: string;
  existing_hours: number;
  existing_req_count: number;
  draft_hours: number;
  total_hours: number;
  existing_free_date: string;
  final_finish_date: string;
  draft_req_count: number;
  items: Array<{
    req_no: string;
    detail: string;
    source: 'ON_HAND' | 'BACKLOG' | 'HYPOTHETICAL';
    start_hour: number;
    end_hour: number;
    start_date: string;
    finish_date: string;
    status_flag: 'ON_TIME' | 'AT_RISK' | 'LATE' | 'NO_DUE';
    is_hypothetical: boolean;
  }>;
}

export interface SimulationResult {
  params: {
    strategy: 'balanced' | 'due_date' | 'fifo';
    hoursPerDay: number;
    startDate: string;
    extraHypotheticalReqs: number;
  };
  summary: {
    onHandCount: number;
    backlogCount: number;
    hypotheticalCount: number;
    totalSimulatedReqs: number;
    totalOpenTasks: number;
    totalSaHours: number;
    totalAllTaskHours: number;
    totalWorkdaysToClear: number;
    predictedClearDate: string;
    onTimeCount: number;
    atRiskCount: number;
    lateCount: number;
    activeSaCount: number;
    throughputReqsPerMonth: number;
    annualizedCapacityReqs: number;
  };
  assignments: SimulatedAssignment[];
  saTimeline: SaTimelineRow[];
  burndown: Array<{ date: string; label: string; remaining: number; completed: number }>;
}

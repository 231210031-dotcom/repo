import type {
  AgentMessage,
  AuditEvent,
  EvalRunReport,
  FeedbackEntry,
  KnowledgeEntry,
  PrdDocument,
  PullRequestRecord,
  RequestSession,
  RoleProfile,
  TestSuiteRunResult,
  TicketRecord,
  UserRole,
} from './types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface WorkspacePayload {
  auth: { role: UserRole; actorName: string; issuedAt: number };
  profile: RoleProfile;
  allRoles: RoleProfile[];
  sessions: RequestSession[];
  prds: PrdDocument[];
  pullRequests: PullRequestRecord[];
  tickets: TicketRecord[];
  knowledgeBase: KnowledgeEntry[];
  feedbackLog: FeedbackEntry[];
  auditLog: AuditEvent[];
  evalRuns: EvalRunReport[];
  sandboxFiles: Record<
    string,
    { path: string; language: string; description: string; content: string }
  >;
  sandboxDb: Record<string, Array<Record<string, unknown>>>;
  sandboxLogs: Record<
    string,
    Array<{
      timestamp: string;
      level: string;
      service: string;
      message: string;
      metadata?: Record<string, unknown>;
    }>
  >;
  simulatedFaultMode: boolean;
}

export async function createAuthSession(role: UserRole, actorName?: string) {
  const res = await apiFetch<{
    token: string;
    profile: RoleProfile;
    allRoles: RoleProfile[];
  }>('/api/auth/session', {
    method: 'POST',
    body: JSON.stringify({ role, actorName }),
  });
  setAuthToken(res.token);
  return res;
}

export function fetchWorkspace() {
  return apiFetch<WorkspacePayload>('/api/workspace');
}

export function createSessionRequest(payload: {
  prompt: string;
  scenarioTag?: string;
  stakeholderName?: string;
  stakeholderRole?: string;
}) {
  return apiFetch<{ session: RequestSession; replyMessage: AgentMessage }>(
    '/api/sessions',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export function sendSessionMessage(
  sessionId: string,
  payload: {
    message: string;
    stakeholderName?: string;
    stakeholderRole?: string;
  }
) {
  return apiFetch<{ session: RequestSession; replyMessage: AgentMessage }>(
    `/api/sessions/${encodeURIComponent(sessionId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export function reviewPullRequest(
  prId: string,
  decision: 'approve_merge' | 'reject',
  notes: string
) {
  return apiFetch<{ pullRequest: PullRequestRecord }>(
    `/api/pull-requests/${encodeURIComponent(prId)}/review`,
    {
      method: 'POST',
      body: JSON.stringify({ decision, notes }),
    }
  );
}

export function approvePrd(
  prdId: string,
  action: 'approved' | 'requested_changes',
  notes: string
) {
  return apiFetch<{ prd: PrdDocument }>(
    `/api/prds/${encodeURIComponent(prdId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify({ action, notes }),
    }
  );
}

export function resolvePrdConflict(
  prdId: string,
  conflictId: string,
  resolution: 'kept_existing' | 'adopted_new' | 'merged',
  notes: string
) {
  return apiFetch<{ prd: PrdDocument }>(
    `/api/prds/${encodeURIComponent(prdId)}/conflicts/${encodeURIComponent(conflictId)}/resolve`,
    {
      method: 'POST',
      body: JSON.stringify({ resolution, notes }),
    }
  );
}

export function performTicketAction(
  ticketId: string,
  action: 'validate_close' | 'reopen' | 'mark_delivered' | 'follow_up',
  note: string
) {
  return apiFetch<{ ticket: TicketRecord }>(
    `/api/tickets/${encodeURIComponent(ticketId)}/action`,
    {
      method: 'POST',
      body: JSON.stringify({ action, note }),
    }
  );
}

export function submitFeedbackRule(payload: {
  originalDecision: string;
  humanCorrection: string;
  ruleToApplyFuture: string;
  sessionId?: string;
}) {
  return apiFetch<{ feedback: FeedbackEntry }>('/api/feedback', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function runSandboxTestsApi(
  suite: 'all' | 'collections' | 'dialer' | 'whatsapp'
) {
  return apiFetch<{ result: TestSuiteRunResult }>('/api/sandbox/run-tests', {
    method: 'POST',
    body: JSON.stringify({ suite }),
  });
}

export function toggleFaultModeApi(enabled: boolean) {
  return apiFetch<{ simulatedFaultMode: boolean }>('/api/sandbox/fault-mode', {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  });
}

export function resetSandboxApi() {
  return apiFetch<{
    sandboxFiles: WorkspacePayload['sandboxFiles'];
    simulatedFaultMode: boolean;
  }>('/api/sandbox/reset', {
    method: 'POST',
  });
}

export function runEvaluationSuiteApi() {
  return apiFetch<{ report: EvalRunReport }>('/api/evals/run', {
    method: 'POST',
  });
}

export function resetWorkspaceApi() {
  return apiFetch<{ ok: boolean }>('/api/workspace/reset', {
    method: 'POST',
  });
}


export type UserRole = 'ops_requester' | 'product_manager' | 'senior_engineer' | 'admin';

export interface RoleProfile {
  role: UserRole;
  label: string;
  actorName: string;
  permissions: string[];
}

export type RequestClassification =
  | 'unclassified'
  | 'bug'
  | 'new_feature'
  | 'enhancement'
  | 'config_or_ops'
  | 'compliance_restriction'
  | 'duplicate';

export type WorkflowStatus =
  | 'gathering_context'
  | 'investigating'
  | 'awaiting_clarification'
  | 'awaiting_approval'
  | 'conflict_detected'
  | 'escalated'
  | 'resolved_pending_validation'
  | 'closed'
  | 'reopened';

export interface ToolTraceEntry {
  id: string;
  toolName: string;
  args: Record<string, unknown>;
  resultSummary: string;
  rawResult: unknown;
  status: 'ok' | 'error';
  durationMs: number;
  timestamp: string;
}

export interface ClassificationRevision {
  from: RequestClassification;
  to: RequestClassification;
  reason: string;
  confidence: number;
  timestamp: string;
}

export interface MessageTelemetry {
  model: string;
  latencyMs: number;
  promptTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  estimatedCostUsd: number;
}

export interface AgentMessage {
  id: string;
  sender: 'user' | 'agent' | 'system';
  stakeholderName?: string;
  stakeholderRole?: string;
  content: string;
  timestamp: string;
  toolTraces?: ToolTraceEntry[];
  telemetry?: MessageTelemetry;
}

export interface RequestSession {
  id: string;
  title: string;
  scenarioTag?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  classification: RequestClassification;
  classificationReason: string;
  classificationConfidence: number;
  classificationHistory: ClassificationRevision[];
  status: WorkflowStatus;
  missingInfo: string[];
  findings: string[];
  linkedPrdId?: string;
  linkedPrIds: string[];
  linkedTicketIds: string[];
  messages: AgentMessage[];
  totalLatencyMs: number;
  totalTokens: number;
  totalCostUsd: number;
}

export interface PrdConflict {
  id: string;
  field: string;
  existingAgreedDecision: string;
  existingSource: string;
  conflictingRequirement: string;
  conflictingSource: string;
  detectedAt: string;
  status: 'unresolved' | 'kept_existing' | 'adopted_new' | 'merged';
  resolutionNotes?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface PrdVersionSnapshot {
  version: number;
  updatedAt: string;
  updatedBy: string;
  summaryOfChanges: string;
}

export interface PrdDocument {
  id: string;
  sessionId: string;
  title: string;
  version: number;
  status: 'draft' | 'conflict_blocked' | 'pending_approval' | 'approved';
  businessProblem: string;
  affectedUsers: string[];
  proposedSolution: string;
  alternativesExplored: string[];
  existingCapabilitiesAndDependencies: string[];
  edgeCasesAndOpenQuestions: string[];
  acceptanceCriteria: string[];
  successMetrics: string[];
  agreedDecisions: Array<{
    id: string;
    decision: string;
    owner: string;
    agreedAt: string;
  }>;
  conflicts: PrdConflict[];
  approvalHistory: Array<{
    action: 'approved' | 'rejected' | 'requested_changes';
    actor: string;
    role: UserRole;
    notes: string;
    timestamp: string;
  }>;
  versions: PrdVersionSnapshot[];
  createdAt: string;
  updatedAt: string;
}

export interface TestCaseResult {
  name: string;
  suite: string;
  passed: boolean;
  durationMs: number;
  error?: string;
}

export interface TestSuiteRunResult {
  passed: boolean;
  total: number;
  passedCount: number;
  failedCount: number;
  results: TestCaseResult[];
  executedAt: string;
  againstPatch: boolean;
}

export interface PullRequestRecord {
  id: string;
  sessionId: string;
  title: string;
  description: string;
  filePath: string;
  originalCode: string;
  proposedCode: string;
  rootCause: string;
  status: 'draft' | 'tests_failed' | 'pending_review' | 'approved_merged' | 'rejected';
  testRun: TestSuiteRunResult;
  createdAt: string;
  updatedAt: string;
  reviewedBy?: string;
  reviewNotes?: string;
}

export interface TicketRecord {
  id: string;
  sessionId: string;
  title: string;
  type: 'bug' | 'feature' | 'enhancement' | 'ops_config' | 'escalation';
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  status:
    | 'open'
    | 'in_progress'
    | 'blocked'
    | 'pending_approval'
    | 'delivered_awaiting_validation'
    | 'validated_closed'
    | 'reopened';
  owner: string;
  requester: string;
  description: string;
  blockers: string[];
  dependencies: string[];
  pendingApprovals: string[];
  investigationDetails?: string;
  linkedPrdId?: string;
  linkedPrId?: string;
  followUpLog: Array<{
    timestamp: string;
    actor: string;
    note: string;
  }>;
  reopenCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeEntry {
  id: string;
  category: 'resolved_bug' | 'product_doc' | 'historical_prd' | 'org_rule';
  title: string;
  summary: string;
  details: string;
  tags: string[];
  authoritative: boolean;
  outdated?: boolean;
  supersededBy?: string;
  updatedAt: string;
}

export interface FeedbackEntry {
  id: string;
  sessionId?: string;
  originalDecision: string;
  humanCorrection: string;
  ruleToApplyFuture: string;
  submittedBy: string;
  submittedRole: UserRole;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  entityType: 'session' | 'prd' | 'pr' | 'ticket' | 'knowledge' | 'feedback' | 'sandbox' | 'eval';
  entityId: string;
  details: string;
}

export interface EvalCriterionResult {
  criterion: string;
  passed: boolean;
  notes: string;
}

export interface EvalCaseResult {
  caseId: string;
  title: string;
  prompt: string;
  passed: boolean;
  score: number;
  classificationActual: RequestClassification;
  toolsInvoked: string[];
  criteria: EvalCriterionResult[];
  latencyMs: number;
  tokens: number;
  costUsd: number;
  agentReplyPreview: string;
}

export interface EvalRunReport {
  id: string;
  runAt: string;
  model: string;
  totalCases: number;
  passedCases: number;
  overallScorePct: number;
  totalLatencyMs: number;
  totalCostUsd: number;
  results: EvalCaseResult[];
}

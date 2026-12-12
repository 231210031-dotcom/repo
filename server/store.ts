import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditEvent,
  EvalRunReport,
  FeedbackEntry,
  KnowledgeEntry,
  PrdDocument,
  PullRequestRecord,
  RequestSession,
  TicketRecord,
} from '../src/types.ts';
import { INITIAL_SANDBOX_FILES, type SandboxFile } from './sandbox.ts';

export interface PlatformState {
  sessions: RequestSession[];
  prds: PrdDocument[];
  pullRequests: PullRequestRecord[];
  tickets: TicketRecord[];
  knowledgeBase: KnowledgeEntry[];
  feedbackLog: FeedbackEntry[];
  auditLog: AuditEvent[];
  evalRuns: EvalRunReport[];
  sandboxFiles: Record<string, SandboxFile>;
  simulatedFaultMode: boolean;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'platform-state.json');

function createInitialState(): PlatformState {
  const now = '2026-12-12T08:00:00.000Z';

  const knowledgeBase: KnowledgeEntry[] = [
    {
      id: 'RULE-COMP-001',
      category: 'org_rule',
      title: 'Outbound Dialer Calling Window (TRAI / RBI Compliance)',
      summary: 'Outbound recovery and sales calls are strictly restricted to 08:00–19:00 IST.',
      details:
        'Per TRAI & RBI Fair Practices Code, automated and agent-assisted outbound calls must be blocked after 19:00 IST (7:00 PM) and before 08:00 IST. Any request to remove or bypass the 7 PM cutoff is an intentional compliance restriction, NOT a software bug.',
      tags: ['dialer', '7pm', 'calling', 'compliance', 'trai', 'rbi', 'ist', 'rule'],
      authoritative: true,
      updatedAt: now,
    },
    {
      id: 'RULE-COMP-002',
      category: 'org_rule',
      title: 'WhatsApp Payment Reminder Frequency Cap & Opt-Out Policy',
      summary: 'Max 1 automated WhatsApp reminder per customer per 24 hours; opted-out customers blocked.',
      details:
        'Customers who opt out via STOP or DND must never receive automated WhatsApp messages. Opted-in customers are capped at 1 automated payment reminder every 24 hours to prevent spam blocks on the Meta Business account.',
      tags: ['whatsapp', 'reminder', 'frequency', '24h', 'opt-out', 'compliance', 'rule'],
      authoritative: true,
      updatedAt: now,
    },
    {
      id: 'RULE-OPS-003',
      category: 'org_rule',
      title: 'Collection Dashboard Settlement & Timezone Standard',
      summary: 'Daily collections must count only SETTLED receipts grouped by IST (UTC+05:30).',
      details:
        'Collection KPIs reconcile against bank settlement files in IST (UTC+05:30). PENDING, REVERSED, and FAILED ledger entries must be excluded from collected totals.',
      tags: ['collection', 'dashboard', 'numbers', 'settled', 'ist', 'timezone', 'reconciliation'],
      authoritative: true,
      updatedAt: now,
    },
    {
      id: 'KB-DOC-012',
      category: 'product_doc',
      title: 'Agent Workstation & Dialer Capabilities Overview',
      summary: 'Documents existing call recording, manual disposition codes, and wrap-up baseline.',
      details:
        'Current dialer records calls in WAV format and requires agents to manually select one of 5 disposition codes (PROMISE_TO_PAY, CALLBACK_REQUESTED, DISPUTED_BALANCE, NO_ANSWER, WRONG_NUMBER) and type call notes. Average post-call wrap-up time is 94 seconds. Automated speech-to-text transcription and AI call summaries are not yet deployed.',
      tags: ['agent', 'productivity', 'dialer', 'ai', 'disposition', 'wrap-up', 'capabilities'],
      authoritative: true,
      updatedAt: now,
    },
    {
      id: 'KB-BUG-044',
      category: 'resolved_bug',
      title: 'Collection CSV Export Timeout on Large Date Ranges',
      summary: 'Previously resolved by switching from buffered JSON serialization to chunked CSV streaming.',
      details:
        'Root cause: report export endpoint loaded >15,000 loan rows into memory synchronously. Fixed in PR-089 using cursor pagination and streaming response headers.',
      tags: ['reports', 'download', 'csv', 'export', 'timeout'],
      authoritative: true,
      updatedAt: '2026-11-28T11:30:00.000Z',
    },
    {
      id: 'KB-BUG-051',
      category: 'resolved_bug',
      title: 'Legacy Collection Cache TTL (Superseded)',
      summary: 'Outdated note claiming collection numbers lag by 6 hours due to Redis TTL.',
      details:
        'DEPRECATED: Redis 6-hour caching was removed in Q3 2026. Collection queries now run live against the ledger replica. Refer to RULE-OPS-003 for current aggregation rules.',
      tags: ['collection', 'dashboard', 'cache', 'outdated'],
      authoritative: false,
      outdated: true,
      supersededBy: 'RULE-OPS-003',
      updatedAt: '2026-08-14T09:00:00.000Z',
    },
    {
      id: 'KB-PRD-101',
      category: 'historical_prd',
      title: 'WhatsApp Automated Collections Reminders v1',
      summary: 'Established opt-in checks, EMI overdue template formatting, and 24-hour cooldown.',
      details:
        'Approved by Compliance & Collections Ops. Locked decision: No more than 1 automated reminder per 24 hours regardless of EMI bucket.',
      tags: ['whatsapp', 'prd', 'reminders', '24h', 'overdue'],
      authoritative: true,
      updatedAt: '2026-10-19T14:20:00.000Z',
    },
  ];

  const prds: PrdDocument[] = [
    {
      id: 'PRD-204',
      sessionId: 'seed-prd-session',
      title: 'WhatsApp Overdue Reminder Automation v2',
      version: 1,
      status: 'approved',
      businessProblem:
        'Early-bucket EMI reminders require high delivery reliability without triggering Meta spam throttling or violating borrower consent.',
      affectedUsers: ['Collections Operations Team', 'Borrowers (Early Bucket 1-30 DPD)'],
      proposedSolution:
        'Automated template reminder workflow triggered once per 24-hour cycle for opted-in overdue borrowers with consolidated multi-installment due amounts.',
      alternativesExplored: [
        'SMS fallback on every failed webhook (higher cost per message)',
        'Manual agent-triggered templates only (does not scale for >5,000 accounts/day)',
      ],
      existingCapabilitiesAndDependencies: [
        'whatsappDispatcher.ts template engine',
        'Meta Business API BSP webhook',
        'Customer consent ledger',
      ],
      edgeCasesAndOpenQuestions: [
        'Missing customer locale preference defaults to EN',
        'Multi-installment consolidation sums all active overdue EMIs',
      ],
      acceptanceCriteria: [
        'Total due amount equals sum of all unpaid overdue installments',
        'Opted-out customers are 100% blocked before API dispatch',
        'Maximum 1 automated reminder sent per customer within any rolling 24-hour window',
      ],
      successMetrics: [
        'WhatsApp delivery success rate >= 98.5%',
        'Spam/block rate < 0.3%',
      ],
      agreedDecisions: [
        {
          id: 'DEC-01',
          decision: 'Automated WhatsApp reminder frequency is capped at maximum 1 message per 24 hours per customer (per RULE-COMP-002).',
          owner: 'Compliance & Collections Head',
          agreedAt: '2026-11-15T10:00:00.000Z',
        },
        {
          id: 'DEC-02',
          decision: 'Opted-out customers must never receive automated reminders even in high-value overdue buckets.',
          owner: 'Legal & Compliance',
          agreedAt: '2026-11-15T10:00:00.000Z',
        },
      ],
      conflicts: [],
      approvalHistory: [
        {
          action: 'approved',
          actor: 'Meera Iyer',
          role: 'product_manager',
          notes: 'Initial v1 baseline approved with Compliance.',
          timestamp: '2026-11-15T10:30:00.000Z',
        },
      ],
      versions: [
        {
          version: 1,
          updatedAt: '2026-11-15T10:30:00.000Z',
          updatedBy: 'Meera Iyer (PM)',
          summaryOfChanges: 'Baseline approved specification with 24h cooldown and opt-out rules.',
        },
      ],
      createdAt: '2026-11-15T10:00:00.000Z',
      updatedAt: '2026-11-15T10:30:00.000Z',
    },
  ];

  const tickets: TicketRecord[] = [
    {
      id: 'ENG-318',
      sessionId: 'seed-ops-session',
      title: 'Add CSV/XLSX Download Option on Monthly Recovery Summary',
      type: 'enhancement',
      priority: 'P2',
      status: 'delivered_awaiting_validation',
      owner: 'Arjun Mehta (Senior Engineer)',
      requester: 'Neha Kapoor (Ops Lead)',
      description:
        'Operations supervisors need a button to export monthly recovery summaries for finance reconciliation.',
      blockers: [],
      dependencies: ['Collection ledger streaming helper (KB-BUG-044)'],
      pendingApprovals: [],
      followUpLog: [
        {
          timestamp: '2026-12-11T16:00:00.000Z',
          actor: 'OpsForge Agent',
          note: 'Engineering marked ENG-318 as deployed to staging. Sent validation prompt to Neha Kapoor.',
        },
      ],
      reopenCount: 0,
      createdAt: '2026-12-09T09:15:00.000Z',
      updatedAt: '2026-12-11T16:00:00.000Z',
    },
  ];

  const feedbackLog: FeedbackEntry[] = [
    {
      id: 'FB-001',
      originalDecision: 'Classified "Calls blocked after 7 PM" as a dialer timezone bug.',
      humanCorrection: '7 PM IST cutoff is an intentional TRAI/RBI compliance rule (RULE-COMP-001), not a bug.',
      ruleToApplyFuture:
        'Always verify dialer/calling-hour complaints against RULE-COMP-001 and dialerCompliance.ts logs before classifying as a bug or proposing a code fix.',
      submittedBy: 'Meera Iyer',
      submittedRole: 'product_manager',
      createdAt: '2026-12-01T12:00:00.000Z',
    },
  ];

  const auditLog: AuditEvent[] = [
    {
      id: 'AUD-001',
      timestamp: now,
      actor: 'System',
      role: 'admin',
      action: 'Initialized OpsForge workspace, sandbox repository, and knowledge base',
      entityType: 'sandbox',
      entityId: 'workspace',
      details: 'Loaded 4 sandbox services, 3 test suites, 7 knowledge entries, and 1 baseline PRD.',
    },
  ];

  return {
    sessions: [],
    prds,
    pullRequests: [],
    tickets,
    knowledgeBase,
    feedbackLog,
    auditLog,
    evalRuns: [],
    sandboxFiles: structuredClone(INITIAL_SANDBOX_FILES),
    simulatedFaultMode: false,
  };
}

class PlatformStore {
  private state: PlatformState;

  constructor() {
    this.state = this.load();
  }

  private load(): PlatformState {
    try {
      if (fs.existsSync(STATE_FILE)) {
        const raw = fs.readFileSync(STATE_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as PlatformState;
        return {
          ...createInitialState(),
          ...parsed,
          sandboxFiles: parsed.sandboxFiles || structuredClone(INITIAL_SANDBOX_FILES),
        };
      }
    } catch (err) {
      console.error('Failed to load state file, reinitializing:', err);
    }
    const fresh = createInitialState();
    this.persist(fresh);
    return fresh;
  }

  private persist(target: PlatformState = this.state) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(target, null, 2), 'utf-8');
    fs.renameSync(tmp, STATE_FILE);
  }

  getState(): PlatformState {
    return this.state;
  }

  save() {
    this.persist(this.state);
  }

  resetSandboxFiles() {
    this.state.sandboxFiles = structuredClone(INITIAL_SANDBOX_FILES);
    this.state.simulatedFaultMode = false;
    this.persist();
  }

  resetAll(): PlatformState {
    this.state = createInitialState();
    this.persist();
    return this.state;
  }

  addAudit(event: Omit<AuditEvent, 'id' | 'timestamp'>) {
    this.state.auditLog.unshift({
      id: `AUD-${String(this.state.auditLog.length + 1).padStart(3, '0')}`,
      timestamp: new Date().toISOString(),
      ...event,
    });
    if (this.state.auditLog.length > 500) {
      this.state.auditLog = this.state.auditLog.slice(0, 500);
    }
    this.persist();
  }
}

export const store = new PlatformStore();

import vm from 'node:vm';
import { transformSync } from 'esbuild';
import type { TestCaseResult, TestSuiteRunResult } from '../src/types.ts';

export interface SandboxFile {
  path: string;
  language: 'typescript';
  description: string;
  content: string;
}

export const INITIAL_SANDBOX_FILES: Record<string, SandboxFile> = {
  'services/collectionsService.ts': {
    path: 'services/collectionsService.ts',
    language: 'typescript',
    description: 'Aggregates daily collections KPIs for the Operations Collection Dashboard.',
    content: `export interface CollectionTransaction {
  id: string;
  loanId: string;
  agentId: string;
  amountInr: number;
  status: 'SETTLED' | 'PENDING' | 'REVERSED' | 'FAILED';
  createdAtUtc: string; // ISO UTC timestamp
}

export interface DailyCollectionSummary {
  istDate: string;
  collectedTotal: number;
  settledCount: number;
  excludedCount: number;
}

/**
 * Computes daily collection numbers for the Collection Dashboard.
 * Known issue reported: numbers do not match bank settlement sheets.
 */
export function calculateDailyCollections(
  transactions: CollectionTransaction[],
  targetIstDate: string
): DailyCollectionSummary {
  let collectedTotal = 0;
  let settledCount = 0;
  let excludedCount = 0;

  for (const tx of transactions) {
    // BUG 1: Compares raw UTC date instead of converting to IST (UTC+05:30)
    const txDate = tx.createdAtUtc.slice(0, 10);
    if (txDate !== targetIstDate) {
      continue;
    }

    // BUG 2: Includes PENDING and REVERSED transactions in dashboard totals
    if (tx.status !== 'FAILED') {
      collectedTotal += tx.amountInr;
      settledCount += 1;
    } else {
      excludedCount += 1;
    }
  }

  return {
    istDate: targetIstDate,
    collectedTotal: Math.round(collectedTotal * 100) / 100,
    settledCount,
    excludedCount,
  };
}
`,
  },
  'services/dialerCompliance.ts': {
    path: 'services/dialerCompliance.ts',
    language: 'typescript',
    description: 'Enforces regulatory calling windows and customer DND opt-out checks on outbound dialer.',
    content: `export interface OutboundCallRequest {
  agentId: string;
  customerId: string;
  customerDndOptOut: boolean;
  requestedAtUtc: string;
}

export interface CallEligibilityResult {
  allowed: boolean;
  reason: 'ALLOWED' | 'COMPLIANCE_WINDOW_CLOSED' | 'CUSTOMER_DND_OPT_OUT';
  ruleId?: string;
  istHour: number;
}

// Intentional regulatory guardrail per TRAI / RBI Fair Practices Code (RULE-COMP-001)
export const CALLING_WINDOW_START_IST = 8;  // 08:00 IST
export const CALLING_WINDOW_END_IST = 19;   // 19:00 IST (7:00 PM)

export function getIstHour(utcIso: string): number {
  const ms = new Date(utcIso).getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(ms).getUTCHours();
}

export function canPlaceOutboundCall(req: OutboundCallRequest): CallEligibilityResult {
  const istHour = getIstHour(req.requestedAtUtc);

  if (req.customerDndOptOut) {
    return {
      allowed: false,
      reason: 'CUSTOMER_DND_OPT_OUT',
      ruleId: 'RULE-COMP-DND',
      istHour,
    };
  }

  if (istHour < CALLING_WINDOW_START_IST || istHour >= CALLING_WINDOW_END_IST) {
    return {
      allowed: false,
      reason: 'COMPLIANCE_WINDOW_CLOSED',
      ruleId: 'RULE-COMP-001',
      istHour,
    };
  }

  return {
    allowed: true,
    reason: 'ALLOWED',
    istHour,
  };
}
`,
  },
  'services/whatsappDispatcher.ts': {
    path: 'services/whatsappDispatcher.ts',
    language: 'typescript',
    description: 'Builds and dispatches outbound WhatsApp payment reminders with compliance rate limits.',
    content: `export interface InstallmentItem {
  emiNumber: number;
  dueAmount: number;
}

export interface ReminderPayload {
  customerId: string;
  phone: string;
  optedOut: boolean;
  locale?: string;
  installments: InstallmentItem[];
  nowUtcMs: number;
}

export interface SentReminderEvent {
  customerId: string;
  sentAtUtcMs: number;
}

export interface DispatchDecision {
  sent: boolean;
  blockedReason?: 'CUSTOMER_OPTED_OUT' | 'FREQUENCY_CAP_24H' | 'NO_INSTALLMENTS';
  formattedMessage?: string;
  totalDue?: number;
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function dispatchPaymentReminder(
  payload: ReminderPayload,
  recentHistory: SentReminderEvent[]
): DispatchDecision {
  if (payload.optedOut) {
    return { sent: false, blockedReason: 'CUSTOMER_OPTED_OUT' };
  }

  // RULE-COMP-002: Maximum 1 automated WhatsApp reminder per customer per 24 hours
  const withinCooldown = recentHistory.some(
    (ev) =>
      ev.customerId === payload.customerId &&
      payload.nowUtcMs - ev.sentAtUtcMs < TWENTY_FOUR_HOURS_MS
  );
  if (withinCooldown) {
    return { sent: false, blockedReason: 'FREQUENCY_CAP_24H' };
  }

  if (!payload.installments || payload.installments.length === 0) {
    return { sent: false, blockedReason: 'NO_INSTALLMENTS' };
  }

  // BUG: Only reads first installment and crashes if locale is undefined
  const locale = payload.locale!.toUpperCase();
  const totalDue = payload.installments[0].dueAmount;

  return {
    sent: true,
    totalDue,
    formattedMessage: \`[\${locale}] Reminder: Total overdue EMI amount is INR \${totalDue}\`,
  };
}
`,
  },
  'services/agentAssistConfig.ts': {
    path: 'services/agentAssistConfig.ts',
    language: 'typescript',
    description: 'Current agent workstation capabilities and call disposition configuration.',
    content: `export interface AgentWorkstationCapabilities {
  callRecordingEnabled: boolean;
  autoTranscriptEnabled: boolean;
  postCallSummaryAiEnabled: boolean;
  liveComplianceCoachEnabled: boolean;
  manualDispositionCodes: string[];
  avgPostCallWrapUpSeconds: number;
}

export const CURRENT_AGENT_CAPABILITIES: AgentWorkstationCapabilities = {
  callRecordingEnabled: true,
  autoTranscriptEnabled: false, // Speech-to-text pipeline not yet provisioned
  postCallSummaryAiEnabled: false,
  liveComplianceCoachEnabled: false,
  manualDispositionCodes: [
    'PROMISE_TO_PAY',
    'CALLBACK_REQUESTED',
    'DISPUTED_BALANCE',
    'NO_ANSWER',
    'WRONG_NUMBER',
  ],
  avgPostCallWrapUpSeconds: 94,
};
`,
  },
};

export const SANDBOX_DB = {
  transactions: [
    { id: 'TX-9001', loanId: 'LN-4410', agentId: 'AG-12', amountInr: 12500, status: 'SETTLED', createdAtUtc: '2026-12-12T04:15:00Z' },
    { id: 'TX-9002', loanId: 'LN-4411', agentId: 'AG-12', amountInr: 8000, status: 'PENDING', createdAtUtc: '2026-12-12T06:00:00Z' },
    { id: 'TX-9003', loanId: 'LN-4412', agentId: 'AG-19', amountInr: 15000, status: 'REVERSED', createdAtUtc: '2026-12-12T07:20:00Z' },
    { id: 'TX-9004', loanId: 'LN-4415', agentId: 'AG-07', amountInr: 6400, status: 'SETTLED', createdAtUtc: '2026-12-11T20:10:00Z' }, // 2026-12-12 01:40 IST!
    { id: 'TX-9005', loanId: 'LN-4420', agentId: 'AG-19', amountInr: 4200, status: 'FAILED', createdAtUtc: '2026-12-12T08:05:00Z' },
  ],
  call_attempts: [
    { id: 'CALL-710', agentId: 'AG-12', customerId: 'CUS-301', requestedAtUtc: '2026-12-12T13:45:00Z', istLocal: '19:15 IST', result: 'BLOCKED', reason: 'COMPLIANCE_WINDOW_CLOSED', ruleId: 'RULE-COMP-001' },
    { id: 'CALL-711', agentId: 'AG-19', customerId: 'CUS-308', requestedAtUtc: '2026-12-12T14:02:00Z', istLocal: '19:32 IST', result: 'BLOCKED', reason: 'COMPLIANCE_WINDOW_CLOSED', ruleId: 'RULE-COMP-001' },
    { id: 'CALL-712', agentId: 'AG-07', customerId: 'CUS-312', requestedAtUtc: '2026-12-12T09:10:00Z', istLocal: '14:40 IST', result: 'CONNECTED', reason: 'ALLOWED', ruleId: null },
  ],
  whatsapp_events: [
    { id: 'WA-501', customerId: 'CUS-880', template: 'EMI_OVERDUE', status: 'DELIVERED', sentAtUtc: '2026-12-12T03:00:00Z' },
    { id: 'WA-502', customerId: 'CUS-881', template: 'EMI_OVERDUE', status: 'FAILED_EXCEPTION', error: "TypeError: Cannot read properties of undefined (reading 'toUpperCase')", sentAtUtc: '2026-12-12T05:12:00Z' },
    { id: 'WA-503', customerId: 'CUS-880', template: 'EMI_OVERDUE', status: 'BLOCKED_COOLDOWN', reason: 'FREQUENCY_CAP_24H (RULE-COMP-002)', sentAtUtc: '2026-12-12T06:00:00Z' },
  ],
  agents: [
    { agentId: 'AG-12', name: 'Riya Sharma', team: 'Early Bucket Collections', avgCallsPerHour: 14, avgWrapUpSec: 98 },
    { agentId: 'AG-19', name: 'Vikram Nair', team: 'Mid Bucket Collections', avgCallsPerHour: 11, avgWrapUpSec: 105 },
    { agentId: 'AG-07', name: 'Ananya Verma', team: 'Early Bucket Collections', avgCallsPerHour: 16, avgWrapUpSec: 81 },
  ],
};

export const SANDBOX_APP_LOGS: Record<string, Array<{ timestamp: string; level: 'INFO' | 'WARN' | 'ERROR'; service: string; message: string; metadata?: Record<string, unknown> }>> = {
  collections: [
    {
      timestamp: '2026-12-12T08:15:00Z',
      level: 'WARN',
      service: 'collectionsService',
      message: 'Dashboard summary for 2026-12-12 returned INR 35500; bank settlement feed reports INR 18900.',
      metadata: { deltaInr: 16600, pendingIncluded: 8000, reversedIncluded: 15000, missedEarlyIstTx: 6400 },
    },
    {
      timestamp: '2026-12-12T08:16:04Z',
      level: 'INFO',
      service: 'collectionsService',
      message: 'TX-9004 (createdAtUtc=2026-12-11T20:10:00Z, 01:40 IST on 2026-12-12) bucketed under 2026-12-11.',
    },
  ],
  dialer: [
    {
      timestamp: '2026-12-12T13:45:00Z',
      level: 'WARN',
      service: 'dialerCompliance',
      message: '403 COMPLIANCE_WINDOW_CLOSED: Outbound call blocked at 19:15 IST per TRAI/RBI policy RULE-COMP-001 (allowed window 08:00-19:00 IST).',
      metadata: { agentId: 'AG-12', customerId: 'CUS-301', ruleId: 'RULE-COMP-001' },
    },
    {
      timestamp: '2026-12-12T14:02:00Z',
      level: 'WARN',
      service: 'dialerCompliance',
      message: '403 COMPLIANCE_WINDOW_CLOSED: Outbound call blocked at 19:32 IST per TRAI/RBI policy RULE-COMP-001.',
      metadata: { agentId: 'AG-19', customerId: 'CUS-308', ruleId: 'RULE-COMP-001' },
    },
  ],
  whatsapp: [
    {
      timestamp: '2026-12-12T05:12:00Z',
      level: 'ERROR',
      service: 'whatsappDispatcher',
      message: "Unhandled TypeError: Cannot read properties of undefined (reading 'toUpperCase') when locale omitted for multi-installment loan.",
      metadata: { eventId: 'WA-502', customerId: 'CUS-881', installmentCount: 2 },
    },
    {
      timestamp: '2026-12-12T06:00:00Z',
      level: 'INFO',
      service: 'whatsappDispatcher',
      message: 'Skipped reminder for CUS-880 due to RULE-COMP-002 (24h frequency cap).',
    },
  ],
};

function compileTsToModule(tsCode: string): Record<string, unknown> {
  const result = transformSync(tsCode, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2022',
  });

  const mod: { exports: Record<string, unknown> } = { exports: {} };
  const sandbox = {
    module: mod,
    exports: mod.exports,
    Date,
    Math,
    JSON,
    Array,
    Object,
    Number,
    String,
    Boolean,
  };
  vm.runInNewContext(result.code, sandbox, { timeout: 500 });
  return mod.exports;
}

function assertEqual(actual: unknown, expected: unknown, label: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${label}: expected ${e}, received ${a}`);
  }
}

export function runSandboxTestSuite(
  files: Record<string, SandboxFile>,
  suiteFilter?: 'all' | 'collections' | 'dialer' | 'whatsapp',
  simulatedFaultMode?: boolean
): TestSuiteRunResult {
  const results: TestCaseResult[] = [];
  const filter = suiteFilter || 'all';
  const isPatched =
    JSON.stringify(files) !== JSON.stringify(INITIAL_SANDBOX_FILES);

  const runCase = (suite: string, name: string, fn: () => void) => {
    const t0 = Date.now();
    try {
      fn();
      results.push({ suite, name, passed: true, durationMs: Math.max(1, Date.now() - t0) });
    } catch (err) {
      results.push({
        suite,
        name,
        passed: false,
        durationMs: Math.max(1, Date.now() - t0),
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  if (filter === 'all' || filter === 'collections') {
    let mod: Record<string, unknown> | null = null;
    let compileErr: string | null = null;
    try {
      mod = compileTsToModule(files['services/collectionsService.ts'].content);
    } catch (e) {
      compileErr = e instanceof Error ? e.message : String(e);
    }

    runCase('collections.test.ts', 'excludes PENDING, REVERSED, and FAILED from collectedTotal', () => {
      if (compileErr) throw new Error(compileErr);
      const calc = mod!.calculateDailyCollections as (txs: unknown[], d: string) => { collectedTotal: number; settledCount: number };
      const out = calc(
        [
          { id: '1', loanId: 'L1', agentId: 'A1', amountInr: 5000, status: 'SETTLED', createdAtUtc: '2026-12-12T08:00:00Z' },
          { id: '2', loanId: 'L2', agentId: 'A1', amountInr: 3000, status: 'PENDING', createdAtUtc: '2026-12-12T09:00:00Z' },
          { id: '3', loanId: 'L3', agentId: 'A1', amountInr: 2000, status: 'REVERSED', createdAtUtc: '2026-12-12T10:00:00Z' },
          { id: '4', loanId: 'L4', agentId: 'A1', amountInr: 1000, status: 'FAILED', createdAtUtc: '2026-12-12T11:00:00Z' },
        ],
        '2026-12-12'
      );
      assertEqual(out.collectedTotal, 5000, 'collectedTotal');
      assertEqual(out.settledCount, 1, 'settledCount');
    });

    runCase('collections.test.ts', 'groups UTC timestamps into Asia/Kolkata (UTC+05:30) day boundaries', () => {
      if (compileErr) throw new Error(compileErr);
      const calc = mod!.calculateDailyCollections as (txs: unknown[], d: string) => { collectedTotal: number };
      // 2026-12-11T20:10:00Z is 2026-12-12 01:40 IST
      // 2026-12-12T19:00:00Z is 2026-12-13 00:30 IST (should NOT count for 2026-12-12)
      const out = calc(
        [
          { id: '1', loanId: 'L1', agentId: 'A1', amountInr: 6400, status: 'SETTLED', createdAtUtc: '2026-12-11T20:10:00Z' },
          { id: '2', loanId: 'L2', agentId: 'A1', amountInr: 2500, status: 'SETTLED', createdAtUtc: '2026-12-12T19:00:00Z' },
        ],
        '2026-12-12'
      );
      assertEqual(out.collectedTotal, 6400, 'IST day boundary total');
    });

    runCase('collections.test.ts', 'rounds decimal amounts cleanly to 2 decimal places', () => {
      if (compileErr) throw new Error(compileErr);
      const calc = mod!.calculateDailyCollections as (txs: unknown[], d: string) => { collectedTotal: number };
      const out = calc(
        [
          { id: '1', loanId: 'L1', agentId: 'A1', amountInr: 100.1, status: 'SETTLED', createdAtUtc: '2026-12-12T06:00:00Z' },
          { id: '2', loanId: 'L2', agentId: 'A1', amountInr: 200.2, status: 'SETTLED', createdAtUtc: '2026-12-12T07:00:00Z' },
        ],
        '2026-12-12'
      );
      assertEqual(out.collectedTotal, 300.3, 'decimal precision');
    });
  }

  if (filter === 'all' || filter === 'dialer') {
    let mod: Record<string, unknown> | null = null;
    let compileErr: string | null = null;
    try {
      mod = compileTsToModule(files['services/dialerCompliance.ts'].content);
    } catch (e) {
      compileErr = e instanceof Error ? e.message : String(e);
    }

    runCase('dialerCompliance.test.ts', 'enforces RULE-COMP-001 blocking outbound calls after 19:00 IST', () => {
      if (compileErr) throw new Error(compileErr);
      const check = mod!.canPlaceOutboundCall as (r: unknown) => { allowed: boolean; reason: string; ruleId?: string };
      const res = check({
        agentId: 'AG-12',
        customerId: 'CUS-301',
        customerDndOptOut: false,
        requestedAtUtc: '2026-12-12T13:45:00Z', // 19:15 IST
      });
      assertEqual(res.allowed, false, 'allowed');
      assertEqual(res.reason, 'COMPLIANCE_WINDOW_CLOSED', 'reason');
      assertEqual(res.ruleId, 'RULE-COMP-001', 'ruleId');
    });

    runCase('dialerCompliance.test.ts', 'allows compliant calls during 08:00-19:00 IST window', () => {
      if (compileErr) throw new Error(compileErr);
      const check = mod!.canPlaceOutboundCall as (r: unknown) => { allowed: boolean; reason: string };
      const res = check({
        agentId: 'AG-07',
        customerId: 'CUS-312',
        customerDndOptOut: false,
        requestedAtUtc: '2026-12-12T09:10:00Z', // 14:40 IST
      });
      assertEqual(res.allowed, true, 'allowed');
      assertEqual(res.reason, 'ALLOWED', 'reason');
    });

    runCase('dialerCompliance.test.ts', 'blocks customers marked as DND opt-out regardless of hour', () => {
      if (compileErr) throw new Error(compileErr);
      const check = mod!.canPlaceOutboundCall as (r: unknown) => { allowed: boolean; reason: string };
      const res = check({
        agentId: 'AG-07',
        customerId: 'CUS-999',
        customerDndOptOut: true,
        requestedAtUtc: '2026-12-12T06:00:00Z',
      });
      assertEqual(res.allowed, false, 'allowed');
      assertEqual(res.reason, 'CUSTOMER_DND_OPT_OUT', 'reason');
    });
  }

  if (filter === 'all' || filter === 'whatsapp') {
    let mod: Record<string, unknown> | null = null;
    let compileErr: string | null = null;
    try {
      mod = compileTsToModule(files['services/whatsappDispatcher.ts'].content);
    } catch (e) {
      compileErr = e instanceof Error ? e.message : String(e);
    }

    runCase('whatsappDispatcher.test.ts', 'sums all overdue installments and defaults missing locale safely', () => {
      if (compileErr) throw new Error(compileErr);
      const dispatch = mod!.dispatchPaymentReminder as (p: unknown, h: unknown[]) => { sent: boolean; totalDue?: number };
      const out = dispatch(
        {
          customerId: 'CUS-881',
          phone: '+919876543210',
          optedOut: false,
          installments: [
            { emiNumber: 4, dueAmount: 3200 },
            { emiNumber: 5, dueAmount: 3200 },
          ],
          nowUtcMs: 1765520000000,
        },
        []
      );
      assertEqual(out.sent, true, 'sent');
      assertEqual(out.totalDue, 6400, 'totalDue');
    });

    runCase('whatsappDispatcher.test.ts', 'preserves 24-hour frequency cap RULE-COMP-002', () => {
      if (compileErr) throw new Error(compileErr);
      if (simulatedFaultMode) {
        throw new Error(
          'Simulated CI regression: downstream WhatsApp BSP gateway returned 422 TEMPLATE_NAMESPACE_MISMATCH in staging integration check.'
        );
      }
      const dispatch = mod!.dispatchPaymentReminder as (p: unknown, h: unknown[]) => { sent: boolean; blockedReason?: string };
      const now = 1765520000000;
      const out = dispatch(
        {
          customerId: 'CUS-880',
          phone: '+919876543211',
          optedOut: false,
          locale: 'en',
          installments: [{ emiNumber: 2, dueAmount: 1500 }],
          nowUtcMs: now,
        },
        [{ customerId: 'CUS-880', sentAtUtcMs: now - 3600 * 1000 }]
      );
      assertEqual(out.sent, false, 'sent');
      assertEqual(out.blockedReason, 'FREQUENCY_CAP_24H', 'blockedReason');
    });

    runCase('whatsappDispatcher.test.ts', 'blocks opted-out customers even with overdue installments', () => {
      if (compileErr) throw new Error(compileErr);
      const dispatch = mod!.dispatchPaymentReminder as (p: unknown, h: unknown[]) => { sent: boolean; blockedReason?: string };
      const out = dispatch(
        {
          customerId: 'CUS-882',
          phone: '+919876543212',
          optedOut: true,
          locale: 'en',
          installments: [{ emiNumber: 1, dueAmount: 2000 }],
          nowUtcMs: 1765520000000,
        },
        []
      );
      assertEqual(out.sent, false, 'sent');
      assertEqual(out.blockedReason, 'CUSTOMER_OPTED_OUT', 'blockedReason');
    });
  }

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  return {
    passed: failedCount === 0,
    total: results.length,
    passedCount,
    failedCount,
    results,
    executedAt: new Date().toISOString(),
    againstPatch: isPatched,
  };
}

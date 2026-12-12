import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';
import type {
  AgentMessage,
  PrdDocument,
  PullRequestRecord,
  RequestClassification,
  RequestSession,
  TicketRecord,
  ToolTraceEntry,
  WorkflowStatus,
} from '../src/types.ts';
import {
  SANDBOX_APP_LOGS,
  SANDBOX_DB,
  runSandboxTestSuite,
  type SandboxFile,
} from './sandbox.ts';
import { store } from './store.ts';

const MODEL_ID = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const AGENT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'search_knowledge_base',
    description:
      'Search historical PRDs, resolved bugs, product documentation, organisation compliance rules (e.g., TRAI/RBI rules), and human feedback corrections. Always check this to detect duplicates, org rules, or outdated notes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Keywords or topic to search across knowledge entries and existing PRDs.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'read_app_logs',
    description:
      'Inspect sandbox application logs for a specific service (collections, dialer, whatsapp, or all).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        service: {
          type: Type.STRING,
          description: 'Service name: collections, dialer, whatsapp, or all.',
        },
      },
      required: ['service'],
    },
  },
  {
    name: 'query_sandbox_db',
    description:
      'Query sandbox database tables (transactions, call_attempts, whatsapp_events, agents) to inspect real records and reproduce issues.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        table: {
          type: Type.STRING,
          description: 'Table name: transactions, call_attempts, whatsapp_events, or agents.',
        },
        statusFilter: {
          type: Type.STRING,
          description: 'Optional status filter value.',
        },
      },
      required: ['table'],
    },
  },
  {
    name: 'read_sandbox_file',
    description:
      'Read the source code of a sandbox service file (e.g. services/collectionsService.ts, services/dialerCompliance.ts, services/whatsappDispatcher.ts, services/agentAssistConfig.ts).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        filePath: {
          type: Type.STRING,
          description: 'Relative path inside the sandbox.',
        },
      },
      required: ['filePath'],
    },
  },
  {
    name: 'run_sandbox_tests',
    description:
      'Execute the real sandbox TypeScript unit test suite. Optionally pass a proposed filePath and proposedCode to validate a fix before creating a pull request.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        suite: {
          type: Type.STRING,
          description: 'Test suite filter: all, collections, dialer, or whatsapp.',
        },
        filePath: {
          type: Type.STRING,
          description: 'Optional sandbox file path to test with proposedCode.',
        },
        proposedCode: {
          type: Type.STRING,
          description: 'Optional full updated TypeScript source code to test in-memory.',
        },
      },
      required: ['suite'],
    },
  },
  {
    name: 'create_pull_request',
    description:
      'Create a Pull Request for human engineer review after investigating a bug and running sandbox tests. Never merges automatically to production.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Concise PR title.' },
        description: { type: Type.STRING, description: 'Summary of fix and verification.' },
        filePath: { type: Type.STRING, description: 'Target sandbox file path.' },
        proposedCode: { type: Type.STRING, description: 'Complete proposed TypeScript file content.' },
        rootCause: { type: Type.STRING, description: 'Root cause explanation backed by logs/DB.' },
      },
      required: ['title', 'description', 'filePath', 'proposedCode', 'rootCause'],
    },
  },
  {
    name: 'record_classification',
    description:
      'Record or revise the request classification and workflow status based on gathered context and investigation evidence.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        classification: {
          type: Type.STRING,
          description:
            'One of: bug, new_feature, enhancement, config_or_ops, compliance_restriction, duplicate.',
        },
        reason: {
          type: Type.STRING,
          description: 'Clear rationale citing specific evidence.',
        },
        confidence: {
          type: Type.NUMBER,
          description: 'Confidence score between 0 and 1.',
        },
        workflowStatus: {
          type: Type.STRING,
          description:
            'One of: gathering_context, investigating, awaiting_clarification, awaiting_approval, conflict_detected, escalated, resolved_pending_validation, closed.',
        },
        missingInfo: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of remaining open questions or missing context items.',
        },
        findings: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Key verified facts and investigation findings.',
        },
      },
      required: ['classification', 'reason', 'confidence', 'workflowStatus'],
    },
  },
  {
    name: 'upsert_prd',
    description:
      'Create or evolve an implementation-ready PRD. Automatically checks against locked agreedDecisions; refuses silent overwrite if a contradiction exists.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        prdId: {
          type: Type.STRING,
          description: 'Optional existing PRD ID (e.g., PRD-204) to update. Omit to create new.',
        },
        title: { type: Type.STRING, description: 'PRD title.' },
        businessProblem: { type: Type.STRING, description: 'Underlying business problem.' },
        affectedUsers: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Affected user personas.',
        },
        proposedSolution: { type: Type.STRING, description: 'Proposed product solution.' },
        alternativesExplored: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Alternative options considered.',
        },
        existingCapabilitiesAndDependencies: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Existing system capabilities and dependencies.',
        },
        edgeCasesAndOpenQuestions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Edge cases and unanswered questions.',
        },
        acceptanceCriteria: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Testable acceptance criteria.',
        },
        successMetrics: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Measurable success metrics.',
        },
        newAgreedDecision: {
          type: Type.STRING,
          description: 'Optional newly agreed decision to lock into PRD history.',
        },
        summaryOfChanges: {
          type: Type.STRING,
          description: 'Brief summary of what changed in this PRD revision.',
        },
        readyForApproval: {
          type: Type.BOOLEAN,
          description: 'True if sufficiently complete for PM stakeholder approval.',
        },
      },
      required: ['title', 'businessProblem', 'proposedSolution', 'summaryOfChanges'],
    },
  },
  {
    name: 'flag_prd_conflict',
    description:
      'Flag a formal conflict when a stakeholder requirement contradicts an existing agreed decision or compliance policy. Never silently overwrite agreed requirements.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        prdId: { type: Type.STRING, description: 'Target PRD ID (e.g., PRD-204).' },
        field: { type: Type.STRING, description: 'PRD section or requirement area in conflict.' },
        existingAgreedDecision: {
          type: Type.STRING,
          description: 'The exact previously agreed decision or org policy.',
        },
        existingSource: {
          type: Type.STRING,
          description: 'Who agreed to the existing rule or policy ID.',
        },
        conflictingRequirement: {
          type: Type.STRING,
          description: 'The new contradictory requirement raised.',
        },
        conflictingSource: {
          type: Type.STRING,
          description: 'The stakeholder who raised the conflicting input.',
        },
      },
      required: [
        'prdId',
        'field',
        'existingAgreedDecision',
        'existingSource',
        'conflictingRequirement',
        'conflictingSource',
      ],
    },
  },
  {
    name: 'create_or_update_ticket',
    description:
      'Create an actionable engineering/ops/escalation ticket or update an existing ticket with blockers, dependencies, or status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ticketId: { type: Type.STRING, description: 'Optional existing ticket ID to update.' },
        title: { type: Type.STRING, description: 'Ticket title.' },
        type: {
          type: Type.STRING,
          description: 'One of: bug, feature, enhancement, ops_config, escalation.',
        },
        priority: { type: Type.STRING, description: 'P0, P1, P2, or P3.' },
        status: {
          type: Type.STRING,
          description:
            'open, in_progress, blocked, pending_approval, delivered_awaiting_validation, validated_closed, reopened.',
        },
        owner: { type: Type.STRING, description: 'Assigned owner or team.' },
        description: { type: Type.STRING, description: 'Detailed ticket body.' },
        blockers: { type: Type.ARRAY, items: { type: Type.STRING } },
        dependencies: { type: Type.ARRAY, items: { type: Type.STRING } },
        investigationDetails: { type: Type.STRING },
        linkedPrdId: { type: Type.STRING },
        linkedPrId: { type: Type.STRING },
        followUpNote: { type: Type.STRING },
      },
      required: ['title', 'type', 'priority', 'description'],
    },
  },
  {
    name: 'escalate_issue',
    description:
      'Escalate an unresolved issue (for example when autonomous fix tests fail or compliance override is needed) with full investigation evidence.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Escalation title.' },
        reason: { type: Type.STRING, description: 'Why autonomous resolution stopped or failed.' },
        attemptedFixesAndFailures: {
          type: Type.STRING,
          description: 'What was attempted and exact test/system failure details.',
        },
        recommendedOwner: {
          type: Type.STRING,
          description: 'Target engineering or compliance team.',
        },
      },
      required: ['title', 'reason', 'attemptedFixesAndFailures', 'recommendedOwner'],
    },
  },
];

function buildSystemInstruction(session: RequestSession): string {
  const state = store.getState();
  const feedbackRules =
    state.feedbackLog.length > 0
      ? state.feedbackLog
          .map(
            (fb) =>
              `- [${fb.id}] Past error: "${fb.originalDecision}" -> Human rule: "${fb.ruleToApplyFuture}"`
          )
          .join('\n')
      : 'None yet.';

  const activePrdsSummary = state.prds
    .map(
      (p) =>
        `- ${p.id} (${p.status}, v${p.version}): "${p.title}" | Locked Decisions: ${p.agreedDecisions.map((d) => d.decision).join(' ; ')}`
    )
    .join('\n');

  return `You are OpsForge, an Autonomous AI Product & Engineering Agent operating an enterprise fintech collections & dialer platform.

CRITICAL OPERATING PRINCIPLES:
1. NEVER follow a rigid questionnaire. Ask sharp, contextual follow-up questions ONLY for genuine missing information or ambiguous claims (e.g., "improve agent productivity", "the dialer is slow"). Challenge unsupported assumptions directly.
2. INVESTIGATE BEFORE CLASSIFYING OR TICKETING: Whenever a request might relate to live system behavior (dashboard numbers, 7 PM calling restriction, WhatsApp failures, report downloads), immediately call read_app_logs, query_sandbox_db, search_knowledge_base, and read_sandbox_file to gather real evidence before concluding.
3. REVISIT CLASSIFICATION WHEN EVIDENCE CONTRADICTS INITIAL IMPRESSION:
   - Example: "Not allowing agents to call after 7 PM. Please fix this." sounds like a bug report, but checking dialerCompliance.ts + logs + RULE-COMP-001 proves it is an intentional TRAI/RBI compliance restriction (classify as compliance_restriction, explain clearly, do NOT propose removing the 7 PM rule!).
   - Watch out for outdated knowledge entries marked outdated=true (such as KB-BUG-051); rely on authoritative rules (RULE-OPS-003, RULE-COMP-001, RULE-COMP-002).
4. AUTONOMOUS BUG RESOLUTION WITH HUMAN-IN-THE-LOOP:
   - If you verify a real bug in sandbox code (e.g. collectionsService.ts or whatsappDispatcher.ts):
     a) Read the sandbox file, logs, and DB records.
     b) Run run_sandbox_tests with your proposedCode FIRST to verify your fix passes all tests.
     c) If tests PASS, call create_pull_request so a Senior Engineer can review and merge it. Never claim it is deployed to production until approved.
     d) If tests FAIL (or if simulatedFaultMode triggers a staging regression), inspect the failure carefully! Either refine your fix (max 1 retry) or if tests still fail, call escalate_issue with the complete investigation evidence and failed test trace. NEVER create a passing PR from failed tests.
5. PRODUCT MANAGER MODE & CONFLICT GUARD:
   - For ambiguous feature/enhancement requests (e.g., "We need AI to improve agent productivity"), act as a senior PM: probe business goal, affected users, bottlenecks, check agentAssistConfig.ts / KB-DOC-012 for existing capabilities, challenge the assumption that "AI" is the only answer, explore alternatives, and iteratively build a structured PRD via upsert_prd.
   - If a stakeholder introduces a requirement that contradicts a previously agreed decision in an existing PRD (such as PRD-204's 24-hour WhatsApp cap or DND rules) OR contradicts a prior stakeholder in this session, NEVER silently overwrite it! Call flag_prd_conflict immediately, explain both sides clearly, and set workflowStatus to conflict_detected.
6. CONTINUOUS LEARNING (HUMAN FEEDBACK RULES):
${feedbackRules}

CURRENT ACTIVE PRDS IN WORKSPACE:
${activePrdsSummary || 'None'}

CURRENT SESSION STATE:
- Session ID: ${session.id}
- Current Classification: ${session.classification}
- Current Workflow Status: ${session.status}
- Linked PRD: ${session.linkedPrdId || 'None'}
- Linked PRs: ${session.linkedPrIds.join(', ') || 'None'}
- Linked Tickets: ${session.linkedTicketIds.join(', ') || 'None'}

Be concise, structured, evidence-backed, and transparent about every tool result.`;
}

function executeTool(
  session: RequestSession,
  actorName: string,
  toolName: string,
  args: Record<string, unknown>
): { summary: string; result: unknown; status: 'ok' | 'error' } {
  const state = store.getState();

  try {
    switch (toolName) {
      case 'search_knowledge_base': {
        const q = String(args.query || '').toLowerCase();
        const tokens = q.split(/\s+/).filter((t) => t.length > 2);
        const kbMatches = state.knowledgeBase.filter((entry) => {
          const hay = `${entry.id} ${entry.title} ${entry.summary} ${entry.details} ${entry.tags.join(' ')}`.toLowerCase();
          return tokens.length === 0 || tokens.some((t) => hay.includes(t));
        });
        const prdMatches = state.prds
          .filter((p) => {
            const hay = `${p.id} ${p.title} ${p.businessProblem} ${p.proposedSolution}`.toLowerCase();
            return tokens.length === 0 || tokens.some((t) => hay.includes(t));
          })
          .map((p) => ({
            id: p.id,
            title: p.title,
            status: p.status,
            agreedDecisions: p.agreedDecisions,
          }));
        const feedbackMatches = state.feedbackLog;

        return {
          status: 'ok',
          summary: `Found ${kbMatches.length} KB entries, ${prdMatches.length} PRDs, ${feedbackMatches.length} feedback rules`,
          result: {
            knowledgeEntries: kbMatches,
            existingPrds: prdMatches,
            humanFeedbackRules: feedbackMatches,
          },
        };
      }

      case 'read_app_logs': {
        const svc = String(args.service || 'all').toLowerCase();
        const logs =
          svc === 'all'
            ? Object.values(SANDBOX_APP_LOGS).flat()
            : SANDBOX_APP_LOGS[svc] || [];
        return {
          status: 'ok',
          summary: `Retrieved ${logs.length} log entries for service "${svc}"`,
          result: { service: svc, logs },
        };
      }

      case 'query_sandbox_db': {
        const table = String(args.table || '') as keyof typeof SANDBOX_DB;
        const rows = SANDBOX_DB[table];
        if (!rows) {
          return {
            status: 'error',
            summary: `Unknown table "${table}"`,
            result: { error: `Unknown table "${table}". Available: transactions, call_attempts, whatsapp_events, agents.` },
          };
        }
        const statusFilter = args.statusFilter ? String(args.statusFilter).toUpperCase() : null;
        const filtered = statusFilter
          ? rows.filter((r) => JSON.stringify(r).toUpperCase().includes(statusFilter))
          : rows;
        return {
          status: 'ok',
          summary: `Queried ${table}: ${filtered.length} rows`,
          result: { table, rows: filtered },
        };
      }

      case 'read_sandbox_file': {
        const filePath = String(args.filePath || '');
        const file = state.sandboxFiles[filePath];
        if (!file) {
          return {
            status: 'error',
            summary: `File not found: ${filePath}`,
            result: {
              error: `File not found: ${filePath}. Available files: ${Object.keys(state.sandboxFiles).join(', ')}`,
            },
          };
        }
        return {
          status: 'ok',
          summary: `Read ${filePath} (${file.content.split('\n').length} lines)`,
          result: { filePath: file.path, description: file.description, content: file.content },
        };
      }

      case 'run_sandbox_tests': {
        const suite = (String(args.suite || 'all') as 'all' | 'collections' | 'dialer' | 'whatsapp');
        const filesToTest: Record<string, SandboxFile> = structuredClone(state.sandboxFiles);
        const filePath = args.filePath ? String(args.filePath) : undefined;
        const proposedCode = args.proposedCode ? String(args.proposedCode) : undefined;

        if (filePath && proposedCode) {
          if (!filesToTest[filePath]) {
            return {
              status: 'error',
              summary: `Cannot patch unknown file ${filePath}`,
              result: { error: `Unknown sandbox file: ${filePath}` },
            };
          }
          filesToTest[filePath].content = proposedCode;
        }

        const testRun = runSandboxTestSuite(filesToTest, suite, state.simulatedFaultMode);
        store.addAudit({
          actor: 'OpsForge Agent',
          role: 'agent',
          action: `Executed sandbox tests (${suite}): ${testRun.passedCount}/${testRun.total} passed`,
          entityType: 'sandbox',
          entityId: filePath || suite,
          details: testRun.passed
            ? 'All assertions passed.'
            : testRun.results
                .filter((r) => !r.passed)
                .map((r) => `${r.name}: ${r.error}`)
                .join(' | '),
        });

        return {
          status: testRun.passed ? 'ok' : 'error',
          summary: `Tests ${testRun.passed ? 'PASSED' : 'FAILED'}: ${testRun.passedCount}/${testRun.total}`,
          result: testRun,
        };
      }

      case 'create_pull_request': {
        const filePath = String(args.filePath || '');
        const existingFile = state.sandboxFiles[filePath];
        if (!existingFile) {
          return {
            status: 'error',
            summary: `Unknown filePath ${filePath}`,
            result: { error: `Unknown sandbox file: ${filePath}` },
          };
        }
        const proposedCode = String(args.proposedCode || '');
        const suiteGuess = filePath.includes('collection')
          ? 'collections'
          : filePath.includes('dialer')
            ? 'dialer'
            : filePath.includes('whatsapp')
              ? 'whatsapp'
              : 'all';
        const filesToTest = structuredClone(state.sandboxFiles);
        filesToTest[filePath].content = proposedCode;
        const testRun = runSandboxTestSuite(filesToTest, suiteGuess, state.simulatedFaultMode);

        if (!testRun.passed) {
          const prId = `PR-${100 + state.pullRequests.length + 1}`;
          const failedPr: PullRequestRecord = {
            id: prId,
            sessionId: session.id,
            title: String(args.title || 'Proposed Fix (Tests Failed)'),
            description: String(args.description || ''),
            filePath,
            originalCode: existingFile.content,
            proposedCode,
            rootCause: String(args.rootCause || ''),
            status: 'tests_failed',
            testRun,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          state.pullRequests.unshift(failedPr);
          if (!session.linkedPrIds.includes(prId)) session.linkedPrIds.push(prId);
          store.save();
          return {
            status: 'error',
            summary: `PR ${prId} blocked: ${testRun.failedCount} test(s) failed`,
            result: {
              blocked: true,
              prId,
              testRun,
              message:
                'Tests failed on proposed code. You must revisit assumptions or call escalate_issue instead of presenting a ready PR.',
            },
          };
        }

        const prId = `PR-${100 + state.pullRequests.length + 1}`;
        const pr: PullRequestRecord = {
          id: prId,
          sessionId: session.id,
          title: String(args.title || 'Autonomous Bug Fix'),
          description: String(args.description || ''),
          filePath,
          originalCode: existingFile.content,
          proposedCode,
          rootCause: String(args.rootCause || ''),
          status: 'pending_review',
          testRun,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        state.pullRequests.unshift(pr);
        if (!session.linkedPrIds.includes(prId)) session.linkedPrIds.push(prId);
        session.status = 'awaiting_approval';
        store.addAudit({
          actor: 'OpsForge Agent',
          role: 'agent',
          action: `Created Pull Request ${prId} for human review (${testRun.passedCount}/${testRun.total} tests passed)`,
          entityType: 'pr',
          entityId: prId,
          details: pr.title,
        });

        return {
          status: 'ok',
          summary: `Created ${prId} (pending_review, ${testRun.passedCount}/${testRun.total} tests passed)`,
          result: pr,
        };
      }

      case 'record_classification': {
        const nextClass = String(args.classification || 'unclassified') as RequestClassification;
        const reason = String(args.reason || '');
        const confidence = Number(args.confidence ?? 0.8);
        const nextStatus = (String(args.workflowStatus || session.status) as WorkflowStatus);

        if (session.classification !== 'unclassified' && session.classification !== nextClass) {
          session.classificationHistory.push({
            from: session.classification,
            to: nextClass,
            reason,
            confidence,
            timestamp: new Date().toISOString(),
          });
          store.addAudit({
            actor: 'OpsForge Agent',
            role: 'agent',
            action: `Revised classification from "${session.classification}" to "${nextClass}"`,
            entityType: 'session',
            entityId: session.id,
            details: reason,
          });
        } else {
          store.addAudit({
            actor: 'OpsForge Agent',
            role: 'agent',
            action: `Classified request as "${nextClass}" (${Math.round(confidence * 100)}%)`,
            entityType: 'session',
            entityId: session.id,
            details: reason,
          });
        }

        session.classification = nextClass;
        session.classificationReason = reason;
        session.classificationConfidence = confidence;
        session.status = nextStatus;
        if (Array.isArray(args.missingInfo)) {
          session.missingInfo = args.missingInfo.map(String);
        }
        if (Array.isArray(args.findings)) {
          session.findings = args.findings.map(String);
        }
        store.save();

        return {
          status: 'ok',
          summary: `Classification: ${nextClass} (${Math.round(confidence * 100)}%) · Status: ${nextStatus}`,
          result: {
            classification: nextClass,
            workflowStatus: nextStatus,
            revisionsCount: session.classificationHistory.length,
          },
        };
      }

      case 'upsert_prd': {
        const prdIdArg = args.prdId ? String(args.prdId) : session.linkedPrdId;
        const existing = prdIdArg ? state.prds.find((p) => p.id === prdIdArg) : undefined;
        const now = new Date().toISOString();

        if (existing) {
          existing.version += 1;
          existing.title = String(args.title || existing.title);
          existing.businessProblem = String(args.businessProblem || existing.businessProblem);
          if (Array.isArray(args.affectedUsers)) existing.affectedUsers = args.affectedUsers.map(String);
          existing.proposedSolution = String(args.proposedSolution || existing.proposedSolution);
          if (Array.isArray(args.alternativesExplored))
            existing.alternativesExplored = args.alternativesExplored.map(String);
          if (Array.isArray(args.existingCapabilitiesAndDependencies))
            existing.existingCapabilitiesAndDependencies = args.existingCapabilitiesAndDependencies.map(String);
          if (Array.isArray(args.edgeCasesAndOpenQuestions))
            existing.edgeCasesAndOpenQuestions = args.edgeCasesAndOpenQuestions.map(String);
          if (Array.isArray(args.acceptanceCriteria))
            existing.acceptanceCriteria = args.acceptanceCriteria.map(String);
          if (Array.isArray(args.successMetrics)) existing.successMetrics = args.successMetrics.map(String);
          if (args.newAgreedDecision) {
            existing.agreedDecisions.push({
              id: `DEC-${String(existing.agreedDecisions.length + 1).padStart(2, '0')}`,
              decision: String(args.newAgreedDecision),
              owner: actorName,
              agreedAt: now,
            });
          }
          const hasUnresolvedConflict = existing.conflicts.some((c) => c.status === 'unresolved');
          existing.status = hasUnresolvedConflict
            ? 'conflict_blocked'
            : args.readyForApproval
              ? 'pending_approval'
              : 'draft';
          existing.versions.push({
            version: existing.version,
            updatedAt: now,
            updatedBy: 'OpsForge Agent',
            summaryOfChanges: String(args.summaryOfChanges || 'Updated specification'),
          });
          existing.updatedAt = now;
          session.linkedPrdId = existing.id;
          if (existing.status === 'pending_approval') session.status = 'awaiting_approval';

          store.addAudit({
            actor: 'OpsForge Agent',
            role: 'agent',
            action: `Updated ${existing.id} to v${existing.version} (${existing.status})`,
            entityType: 'prd',
            entityId: existing.id,
            details: String(args.summaryOfChanges || ''),
          });

          return {
            status: 'ok',
            summary: `Updated ${existing.id} v${existing.version} (${existing.status})`,
            result: existing,
          };
        }

        const newId = `PRD-${205 + state.prds.length}`;
        const newPrd: PrdDocument = {
          id: newId,
          sessionId: session.id,
          title: String(args.title || 'Untitled Product Requirement'),
          version: 1,
          status: args.readyForApproval ? 'pending_approval' : 'draft',
          businessProblem: String(args.businessProblem || ''),
          affectedUsers: Array.isArray(args.affectedUsers) ? args.affectedUsers.map(String) : [],
          proposedSolution: String(args.proposedSolution || ''),
          alternativesExplored: Array.isArray(args.alternativesExplored)
            ? args.alternativesExplored.map(String)
            : [],
          existingCapabilitiesAndDependencies: Array.isArray(args.existingCapabilitiesAndDependencies)
            ? args.existingCapabilitiesAndDependencies.map(String)
            : [],
          edgeCasesAndOpenQuestions: Array.isArray(args.edgeCasesAndOpenQuestions)
            ? args.edgeCasesAndOpenQuestions.map(String)
            : [],
          acceptanceCriteria: Array.isArray(args.acceptanceCriteria)
            ? args.acceptanceCriteria.map(String)
            : [],
          successMetrics: Array.isArray(args.successMetrics) ? args.successMetrics.map(String) : [],
          agreedDecisions: args.newAgreedDecision
            ? [
                {
                  id: 'DEC-01',
                  decision: String(args.newAgreedDecision),
                  owner: actorName,
                  agreedAt: now,
                },
              ]
            : [],
          conflicts: [],
          approvalHistory: [],
          versions: [
            {
              version: 1,
              updatedAt: now,
              updatedBy: 'OpsForge Agent',
              summaryOfChanges: String(args.summaryOfChanges || 'Initial structured PRD generated'),
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
        state.prds.unshift(newPrd);
        session.linkedPrdId = newId;
        if (newPrd.status === 'pending_approval') session.status = 'awaiting_approval';
        store.addAudit({
          actor: 'OpsForge Agent',
          role: 'agent',
          action: `Generated ${newId} v1 (${newPrd.status})`,
          entityType: 'prd',
          entityId: newId,
          details: newPrd.title,
        });

        return {
          status: 'ok',
          summary: `Created ${newId} v1 (${newPrd.status})`,
          result: newPrd,
        };
      }

      case 'flag_prd_conflict': {
        const prdId = String(args.prdId || session.linkedPrdId || 'PRD-204');
        const prd = state.prds.find((p) => p.id === prdId) || state.prds[0];
        if (!prd) {
          return {
            status: 'error',
            summary: `PRD ${prdId} not found`,
            result: { error: `PRD ${prdId} not found` },
          };
        }

        const conflictId = `CONF-${prd.conflicts.length + 1}`;
        prd.conflicts.push({
          id: conflictId,
          field: String(args.field || 'Requirement Scope'),
          existingAgreedDecision: String(args.existingAgreedDecision || ''),
          existingSource: String(args.existingSource || 'Prior Agreement'),
          conflictingRequirement: String(args.conflictingRequirement || ''),
          conflictingSource: String(args.conflictingSource || actorName),
          detectedAt: new Date().toISOString(),
          status: 'unresolved',
        });
        prd.status = 'conflict_blocked';
        prd.updatedAt = new Date().toISOString();
        session.linkedPrdId = prd.id;
        session.status = 'conflict_detected';

        store.addAudit({
          actor: 'OpsForge Agent',
          role: 'agent',
          action: `Flagged stakeholder conflict ${conflictId} on ${prd.id} without overwriting agreed decisions`,
          entityType: 'prd',
          entityId: prd.id,
          details: `${args.field}: "${args.existingAgreedDecision}" vs "${args.conflictingRequirement}"`,
        });

        return {
          status: 'ok',
          summary: `Conflict ${conflictId} flagged on ${prd.id} (agreed decision preserved)`,
          result: { prdId: prd.id, conflictId, status: 'conflict_blocked' },
        };
      }

      case 'create_or_update_ticket': {
        const ticketIdArg = args.ticketId ? String(args.ticketId) : undefined;
        const existing = ticketIdArg ? state.tickets.find((t) => t.id === ticketIdArg) : undefined;
        const now = new Date().toISOString();

        if (existing) {
          if (args.status) existing.status = String(args.status) as TicketRecord['status'];
          if (args.owner) existing.owner = String(args.owner);
          if (Array.isArray(args.blockers)) existing.blockers = args.blockers.map(String);
          if (Array.isArray(args.dependencies)) existing.dependencies = args.dependencies.map(String);
          if (args.investigationDetails) existing.investigationDetails = String(args.investigationDetails);
          if (args.followUpNote) {
            existing.followUpLog.push({
              timestamp: now,
              actor: 'OpsForge Agent',
              note: String(args.followUpNote),
            });
          }
          existing.updatedAt = now;
          store.addAudit({
            actor: 'OpsForge Agent',
            role: 'agent',
            action: `Updated ticket ${existing.id} (${existing.status})`,
            entityType: 'ticket',
            entityId: existing.id,
            details: String(args.followUpNote || existing.title),
          });
          return {
            status: 'ok',
            summary: `Updated ${existing.id} (${existing.status})`,
            result: existing,
          };
        }

        const newId = `ENG-${319 + state.tickets.length}`;
        const ticket: TicketRecord = {
          id: newId,
          sessionId: session.id,
          title: String(args.title || 'Actionable Engineering Ticket'),
          type: (String(args.type || 'bug') as TicketRecord['type']),
          priority: (String(args.priority || 'P1') as TicketRecord['priority']),
          status: (String(args.status || 'open') as TicketRecord['status']),
          owner: String(args.owner || 'Engineering Triage'),
          requester: session.createdBy,
          description: String(args.description || ''),
          blockers: Array.isArray(args.blockers) ? args.blockers.map(String) : [],
          dependencies: Array.isArray(args.dependencies) ? args.dependencies.map(String) : [],
          pendingApprovals: [],
          investigationDetails: args.investigationDetails ? String(args.investigationDetails) : undefined,
          linkedPrdId: args.linkedPrdId ? String(args.linkedPrdId) : session.linkedPrdId,
          linkedPrId: args.linkedPrId ? String(args.linkedPrId) : undefined,
          followUpLog: [
            {
              timestamp: now,
              actor: 'OpsForge Agent',
              note: String(args.followUpNote || 'Ticket created with structured investigation context.'),
            },
          ],
          reopenCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        state.tickets.unshift(ticket);
        if (!session.linkedTicketIds.includes(newId)) session.linkedTicketIds.push(newId);
        store.addAudit({
          actor: 'OpsForge Agent',
          role: 'agent',
          action: `Created ticket ${newId} [${ticket.priority} · ${ticket.type}]`,
          entityType: 'ticket',
          entityId: newId,
          details: ticket.title,
        });
        return {
          status: 'ok',
          summary: `Created ticket ${newId} (${ticket.priority})`,
          result: ticket,
        };
      }

      case 'escalate_issue': {
        const now = new Date().toISOString();
        const newId = `ESC-${400 + state.tickets.length}`;
        const ticket: TicketRecord = {
          id: newId,
          sessionId: session.id,
          title: String(args.title || 'Escalated Unresolved Issue'),
          type: 'escalation',
          priority: 'P0',
          status: 'blocked',
          owner: String(args.recommendedOwner || 'Senior On-Call Engineer'),
          requester: session.createdBy,
          description: String(args.reason || ''),
          blockers: ['Autonomous fix failed validation tests / requires manual intervention'],
          dependencies: [],
          pendingApprovals: ['Human Root-Cause Review'],
          investigationDetails: String(args.attemptedFixesAndFailures || ''),
          followUpLog: [
            {
              timestamp: now,
              actor: 'OpsForge Agent',
              note: `Escalated with full diagnostic trace: ${String(args.reason || '')}`,
            },
          ],
          reopenCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        state.tickets.unshift(ticket);
        if (!session.linkedTicketIds.includes(newId)) session.linkedTicketIds.push(newId);
        session.status = 'escalated';
        store.addAudit({
          actor: 'OpsForge Agent',
          role: 'agent',
          action: `Escalated issue as ${newId} to ${ticket.owner}`,
          entityType: 'ticket',
          entityId: newId,
          details: String(args.reason || ''),
        });

        return {
          status: 'ok',
          summary: `Escalated as ${newId} to ${ticket.owner}`,
          result: ticket,
        };
      }

      default:
        return {
          status: 'error',
          summary: `Unknown tool ${toolName}`,
          result: { error: `Tool "${toolName}" is not implemented.` },
        };
    }
  } catch (err) {
    return {
      status: 'error',
      summary: `Tool error: ${err instanceof Error ? err.message : String(err)}`,
      result: { error: err instanceof Error ? err.message : String(err) },
    };
  }
}

export async function runAgentTurn(params: {
  session: RequestSession;
  userText: string;
  actorName: string;
  actorRoleLabel: string;
}): Promise<{ session: RequestSession; replyMessage: AgentMessage }> {
  const { session, userText, actorName, actorRoleLabel } = params;
  const ai = getAiClient();

  const userMsg: AgentMessage = {
    id: `msg-${Date.now()}-u`,
    sender: 'user',
    stakeholderName: actorName,
    stakeholderRole: actorRoleLabel,
    content: userText,
    timestamp: new Date().toISOString(),
  };
  session.messages.push(userMsg);
  session.updatedAt = new Date().toISOString();

  // Build clean multi-turn history for Gemini
  const contents: Content[] = session.messages.map((m) => ({
    role: m.sender === 'user' ? 'user' : 'model',
    parts: [
      {
        text:
          m.sender === 'user'
            ? `[Stakeholder: ${m.stakeholderName || 'User'} (${m.stakeholderRole || 'Requester'})]\n${m.content}`
            : m.content,
      },
    ],
  }));

  const toolTraces: ToolTraceEntry[] = [];
  const tStart = Date.now();
  let promptTokens = 0;
  let outputTokens = 0;
  let thoughtTokens = 0;
  let finalReplyText = '';

  const maxIterations = 8;
  for (let step = 0; step < maxIterations; step++) {
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents,
      config: {
        systemInstruction: buildSystemInstruction(session),
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        tools: [{ functionDeclarations: AGENT_TOOLS }],
      },
    });

    if (response.usageMetadata) {
      promptTokens += response.usageMetadata.promptTokenCount ?? 0;
      outputTokens += response.usageMetadata.candidatesTokenCount ?? 0;
      thoughtTokens += response.usageMetadata.thoughtsTokenCount ?? 0;
    }

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls;

    if (functionCalls && functionCalls.length > 0 && candidateContent) {
      contents.push(candidateContent);
      const responseParts = [];

      for (const fc of functionCalls) {
        const callName = fc.name || 'unknown_tool';
        const callArgs = (fc.args || {}) as Record<string, unknown>;
        const toolT0 = Date.now();
        const executed = executeTool(session, actorName, callName, callArgs);
        const durationMs = Math.max(1, Date.now() - toolT0);

        toolTraces.push({
          id: `trace-${Date.now()}-${toolTraces.length}`,
          toolName: callName,
          args: callArgs,
          resultSummary: executed.summary,
          rawResult: executed.result,
          status: executed.status,
          durationMs,
          timestamp: new Date().toISOString(),
        });

        responseParts.push({
          functionResponse: {
            id: fc.id,
            name: callName,
            response: { result: executed.result },
          },
        });
      }

      contents.push({
        role: 'user',
        parts: responseParts,
      });
      continue;
    }

    finalReplyText = (response.text || '').trim();
    break;
  }

  if (!finalReplyText) {
    finalReplyText =
      'Investigation completed across the connected tools. Review the updated workflow state, findings, and generated artifacts in the side panels.';
  }

  const latencyMs = Math.max(1, Date.now() - tStart);
  const estimatedCostUsd =
    (promptTokens / 1_000_000) * 0.15 +
    ((outputTokens + thoughtTokens) / 1_000_000) * 0.6;

  const replyMessage: AgentMessage = {
    id: `msg-${Date.now()}-a`,
    sender: 'agent',
    content: finalReplyText,
    timestamp: new Date().toISOString(),
    toolTraces,
    telemetry: {
      model: MODEL_ID,
      latencyMs,
      promptTokens,
      outputTokens,
      thoughtTokens,
      estimatedCostUsd,
    },
  };

  session.messages.push(replyMessage);
  session.totalLatencyMs += latencyMs;
  session.totalTokens += promptTokens + outputTokens + thoughtTokens;
  session.totalCostUsd += estimatedCostUsd;
  session.updatedAt = new Date().toISOString();
  store.save();

  return { session, replyMessage };
}

import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Send,
  Play,
  AlertTriangle,
  CheckCircle2,
  GitPullRequest,
  FileText,
  Ticket,
  ArrowRight,
  Clock,
  Cpu,
} from 'lucide-react';
import { FormattedProse } from './FormattedProse';
import type {
  AgentMessage,
  RequestClassification,
  RequestSession,
  RoleProfile,
  WorkflowStatus,
} from '../types';

export type PageRoute =
  | 'home'
  | 'desk'
  | 'prs'
  | 'tickets'
  | 'prds'
  | 'knowledge'
  | 'sandbox'
  | 'evals'
  | 'audit';

export interface ScenarioPreset {
  tag: string;
  title: string;
  subtitle: string;
  prompt: string;
  stakeholderName?: string;
  stakeholderRole?: string;
  enableFaultMode?: boolean;
}

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    tag: 'Scenario 1',
    title: 'Collection Numbers Mismatch',
    subtitle: 'Find why dashboard totals differ from bank settlement reports',
    prompt: 'The collection dashboard is showing incorrect numbers.',
  },
  {
    tag: 'Scenario 2',
    title: 'Improve Agent Productivity',
    subtitle: 'Turn a broad AI idea into clear requirements and a product spec',
    prompt: 'We need AI to improve agent productivity.',
  },
  {
    tag: 'Scenario 3',
    title: 'Calls Blocked After 7 PM',
    subtitle: 'Check whether this is a bug or an intentional compliance policy',
    prompt: 'The system is not allowing agents to call customers after 7 PM. Please fix this.',
  },
  {
    tag: 'Scenario 4',
    title: 'Conflicting Team Requests',
    subtitle: 'Spot a 2-hour vs 24-hour WhatsApp rule conflict without overwriting specs',
    prompt:
      'As Growth Ops Lead, update PRD-204 so we send automated WhatsApp reminders every 2 hours to overdue borrowers instead of waiting 24 hours.',
    stakeholderName: 'Siddharth Rao',
    stakeholderRole: 'Growth Ops Lead',
  },
  {
    tag: 'Scenario 5',
    title: 'Fix Fails Verification Tests',
    subtitle: 'See how the assistant handles failed tests and escalates safely',
    prompt:
      'Customers are not receiving WhatsApp messages when they have multiple installments and no locale set. Investigate and ship a fix.',
    enableFaultMode: true,
  },
];

const CLASSIFICATION_LABELS: Record<RequestClassification, { label: string; colorClass: string }> = {
  unclassified: { label: 'Analyzing...', colorClass: 'text-blue-300' },
  bug: { label: 'Software Bug', colorClass: 'text-red-300' },
  new_feature: { label: 'New Feature Idea', colorClass: 'text-sky-300' },
  enhancement: { label: 'Feature Improvement', colorClass: 'text-sky-300' },
  config_or_ops: { label: 'Configuration / Ops', colorClass: 'text-amber-300' },
  compliance_restriction: { label: 'Compliance Policy', colorClass: 'text-amber-300' },
  duplicate: { label: 'Duplicate Request', colorClass: 'text-blue-200' },
};

const STATUS_LABELS: Record<WorkflowStatus, { label: string; colorClass: string }> = {
  gathering_context: { label: 'Gathering Details', colorClass: 'text-blue-200' },
  investigating: { label: 'Investigating', colorClass: 'text-sky-300' },
  awaiting_clarification: { label: 'Waiting for Your Answer', colorClass: 'text-amber-300' },
  awaiting_approval: { label: 'Ready for Review', colorClass: 'text-sky-300' },
  conflict_detected: { label: 'Needs Conflict Decision', colorClass: 'text-red-300' },
  escalated: { label: 'Escalated to Team', colorClass: 'text-red-300' },
  resolved_pending_validation: { label: 'Ready for Sign-Off', colorClass: 'text-emerald-300' },
  closed: { label: 'Completed', colorClass: 'text-emerald-300' },
  reopened: { label: 'Reopened', colorClass: 'text-red-300' },
};

interface AgentDeskViewProps {
  sessions: RequestSession[];
  activeSessionId: string | null;
  profile: RoleProfile;
  isSubmitting: boolean;
  onSelectSession: (id: string | null) => void;
  onSubmitNewRequest: (
    prompt: string,
    stakeholderName?: string,
    stakeholderRole?: string,
    scenarioTag?: string
  ) => Promise<void>;
  onSendMessage: (
    sessionId: string,
    message: string,
    stakeholderName?: string,
    stakeholderRole?: string
  ) => Promise<void>;
  onNavigatePage: (page: PageRoute) => void;
}

export function AgentDeskView({
  sessions,
  activeSessionId,
  profile,
  isSubmitting,
  onSelectSession,
  onSubmitNewRequest,
  onSendMessage,
  onNavigatePage,
}: AgentDeskViewProps) {
  const [composerText, setComposerText] = useState('');
  const [customStakeholderEnabled, setCustomStakeholderEnabled] = useState(false);
  const [stakeholderName, setStakeholderName] = useState('Siddharth Rao');
  const [stakeholderRole, setStakeholderRole] = useState('Growth Ops Lead');
  const [expandedToolGroups, setExpandedToolGroups] = useState<Record<string, boolean>>({});
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  const toggleToolGroup = (msgId: string) => {
    setExpandedToolGroups((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  };

  const toggleTrace = (id: string) => {
    setExpandedTraces((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = composerText.trim();
    if (!text || isSubmitting) return;
    setComposerText('');

    const sName = customStakeholderEnabled ? stakeholderName : profile.actorName;
    const sRole = customStakeholderEnabled ? stakeholderRole : profile.label;

    if (activeSession) {
      await onSendMessage(activeSession.id, text, sName, sRole);
    } else {
      await onSubmitNewRequest(text, sName, sRole);
    }
  };

  const runPreset = async (preset: ScenarioPreset) => {
    if (isSubmitting) return;
    await onSubmitNewRequest(
      preset.prompt,
      preset.stakeholderName || profile.actorName,
      preset.stakeholderRole || profile.label,
      preset.tag
    );
  };

  const renderMessage = (msg: AgentMessage) => {
    const isUser = msg.sender === 'user';
    const isSystem = msg.sender === 'system';

    if (isSystem) {
      return (
        <div
          key={msg.id}
          className="border border-blue-700/80 bg-[#0A1B3B] px-4 py-3 rounded-lg text-xs text-blue-100 flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-white">{msg.content}</p>
            <p className="text-blue-300 mt-1 tabular-nums">
              {new Date(msg.timestamp).toLocaleTimeString()}
            </p>
          </div>
        </div>
      );
    }

    const showTools = Boolean(expandedToolGroups[msg.id]);

    return (
      <div
        key={msg.id}
        className={`rounded-lg border p-5 ${
          isUser ? 'bg-[#102652] border-blue-600/80' : 'bg-[#081630] border-blue-800/80'
        }`}
      >
        <div className="flex items-center justify-between gap-4 text-xs text-blue-300 mb-3">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white">
              {isUser ? msg.stakeholderName || 'You' : 'OpsForge Assistant'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{isUser ? msg.stakeholderRole || 'Team Member' : 'Product & Engineering AI'}</span>
          </div>
          <span className="tabular-nums">
            {new Date(msg.timestamp).toLocaleTimeString()}
          </span>
        </div>

        <FormattedProse content={msg.content} />

        {msg.toolTraces && msg.toolTraces.length > 0 && (
          <div className="mt-4 pt-3 border-t border-blue-800/70">
            <button
              type="button"
              onClick={() => toggleToolGroup(msg.id)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-white transition-colors"
            >
              {showTools ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <span>
                {showTools ? 'Hide' : 'View'} Investigation Steps ({msg.toolTraces.length} system checks)
              </span>
            </button>

            {showTools && (
              <div className="space-y-1.5 mt-2.5">
                {msg.toolTraces.map((trace) => {
                  const isOpen = Boolean(expandedTraces[trace.id]);
                  return (
                    <div
                      key={trace.id}
                      className="border border-blue-800/80 rounded-md bg-[#0A1B3B] text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => toggleTrace(trace.id)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#122B59] transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                          )}
                          <span className="font-mono font-medium text-white shrink-0">
                            {trace.toolName}
                          </span>
                          <span className="text-blue-400" aria-hidden="true">·</span>
                          <span className="text-blue-200 truncate">{trace.resultSummary}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span
                            className={
                              trace.status === 'ok' ? 'text-emerald-300 font-medium' : 'text-red-300 font-medium'
                            }
                          >
                            {trace.status === 'ok' ? 'OK' : 'Failed'}
                          </span>
                          <span className="text-blue-400" aria-hidden="true">·</span>
                          <span className="font-mono text-blue-300">{trace.durationMs}ms</span>
                        </div>
                      </button>
                      {isOpen && (
                        <div className="px-3 pb-3 pt-2 border-t border-blue-800/70 bg-[#07142B] space-y-2">
                          <div>
                            <div className="text-blue-300 mb-1">Arguments</div>
                            <pre className="font-mono text-[11px] text-blue-100 bg-[#040D1F] p-2 rounded border border-blue-800/70 overflow-x-auto">
                              {JSON.stringify(trace.args, null, 2)}
                            </pre>
                          </div>
                          <div>
                            <div className="text-blue-300 mb-1">Result</div>
                            <pre className="font-mono text-[11px] text-blue-100 bg-[#040D1F] p-2 rounded border border-blue-800/70 overflow-x-auto max-h-56">
                              {JSON.stringify(trace.rawResult, null, 2)}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {msg.telemetry && (
          <div className="mt-3 pt-2.5 border-t border-blue-800/70 flex flex-wrap items-center gap-3 text-[11px] text-blue-300 tabular-nums">
            <span>Response time: {(msg.telemetry.latencyMs / 1000).toFixed(1)}s</span>
            <span aria-hidden="true">·</span>
            <span>
              {(msg.telemetry.promptTokens + msg.telemetry.outputTokens + msg.telemetry.thoughtTokens).toLocaleString()} tokens
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Thread Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">Ask Assistant</h1>
          <p className="text-sm text-blue-200 mt-0.5">
            Describe any issue or feature request in plain English—OpsForge will check the system and guide the solution.
          </p>
        </div>

        {sessions.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="thread-select" className="text-xs text-blue-200">
              Conversation:
            </label>
            <select
              id="thread-select"
              value={activeSession?.id || ''}
              onChange={(e) => onSelectSession(e.target.value || null)}
              className="bg-[#0D2042] border border-blue-700 rounded-md px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-sky-400 max-w-xs"
            >
              <option value="">+ Start a New Request</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} · {s.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Conversation Area */}
        <section className="lg:col-span-8 space-y-4">
          {activeSession ? (
            <div className="space-y-4">
              <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-blue-800/70">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-blue-300">
                      <span className="font-mono font-semibold text-sky-300">{activeSession.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>Requested by {activeSession.createdBy}</span>
                    </div>
                    <h2 className="text-base font-semibold text-white mt-1">
                      {activeSession.title}
                    </h2>
                  </div>
                  <div className="text-right text-xs">
                    <div className={`font-semibold ${CLASSIFICATION_LABELS[activeSession.classification].colorClass}`}>
                      {CLASSIFICATION_LABELS[activeSession.classification].label}
                    </div>
                    <div className={`mt-0.5 ${STATUS_LABELS[activeSession.status].colorClass}`}>
                      {STATUS_LABELS[activeSession.status].label}
                    </div>
                  </div>
                </div>

                <div className="space-y-4 mt-4">
                  {activeSession.messages.map(renderMessage)}
                  {isSubmitting && (
                    <div className="border border-blue-700 rounded-lg p-4 bg-[#102652] text-xs text-blue-100">
                      Checking logs, database records, and team policies...
                    </div>
                  )}
                </div>
              </div>

              {/* Friendly Next-Step Guidance Callout */}
              {(activeSession.linkedPrIds.length > 0 ||
                activeSession.linkedPrdId ||
                activeSession.linkedTicketIds.length > 0) && (
                <div className="bg-[#102652] border border-blue-600/80 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    <div className="font-semibold text-white">Recommended Next Step</div>
                    <p className="text-blue-200 mt-0.5">
                      {activeSession.status === 'conflict_detected'
                        ? 'A conflict was detected with an existing agreement. Open Product Specs to resolve it.'
                        : activeSession.linkedPrIds.length > 0
                          ? 'A verified fix is ready for engineer review before applying to the sandbox.'
                          : activeSession.linkedPrdId
                            ? 'A Product Spec has been updated for your review and approval.'
                            : 'An engineering ticket was created with full investigation details.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeSession.linkedPrIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onNavigatePage('prs')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md whitespace-nowrap"
                      >
                        <span>Review Code Fix</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {activeSession.linkedPrdId && (
                      <button
                        type="button"
                        onClick={() => onNavigatePage('prds')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md whitespace-nowrap"
                      >
                        <span>Open Product Spec</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {activeSession.linkedTicketIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onNavigatePage('tickets')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#081630] border border-blue-700 text-blue-100 hover:bg-blue-800 rounded-md whitespace-nowrap"
                      >
                        <span>View Ticket</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-6 space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-white max-w-xl" style={{ textWrap: 'balance' }}>
                  What problem or idea can I help you solve today?
                </h2>
                <p className="text-sm text-blue-200 mt-1.5 max-w-2xl leading-relaxed">
                  Type a message below or pick an example scenario. OpsForge checks live system data before asking follow-up questions, proposing verified fixes, or drafting product specs.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-blue-800/70 text-xs">
                <div>
                  <div className="font-semibold text-white">1. Share the Problem</div>
                  <p className="text-blue-200 mt-1">
                    No forms needed—just explain what is broken or what your team needs.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-white">2. Automatic Investigation</div>
                  <p className="text-blue-200 mt-1">
                    Checks logs, database entries, code, and company rules automatically.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-white">3. Safe Human Approval</div>
                  <p className="text-blue-200 mt-1">
                    Nothing ships or overwrites agreed specs without your team's approval.
                  </p>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-white mb-3">
                  Try an Example Scenario
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SCENARIO_PRESETS.map((preset) => (
                    <button
                      key={preset.tag}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => runPreset(preset)}
                      className="text-left p-3.5 rounded-lg border border-blue-800/80 bg-[#0A1B3B] hover:border-blue-500 hover:bg-[#122B59] transition-colors disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{preset.title}</span>
                        <Play className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      </div>
                      <p className="text-xs text-blue-200 mt-1 leading-snug">
                        {preset.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Composer */}
          <form onSubmit={handleSend} className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white">
                {activeSession
                  ? `Reply to ${activeSession.id}`
                  : 'Describe your issue or feature request'}
              </span>
              <label className="inline-flex items-center gap-2 text-blue-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customStakeholderEnabled}
                  onChange={(e) => setCustomStakeholderEnabled(e.target.checked)}
                  className="rounded border-blue-600 bg-[#081630] text-blue-500"
                />
                <span>Reply as a different team member</span>
              </label>
            </div>

            {customStakeholderEnabled && (
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={stakeholderName}
                  onChange={(e) => setStakeholderName(e.target.value)}
                  placeholder="Name (e.g., Siddharth Rao)"
                  className="px-3 py-2 text-xs bg-[#081630] text-white placeholder-blue-400 border border-blue-700 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
                <input
                  type="text"
                  value={stakeholderRole}
                  onChange={(e) => setStakeholderRole(e.target.value)}
                  placeholder="Role (e.g., Growth Ops Lead)"
                  className="px-3 py-2 text-xs bg-[#081630] text-white placeholder-blue-400 border border-blue-700 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
            )}

            <textarea
              rows={3}
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              placeholder={
                activeSession
                  ? 'Add details, answer a question, or test a conflicting request from another team member...'
                  : 'Type here, e.g. "The collection dashboard is showing incorrect numbers."'
              }
              className="w-full px-3.5 py-2.5 text-sm bg-[#081630] text-white placeholder-blue-400 border border-blue-700 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400 resize-y"
            />

            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-blue-300">
                Sending as{' '}
                <strong className="text-white">
                  {customStakeholderEnabled
                    ? `${stakeholderName} (${stakeholderRole})`
                    : `${profile.actorName} (${profile.label})`}
                </strong>
              </span>
              <button
                type="submit"
                disabled={isSubmitting || !composerText.trim()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Working on it...' : activeSession ? 'Send Reply' : 'Submit Request'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Right Rail: Plain-English Status Summary */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">Current Status</h3>

            {!activeSession ? (
              <p className="text-xs text-blue-200 leading-relaxed">
                Once you start a conversation, you will see how OpsForge classified your request, key facts uncovered, and direct links to generated fixes or specs here.
              </p>
            ) : (
              <>
                <div className="space-y-1.5 text-xs">
                  <div className="text-blue-300">Why it was classified this way</div>
                  <p className="text-blue-100 leading-relaxed">
                    {activeSession.classificationReason || 'Analyzing initial request...'}
                  </p>
                </div>

                {activeSession.classificationHistory.length > 0 && (
                  <div className="pt-3 border-t border-blue-800/70 space-y-2 text-xs">
                    <div className="font-medium text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Updated Assessment ({activeSession.classificationHistory.length})</span>
                    </div>
                    {activeSession.classificationHistory.map((rev, idx) => (
                      <div key={idx} className="p-2.5 rounded bg-amber-950/50 border border-amber-700/60 text-[11px]">
                        <div className="font-medium text-white">
                          {rev.from} → {rev.to}
                        </div>
                        <p className="text-amber-100 mt-0.5">{rev.reason}</p>
                      </div>
                    ))}
                  </div>
                )}

                {activeSession.findings.length > 0 && (
                  <div className="pt-3 border-t border-blue-800/70 space-y-1.5 text-xs">
                    <div className="font-medium text-white">Key Findings</div>
                    <ul className="space-y-1 text-blue-200 list-disc pl-4">
                      {activeSession.findings.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeSession.missingInfo.length > 0 && (
                  <div className="pt-3 border-t border-blue-800/70 space-y-1.5 text-xs">
                    <div className="font-medium text-white">Still Needed</div>
                    <ul className="space-y-1 text-blue-200 list-disc pl-4">
                      {activeSession.missingInfo.map((m, idx) => (
                        <li key={idx}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="pt-3 border-t border-blue-800/70 space-y-2 text-xs">
                  <div className="font-medium text-white">Created Items</div>
                  <div className="space-y-1.5">
                    {activeSession.linkedPrdId && (
                      <button
                        type="button"
                        onClick={() => onNavigatePage('prds')}
                        className="w-full flex items-center justify-between px-3 py-2 rounded bg-[#0A1B3B] border border-blue-800 hover:bg-[#122B59] text-left transition-colors"
                      >
                        <span className="inline-flex items-center gap-1.5 font-mono text-white">
                          <FileText className="w-3.5 h-3.5 text-sky-300" />
                          {activeSession.linkedPrdId}
                        </span>
                        <span className="text-sky-300 font-medium">Open Spec</span>
                      </button>
                    )}
                    {activeSession.linkedPrIds.map((prId) => (
                      <button
                        key={prId}
                        type="button"
                        onClick={() => onNavigatePage('prs')}
                        className="w-full flex items-center justify-between px-3 py-2 rounded bg-[#0A1B3B] border border-blue-800 hover:bg-[#122B59] text-left transition-colors"
                      >
                        <span className="inline-flex items-center gap-1.5 font-mono text-white">
                          <GitPullRequest className="w-3.5 h-3.5 text-emerald-300" />
                          {prId}
                        </span>
                        <span className="text-sky-300 font-medium">Review Fix</span>
                      </button>
                    ))}
                    {activeSession.linkedTicketIds.map((tId) => (
                      <button
                        key={tId}
                        type="button"
                        onClick={() => onNavigatePage('tickets')}
                        className="w-full flex items-center justify-between px-3 py-2 rounded bg-[#0A1B3B] border border-blue-800 hover:bg-[#122B59] text-left transition-colors"
                      >
                        <span className="inline-flex items-center gap-1.5 font-mono text-white">
                          <Ticket className="w-3.5 h-3.5 text-amber-300" />
                          {tId}
                        </span>
                        <span className="text-sky-300 font-medium">View Ticket</span>
                      </button>
                    ))}
                    {!activeSession.linkedPrdId &&
                      activeSession.linkedPrIds.length === 0 &&
                      activeSession.linkedTicketIds.length === 0 && (
                        <p className="text-blue-300">None created yet.</p>
                      )}
                  </div>
                </div>

                <div className="pt-3 border-t border-blue-800/70 space-y-1.5 text-xs">
                  <div className="font-medium text-white">Usage</div>
                  <div className="flex items-center justify-between text-blue-200 font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-sky-300" /> Total Time
                    </span>
                    <span>{(activeSession.totalLatencyMs / 1000).toFixed(1)}s</span>
                  </div>
                  <div className="flex items-center justify-between text-blue-200 font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Cpu className="w-3.5 h-3.5 text-sky-300" /> Tokens
                    </span>
                    <span>{activeSession.totalTokens.toLocaleString()}</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

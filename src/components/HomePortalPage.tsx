import { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, MessageSquare, Send, Sparkles } from 'lucide-react';
import type { RequestClassification, RequestSession, RoleProfile, WorkflowStatus } from '../types';
import { SCENARIO_PRESETS, type PageRoute, type ScenarioPreset } from './AgentDeskView';

interface HomePortalPageProps {
  sessions: RequestSession[];
  profile: RoleProfile;
  isSubmitting: boolean;
  onSubmitNewRequest: (
    prompt: string,
    stakeholderName?: string,
    stakeholderRole?: string,
    scenarioTag?: string
  ) => Promise<void>;
  onOpenSession: (id: string) => void;
  onNavigatePage: (page: PageRoute) => void;
}

const FRIENDLY_STATUS: Record<WorkflowStatus, { label: string; cls: string }> = {
  gathering_context: { label: 'Reviewing', cls: 'text-sky-300' },
  investigating: { label: 'Investigating', cls: 'text-sky-300' },
  awaiting_clarification: { label: 'Needs Your Reply', cls: 'text-amber-300 font-semibold' },
  awaiting_approval: { label: 'Waiting for Approval', cls: 'text-sky-300 font-semibold' },
  conflict_detected: { label: 'Needs Team Decision', cls: 'text-red-300 font-semibold' },
  escalated: { label: 'Sent to Specialist', cls: 'text-red-300 font-semibold' },
  resolved_pending_validation: { label: 'Ready to Confirm', cls: 'text-emerald-300 font-semibold' },
  closed: { label: 'Completed', cls: 'text-emerald-300' },
  reopened: { label: 'Reopened', cls: 'text-red-300 font-semibold' },
};

const FRIENDLY_TYPE: Record<RequestClassification, string> = {
  unclassified: 'New Request',
  bug: 'Issue / Bug',
  new_feature: 'Feature Request',
  enhancement: 'Improvement',
  config_or_ops: 'Settings / Ops',
  compliance_restriction: 'Policy Check',
  duplicate: 'Existing Request',
};

export function HomePortalPage({
  sessions,
  profile,
  isSubmitting,
  onSubmitNewRequest,
  onOpenSession,
  onNavigatePage,
}: HomePortalPageProps) {
  const [prompt, setPrompt] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = prompt.trim();
    if (!text || isSubmitting) return;
    setPrompt('');
    await onSubmitNewRequest(text, profile.actorName, profile.label);
  };

  const handlePreset = async (preset: ScenarioPreset) => {
    if (isSubmitting) return;
    await onSubmitNewRequest(
      preset.prompt,
      preset.stakeholderName || profile.actorName,
      preset.stakeholderRole || profile.label,
      preset.tag
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-10 py-2">
      {/* Full-Blue Hero Request Card */}
      <section className="bg-[#0D2042] border border-blue-800/80 rounded-xl p-8 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-sky-300">
            Welcome, {profile.actorName}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight" style={{ textWrap: 'balance' }}>
            How can OpsForge help your team today?
          </h1>
          <p className="text-sm text-blue-200 max-w-2xl leading-relaxed">
            Report a problem, ask why something is blocked, or request a new product capability in plain language. OpsForge checks the system automatically and handles the next steps for you.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder='Describe what you need, e.g. "The collection dashboard is showing incorrect numbers." or "We need a better way to improve agent productivity."'
            className="w-full px-4 py-3 text-sm text-white placeholder:text-blue-300/60 border border-blue-700 rounded-lg bg-[#081630] focus:outline-none focus:ring-2 focus:ring-blue-400 resize-y"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-blue-300">
              No forms required—we will ask only if important details are missing.
            </span>
            <button
              type="submit"
              disabled={isSubmitting || !prompt.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>{isSubmitting ? 'Checking system...' : 'Send Request'}</span>
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-5 border-t border-blue-800/70 text-xs">
          <div className="flex items-start gap-2.5">
            <MessageSquare className="w-4 h-4 text-sky-300 mt-0.5 shrink-0" />
            <div>
              <div className="font-semibold text-white">Natural Conversation</div>
              <p className="text-blue-200 mt-0.5">Explain issues in your own words without rigid forms.</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-sky-300 mt-0.5 shrink-0" />
            <div>
              <div className="font-semibold text-white">Instant Root-Cause Check</div>
              <p className="text-blue-200 mt-0.5">Verifies system rules and data before opening tickets.</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-sky-300 mt-0.5 shrink-0" />
            <div>
              <div className="font-semibold text-white">Follow-Through to Closure</div>
              <p className="text-blue-200 mt-0.5">Tracks approvals and lets you confirm every delivered fix.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Common Scenarios */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Common Examples You Can Try</h2>
          <span className="text-xs text-blue-300">Click any example to test live</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {SCENARIO_PRESETS.map((preset) => (
            <button
              key={preset.tag}
              type="button"
              disabled={isSubmitting}
              onClick={() => handlePreset(preset)}
              className="text-left bg-[#0D2042] border border-blue-800/80 hover:border-blue-500 hover:bg-[#122B59] rounded-lg p-4 transition-colors disabled:opacity-50 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="text-xs font-semibold text-white">{preset.title}</div>
                <p className="text-xs text-blue-200 mt-1 leading-relaxed">{preset.subtitle}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-300 mt-1">
                <span>Try this</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Requests */}
      <section className="bg-[#0D2042] border border-blue-800/80 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Your Recent Requests</h2>
          {sessions.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigatePage('desk')}
              className="text-xs font-medium text-sky-300 hover:text-white"
            >
              Open Full Conversation View →
            </button>
          )}
        </div>

        {sessions.length === 0 ? (
          <div className="py-6 text-center text-xs text-blue-300">
            You haven't submitted any requests yet. Type a message above or pick one of the examples to begin.
          </div>
        ) : (
          <div className="divide-y divide-blue-800/70">
            {sessions.map((s) => {
              const st = FRIENDLY_STATUS[s.status];
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onOpenSession(s.id)}
                  className="w-full py-3.5 px-3 -mx-3 rounded-lg hover:bg-[#122B59] transition-colors flex flex-wrap items-center justify-between gap-4 text-left"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-blue-300">
                      <span className="font-mono font-medium text-sky-300">{s.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{FRIENDLY_TYPE[s.classification]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3 h-3" />
                        {new Date(s.updatedAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-white mt-0.5 truncate">
                      {s.title}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-xs">
                    <span className={st.cls}>{st.label}</span>
                    <ArrowRight className="w-4 h-4 text-sky-300" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

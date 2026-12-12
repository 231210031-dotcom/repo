import { useState } from 'react';
import { BookOpen, CheckCircle2, Plus } from 'lucide-react';
import type { FeedbackEntry, KnowledgeEntry, RoleProfile } from '../types';

interface KnowledgePageProps {
  knowledgeBase: KnowledgeEntry[];
  feedbackLog: FeedbackEntry[];
  profile: RoleProfile;
  onSubmitFeedback: (payload: {
    originalDecision: string;
    humanCorrection: string;
    ruleToApplyFuture: string;
  }) => Promise<void>;
}

export function KnowledgePage({
  knowledgeBase,
  feedbackLog,
  profile,
  onSubmitFeedback,
}: KnowledgePageProps) {
  const [kbFilter, setKbFilter] = useState<string>('all');
  const [origDecision, setOrigDecision] = useState('');
  const [humanCorrection, setHumanCorrection] = useState('');
  const [futureRule, setFutureRule] = useState('');
  const [busy, setBusy] = useState(false);

  const canSubmitFeedback = profile.permissions.includes('submit_feedback');
  const filteredKb =
    kbFilter === 'all' ? knowledgeBase : knowledgeBase.filter((k) => k.category === kbFilter);

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!origDecision.trim() || !humanCorrection.trim() || !futureRule.trim()) return;
    setBusy(true);
    try {
      await onSubmitFeedback({
        originalDecision: origDecision.trim(),
        humanCorrection: humanCorrection.trim(),
        ruleToApplyFuture: futureRule.trim(),
      });
      setOrigDecision('');
      setHumanCorrection('');
      setFutureRule('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">
          Knowledge Base & Continuous Learning
        </h1>
        <p className="text-sm text-blue-200 mt-0.5">
          Authoritative compliance policies, historical PRDs, resolved bugs, and human feedback rules applied to future reasoning.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-[#0D2042] border border-blue-800/80 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-sky-300" />
              <span>Organisational Knowledge Base</span>
            </h2>
            <div className="flex items-center gap-1 p-1 bg-[#0A1B3B] border border-blue-800 rounded-md text-xs">
              {[
                ['all', 'All'],
                ['org_rule', 'Org Rules'],
                ['product_doc', 'Docs'],
                ['resolved_bug', 'Resolved Bugs'],
                ['historical_prd', 'Historical PRDs'],
              ].map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setKbFilter(val)}
                  className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                    kbFilter === val ? 'bg-blue-600 text-white font-medium' : 'text-blue-200 hover:text-white hover:bg-[#102652]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-blue-800/70">
            {filteredKb.map((entry) => (
              <div key={entry.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-sky-300">{entry.id}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-blue-300">{entry.category.replace('_', ' ')}</span>
                    {entry.outdated && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-300 font-medium">
                          Outdated (Superseded by {entry.supersededBy})
                        </span>
                      </>
                    )}
                  </div>
                  <span className="text-blue-300 tabular-nums">
                    {entry.updatedAt.slice(0, 10)}
                  </span>
                </div>
                <div className="text-sm font-medium text-white">{entry.title}</div>
                <p className="text-xs text-blue-200 leading-relaxed">{entry.details}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#0D2042] border border-blue-800/80 rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Continuous Learning & AI Feedback
            </h2>
            <p className="text-xs text-blue-200 mt-1">
              Correction rules recorded here are injected directly into OpsForge's reasoning loop.
            </p>
          </div>

          <div className="space-y-2.5">
            {feedbackLog.map((fb) => (
              <div key={fb.id} className="border border-blue-800 bg-[#081630] rounded-md p-3 text-xs space-y-1">
                <div className="flex items-center justify-between text-blue-300">
                  <span className="font-mono font-semibold text-sky-300">{fb.id}</span>
                  <span>
                    {fb.submittedBy} · {fb.createdAt.slice(0, 10)}
                  </span>
                </div>
                <div className="text-blue-100">
                  <span className="font-medium text-white">Correction: </span>
                  {fb.humanCorrection}
                </div>
                <div className="text-emerald-300 flex items-start gap-1.5 pt-1">
                  <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{fb.ruleToApplyFuture}</span>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleFeedbackSubmit} className="pt-3 border-t border-blue-800/70 space-y-2.5">
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-sky-300" />
              <span>Teach OpsForge a New Correction Rule</span>
            </div>
            <input
              type="text"
              value={origDecision}
              onChange={(e) => setOrigDecision(e.target.value)}
              placeholder="Incorrect AI decision observed..."
              className="w-full px-3 py-2 text-xs bg-[#081630] text-white placeholder-blue-400 border border-blue-700 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
            <input
              type="text"
              value={humanCorrection}
              onChange={(e) => setHumanCorrection(e.target.value)}
              placeholder="What the right decision should have been..."
              className="w-full px-3 py-2 text-xs bg-[#081630] text-white placeholder-blue-400 border border-blue-700 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
            <textarea
              rows={2}
              value={futureRule}
              onChange={(e) => setFutureRule(e.target.value)}
              placeholder="Policy / rule to apply in future conversations..."
              className="w-full px-3 py-2 text-xs bg-[#081630] text-white placeholder-blue-400 border border-blue-700 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
            <button
              type="submit"
              disabled={!canSubmitFeedback || busy || !futureRule.trim()}
              className="w-full px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md disabled:opacity-40"
            >
              {canSubmitFeedback
                ? 'Save Correction Rule to Agent Memory'
                : 'Switch to PM / Engineer / Admin to Save Rules'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

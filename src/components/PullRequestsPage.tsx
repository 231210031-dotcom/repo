import { useState } from 'react';
import { CheckCircle2, XCircle, GitPullRequest } from 'lucide-react';
import type { PullRequestRecord, RoleProfile } from '../types';

interface PullRequestsPageProps {
  pullRequests: PullRequestRecord[];
  profile: RoleProfile;
  onReviewPr: (prId: string, decision: 'approve_merge' | 'reject', notes: string) => Promise<void>;
}

const PR_STATUS_TEXT: Record<PullRequestRecord['status'], { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'text-blue-300' },
  tests_failed: { label: 'Blocked · Tests Failed', cls: 'text-red-300 font-semibold' },
  pending_review: { label: 'Awaiting Engineer Review', cls: 'text-sky-300 font-semibold' },
  approved_merged: { label: 'Approved & Merged to Sandbox', cls: 'text-emerald-300 font-semibold' },
  rejected: { label: 'Changes Requested', cls: 'text-red-300' },
};

export function PullRequestsPage({
  pullRequests,
  profile,
  onReviewPr,
}: PullRequestsPageProps) {
  const [selectedPrId, setSelectedPrId] = useState<string>(pullRequests[0]?.id || '');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const canMergePr = profile.permissions.includes('merge_pr');
  const activePr = pullRequests.find((p) => p.id === selectedPrId) || pullRequests[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">Pull Requests</h1>
          <p className="text-sm text-blue-200 mt-0.5">
            Human-in-the-loop code review and sandbox unit test verification before merging fixes.
          </p>
        </div>
        <div className="text-xs text-blue-200 tabular-nums">
          Total PRs: <strong className="text-white">{pullRequests.length}</strong>
        </div>
      </div>

      {pullRequests.length === 0 ? (
        <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-10 text-center">
          <GitPullRequest className="w-8 h-8 text-sky-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-white">No Pull Requests generated yet</p>
          <p className="text-xs text-blue-200 mt-1">
            Run Scenario 1 ("The collection dashboard is showing incorrect numbers.") in Ask Assistant to inspect an autonomous bug fix PR.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-4 bg-[#0D2042] border border-blue-800/80 rounded-lg p-4 space-y-2">
            <h2 className="text-xs font-semibold text-blue-200 pb-2 border-b border-blue-800/70">
              PR Queue ({pullRequests.length})
            </h2>
            <div className="divide-y divide-blue-800/70">
              {pullRequests.map((pr) => {
                const st = PR_STATUS_TEXT[pr.status];
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => setSelectedPrId(pr.id)}
                    className={`w-full text-left py-2.5 px-2.5 -mx-2.5 rounded-md transition-colors ${
                      pr.id === activePr?.id ? 'bg-[#122B59]' : 'hover:bg-[#102652]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-sky-300">{pr.id}</span>
                      <span className="font-mono text-blue-300 tabular-nums">
                        {pr.testRun.passedCount}/{pr.testRun.total} tests
                      </span>
                    </div>
                    <p className="text-xs font-medium text-white mt-1 line-clamp-2">
                      {pr.title}
                    </p>
                    <p className={`text-[11px] mt-1 ${st.cls}`}>{st.label}</p>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="lg:col-span-8">
            {activePr && (
              <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-blue-800/70">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-blue-300">
                      <span className="font-mono font-semibold text-sky-300">{activePr.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{activePr.filePath}</span>
                      <span aria-hidden="true">·</span>
                      <span>Session {activePr.sessionId}</span>
                    </div>
                    <h2 className="text-base font-semibold text-white mt-1">
                      {activePr.title}
                    </h2>
                    <p className="text-xs text-blue-200 mt-1">{activePr.description}</p>
                  </div>
                  <div className="text-right text-xs">
                    <div className={PR_STATUS_TEXT[activePr.status].cls}>
                      {PR_STATUS_TEXT[activePr.status].label}
                    </div>
                    <div className="text-blue-300 mt-1 tabular-nums">
                      Tests: {activePr.testRun.passedCount}/{activePr.testRun.total} passed
                    </div>
                  </div>
                </div>

                <div className="text-xs bg-[#0A1B3B] border border-blue-800 rounded-md p-3">
                  <span className="font-semibold text-white">Verified Root Cause: </span>
                  <span className="text-blue-100">{activePr.rootCause}</span>
                </div>

                <div className="border border-blue-800 rounded-md overflow-hidden bg-[#081630]">
                  <div className="px-3 py-2 bg-[#102652] border-b border-blue-800 text-xs font-medium text-white flex items-center justify-between">
                    <span>Sandbox Unit Test Verification</span>
                    <span className="font-mono tabular-nums text-sky-300">
                      {activePr.testRun.passed ? 'PASS' : 'FAIL'} ({activePr.testRun.passedCount}/{activePr.testRun.total})
                    </span>
                  </div>
                  <div className="divide-y divide-blue-800/70">
                    {activePr.testRun.results.map((tc, idx) => (
                      <div key={idx} className="px-3 py-2 text-xs flex items-start justify-between gap-4">
                        <div className="flex items-start gap-2">
                          {tc.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 mt-0.5 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-red-300 mt-0.5 shrink-0" />
                          )}
                          <div>
                            <span className="font-mono text-blue-300">{tc.suite}</span>{' '}
                            <span className="text-blue-100">{tc.name}</span>
                            {tc.error && (
                              <pre className="mt-1 font-mono text-[11px] text-red-200 bg-red-950/60 p-2 rounded border border-red-700/70 whitespace-pre-wrap">
                                {tc.error}
                              </pre>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-blue-300 tabular-nums shrink-0">
                          {tc.durationMs}ms
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-medium text-blue-200 mb-1.5">Current Sandbox Code</div>
                    <pre className="font-mono text-[11px] leading-relaxed bg-[#081630] border border-blue-800 rounded-md p-3 overflow-x-auto max-h-72 text-blue-200">
                      {activePr.originalCode}
                    </pre>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-sky-300 mb-1.5">Proposed Patch</div>
                    <pre className="font-mono text-[11px] leading-relaxed bg-[#040D1F] border border-blue-600/80 rounded-md p-3 overflow-x-auto max-h-72 text-blue-50">
                      {activePr.proposedCode}
                    </pre>
                  </div>
                </div>

                {activePr.status === 'pending_review' ? (
                  <div className="pt-3 border-t border-blue-800/70 flex flex-wrap items-center justify-between gap-3">
                    <input
                      type="text"
                      value={reviewNotes[activePr.id] || ''}
                      onChange={(e) => setReviewNotes((p) => ({ ...p, [activePr.id]: e.target.value }))}
                      placeholder="Optional engineer review note..."
                      className="flex-1 min-w-[220px] px-3 py-2 text-xs bg-[#081630] text-white placeholder-blue-400 border border-blue-700 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400"
                    />
                    <div className="flex items-center gap-2">
                      {!canMergePr && (
                        <span className="text-xs text-amber-300">
                          Switch role to Senior Engineer or Admin to merge
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={!canMergePr || busyId === activePr.id}
                        onClick={async () => {
                          setBusyId(activePr.id);
                          try {
                            await onReviewPr(activePr.id, 'reject', reviewNotes[activePr.id] || '');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-2 text-xs font-medium bg-[#102652] border border-blue-700 text-blue-100 hover:bg-blue-800 rounded-md disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        Request Changes
                      </button>
                      <button
                        type="button"
                        disabled={!canMergePr || !activePr.testRun.passed || busyId === activePr.id}
                        onClick={async () => {
                          setBusyId(activePr.id);
                          try {
                            await onReviewPr(activePr.id, 'approve_merge', reviewNotes[activePr.id] || '');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        Approve & Merge to Sandbox
                      </button>
                    </div>
                  </div>
                ) : (
                  activePr.reviewedBy && (
                    <div className="pt-3 border-t border-blue-800/70 text-xs text-blue-200">
                      Reviewed by <span className="font-medium text-white">{activePr.reviewedBy}</span>: {activePr.reviewNotes}
                    </div>
                  )
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

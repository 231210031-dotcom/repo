import { useState } from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import type { PrdDocument, RoleProfile } from '../types';

interface PrdsPageProps {
  prds: PrdDocument[];
  profile: RoleProfile;
  onApprovePrd: (prdId: string, action: 'approved' | 'requested_changes', notes: string) => Promise<void>;
  onResolveConflict: (
    prdId: string,
    conflictId: string,
    resolution: 'kept_existing' | 'adopted_new' | 'merged',
    notes: string
  ) => Promise<void>;
}

const PRD_STATUS_LABEL: Record<PrdDocument['status'], { label: string; cls: string }> = {
  draft: { label: 'Drafting', cls: 'text-blue-300' },
  conflict_blocked: { label: 'Blocked · Stakeholder Conflict', cls: 'text-red-300 font-semibold' },
  pending_approval: { label: 'Ready for PM Approval', cls: 'text-sky-300 font-semibold' },
  approved: { label: 'Approved', cls: 'text-emerald-300 font-semibold' },
};

export function PrdsPage({
  prds,
  profile,
  onApprovePrd,
  onResolveConflict,
}: PrdsPageProps) {
  const [selectedPrdId, setSelectedPrdId] = useState<string>(prds[0]?.id || '');
  const [conflictNotes, setConflictNotes] = useState<Record<string, string>>({});
  const [approvalNote, setApprovalNote] = useState('');
  const [busy, setBusy] = useState(false);

  const activePrd = prds.find((p) => p.id === selectedPrdId) || prds[0];
  const canApprovePrd = profile.permissions.includes('approve_prd');
  const canResolveConflict = profile.permissions.includes('resolve_conflict');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">
          Product Requirements & Conflict Governance
        </h1>
        <p className="text-sm text-blue-200 mt-0.5">
          Inspect evolving PRDs, locked stakeholder agreements, and contradictory requirements blocked for PM review.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 bg-[#0D2042] border border-blue-800/80 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-blue-800/70">
            <h2 className="text-xs font-semibold text-blue-200">PRDs</h2>
            <span className="text-xs text-blue-300 tabular-nums">{prds.length}</span>
          </div>
          <div className="divide-y divide-blue-800/70">
            {prds.map((p) => {
              const st = PRD_STATUS_LABEL[p.status];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPrdId(p.id)}
                  className={`w-full text-left py-2.5 px-2.5 -mx-2.5 rounded-md transition-colors ${
                    p.id === activePrd?.id ? 'bg-[#122B59]' : 'hover:bg-[#102652]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-blue-300">
                    <span className="font-mono font-semibold text-sky-300">{p.id}</span>
                    <span className="font-mono tabular-nums">v{p.version}</span>
                  </div>
                  <div className="text-xs font-medium text-white mt-1">{p.title}</div>
                  <div className={`text-[11px] mt-1 ${st.cls}`}>{st.label}</div>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="lg:col-span-9">
          {activePrd && (
            <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-blue-800/70">
                <div>
                  <div className="flex items-center gap-2 text-xs text-blue-300">
                    <span className="font-mono font-semibold text-sky-300">{activePrd.id}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Version {activePrd.version}</span>
                    <span aria-hidden="true">·</span>
                    <span>Updated {new Date(activePrd.updatedAt).toLocaleString()}</span>
                  </div>
                  <h2 className="text-lg font-semibold text-white mt-1">{activePrd.title}</h2>
                </div>
                <div className={`text-xs ${PRD_STATUS_LABEL[activePrd.status].cls}`}>
                  {PRD_STATUS_LABEL[activePrd.status].label}
                </div>
              </div>

              {activePrd.conflicts.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-red-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Stakeholder Conflict Governance ({activePrd.conflicts.length})</span>
                  </h3>
                  {activePrd.conflicts.map((c) => (
                    <div
                      key={c.id}
                      className="border border-red-700/70 bg-red-950/35 rounded-lg p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-red-200">
                          {c.id} · {c.field}
                        </span>
                        <span className="text-blue-200 font-medium">
                          Status: {c.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="bg-[#081630] border border-blue-800 rounded p-3">
                          <div className="font-semibold text-white mb-1">
                            Previously Agreed Decision ({c.existingSource})
                          </div>
                          <p className="text-blue-100">{c.existingAgreedDecision}</p>
                        </div>
                        <div className="bg-[#081630] border border-red-700/70 rounded p-3">
                          <div className="font-semibold text-red-300 mb-1">
                            Contradictory Requirement ({c.conflictingSource})
                          </div>
                          <p className="text-red-100">{c.conflictingRequirement}</p>
                        </div>
                      </div>

                      {c.status === 'unresolved' ? (
                        <div className="space-y-2 pt-2">
                          <input
                            type="text"
                            value={conflictNotes[c.id] || ''}
                            onChange={(e) =>
                              setConflictNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                            }
                            placeholder="Resolution notes or merged policy wording..."
                            className="w-full px-3 py-2 text-xs bg-[#081630] text-white placeholder-blue-400 border border-blue-700 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {!canResolveConflict && (
                              <span className="text-xs text-amber-300">
                                Switch role to Product Manager or Admin to resolve conflict
                              </span>
                            )}
                            <div className="flex flex-wrap gap-2 ml-auto">
                              <button
                                type="button"
                                disabled={!canResolveConflict || busy}
                                onClick={async () => {
                                  setBusy(true);
                                  try {
                                    await onResolveConflict(
                                      activePrd.id,
                                      c.id,
                                      'kept_existing',
                                      conflictNotes[c.id] || 'Preserved existing compliance baseline.'
                                    );
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                className="px-3 py-1.5 text-xs font-medium bg-[#102652] border border-blue-700 text-blue-100 hover:bg-blue-800 rounded-md disabled:opacity-40 whitespace-nowrap"
                              >
                                Keep Existing Agreed
                              </button>
                              <button
                                type="button"
                                disabled={!canResolveConflict || busy}
                                onClick={async () => {
                                  setBusy(true);
                                  try {
                                    await onResolveConflict(
                                      activePrd.id,
                                      c.id,
                                      'merged',
                                      conflictNotes[c.id] || 'Merged conditional rule preserving compliance.'
                                    );
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                className="px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md disabled:opacity-40 whitespace-nowrap"
                              >
                                Merge Decision
                              </button>
                              <button
                                type="button"
                                disabled={!canResolveConflict || busy}
                                onClick={async () => {
                                  setBusy(true);
                                  try {
                                    await onResolveConflict(
                                      activePrd.id,
                                      c.id,
                                      'adopted_new',
                                      conflictNotes[c.id] || 'Adopted new stakeholder requirement.'
                                    );
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                className="px-3 py-1.5 text-xs font-medium bg-red-950/60 border border-red-700/70 text-red-200 hover:bg-red-900/60 rounded-md disabled:opacity-40 whitespace-nowrap"
                              >
                                Adopt New
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-blue-200">
                          Resolved by <span className="font-medium text-white">{c.resolvedBy}</span>: {c.resolutionNotes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-sky-300" />
                  <span>Locked Agreed Decisions (Protected Against Silent Overwrites)</span>
                </h3>
                {activePrd.agreedDecisions.length === 0 ? (
                  <p className="text-xs text-blue-300">No locked decisions recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {activePrd.agreedDecisions.map((d) => (
                      <div
                        key={d.id}
                        className="text-xs bg-[#081630] border border-blue-800 rounded px-3 py-2 flex items-start justify-between gap-4"
                      >
                        <div>
                          <span className="font-mono font-semibold text-sky-300 mr-2">{d.id}</span>
                          <span className="text-blue-100">{d.decision}</span>
                        </div>
                        <span className="text-blue-300 shrink-0">{d.owner}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm pt-2 border-t border-blue-800/70">
                <div>
                  <h4 className="text-xs font-semibold text-white mb-1.5">Underlying Business Problem</h4>
                  <p className="text-xs text-blue-100 leading-relaxed">{activePrd.businessProblem}</p>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-white mb-1.5">Proposed Solution</h4>
                  <p className="text-xs text-blue-100 leading-relaxed">{activePrd.proposedSolution}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div>
                  <h4 className="font-semibold text-white mb-1.5">Acceptance Criteria</h4>
                  <ul className="list-disc pl-4 space-y-1 text-blue-100">
                    {activePrd.acceptanceCriteria.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="font-semibold text-white mb-1.5">Success Metrics</h4>
                  <ul className="list-disc pl-4 space-y-1 text-blue-100">
                    {activePrd.successMetrics.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs pt-2 border-t border-blue-800/70">
                <div>
                  <h4 className="font-semibold text-white mb-1.5">Affected Users</h4>
                  <ul className="list-disc pl-4 space-y-1 text-blue-200">
                    {activePrd.affectedUsers.map((u, i) => (
                      <li key={i}>{u}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="font-semibold text-white mb-1.5">Existing Capabilities & Deps</h4>
                  <ul className="list-disc pl-4 space-y-1 text-blue-200">
                    {activePrd.existingCapabilitiesAndDependencies.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="font-semibold text-white mb-1.5">Edge Cases & Open Questions</h4>
                  <ul className="list-disc pl-4 space-y-1 text-blue-200">
                    {activePrd.edgeCasesAndOpenQuestions.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-blue-800/70 flex flex-wrap items-center justify-between gap-3">
                <input
                  type="text"
                  value={approvalNote}
                  onChange={(e) => setApprovalNote(e.target.value)}
                  placeholder="Stakeholder sign-off note..."
                  className="flex-1 min-w-[220px] px-3 py-2 text-xs bg-[#081630] text-white placeholder-blue-400 border border-blue-700 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
                <div className="flex items-center gap-2">
                  {!canApprovePrd && (
                    <span className="text-xs text-amber-300">
                      Switch role to Product Manager or Admin to approve
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={!canApprovePrd || busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onApprovePrd(activePrd.id, 'requested_changes', approvalNote);
                        setApprovalNote('');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="px-3 py-2 text-xs font-medium bg-[#102652] border border-blue-700 text-blue-100 hover:bg-blue-800 rounded-md disabled:opacity-40 whitespace-nowrap"
                  >
                    Request Changes
                  </button>
                  <button
                    type="button"
                    disabled={
                      !canApprovePrd ||
                      busy ||
                      activePrd.conflicts.some((c) => c.status === 'unresolved')
                    }
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onApprovePrd(activePrd.id, 'approved', approvalNote);
                        setApprovalNote('');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md disabled:opacity-40 whitespace-nowrap"
                  >
                    Approve PRD
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

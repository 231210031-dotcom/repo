import { useCallback, useEffect, useState } from 'react';
import {
  approvePrd,
  createAuthSession,
  createSessionRequest,
  fetchWorkspace,
  performTicketAction,
  resetSandboxApi,
  resetWorkspaceApi,
  resolvePrdConflict,
  reviewPullRequest,
  runEvaluationSuiteApi,
  runSandboxTestsApi,
  sendSessionMessage,
  submitFeedbackRule,
  toggleFaultModeApi,
  type WorkspacePayload,
} from './api';
import { AgentDeskView, type PageRoute } from './components/AgentDeskView';
import { AuditPage } from './components/AuditPage';
import { EvaluationsPage } from './components/EvaluationsPage';
import { HomePortalPage } from './components/HomePortalPage';
import { KnowledgePage } from './components/KnowledgePage';
import { PrdsPage } from './components/PrdsPage';
import { PullRequestsPage } from './components/PullRequestsPage';
import { SandboxPage } from './components/SandboxPage';
import { TicketsPage } from './components/TicketsPage';
import type { UserRole } from './types';

const VALID_PAGES: PageRoute[] = [
  'home',
  'desk',
  'prs',
  'tickets',
  'prds',
  'knowledge',
  'sandbox',
  'evals',
  'audit',
];

function getInitialPage(): PageRoute {
  const hash = window.location.hash.replace('#', '') as PageRoute;
  return VALID_PAGES.includes(hash) ? hash : 'home';
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [activePage, setActivePage] = useState<PageRoute>(getInitialPage);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const navigatePage = useCallback((page: PageRoute) => {
    setActivePage(page);
    if (window.location.hash !== `#${page}`) {
      window.location.hash = page;
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace('#', '') as PageRoute;
      if (VALID_PAGES.includes(hash)) {
        setActivePage(hash);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const loadWorkspace = useCallback(async () => {
    const data = await fetchWorkspace();
    setWorkspace(data);
    setActiveSessionId((prev) => {
      if (prev && data.sessions.some((s) => s.id === prev)) return prev;
      return data.sessions[0]?.id || null;
    });
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await createAuthSession('ops_requester');
        if (mounted) {
          await loadWorkspace();
        }
      } catch (err) {
        if (mounted) {
          setErrorBanner(err instanceof Error ? err.message : 'Failed to initialize workspace.');
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadWorkspace]);

  const handleRoleSwitch = async (nextRole: UserRole) => {
    setErrorBanner(null);
    try {
      await createAuthSession(nextRole);
      await loadWorkspace();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to switch role.');
    }
  };

  const handleSubmitNewRequest = async (
    prompt: string,
    stakeholderName?: string,
    stakeholderRole?: string,
    scenarioTag?: string
  ) => {
    setErrorBanner(null);
    setIsSubmitting(true);
    try {
      const isScenario5 = scenarioTag === 'Scenario 5';
      if (isScenario5) {
        if (!workspace?.profile.permissions.includes('toggle_fault_mode')) {
          await createAuthSession('admin');
        }
        await toggleFaultModeApi(true);
      }

      const res = await createSessionRequest({
        prompt,
        scenarioTag,
        stakeholderName,
        stakeholderRole,
      });
      await loadWorkspace();
      setActiveSessionId(res.session.id);
      navigatePage('desk');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Agent request failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendMessage = async (
    sessionId: string,
    message: string,
    stakeholderName?: string,
    stakeholderRole?: string
  ) => {
    setErrorBanner(null);
    setIsSubmitting(true);
    try {
      await sendSessionMessage(sessionId, {
        message,
        stakeholderName,
        stakeholderRole,
      });
      await loadWorkspace();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReviewPr = async (
    prId: string,
    decision: 'approve_merge' | 'reject',
    notes: string
  ) => {
    setErrorBanner(null);
    try {
      await reviewPullRequest(prId, decision, notes);
      await loadWorkspace();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to review pull request.');
    }
  };

  const handleTicketAction = async (
    ticketId: string,
    action: 'validate_close' | 'reopen' | 'mark_delivered' | 'follow_up',
    note: string
  ) => {
    setErrorBanner(null);
    try {
      await performTicketAction(ticketId, action, note);
      await loadWorkspace();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update ticket.');
    }
  };

  const handleApprovePrd = async (
    prdId: string,
    action: 'approved' | 'requested_changes',
    notes: string
  ) => {
    setErrorBanner(null);
    try {
      await approvePrd(prdId, action, notes);
      await loadWorkspace();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update PRD approval.');
    }
  };

  const handleResolveConflict = async (
    prdId: string,
    conflictId: string,
    resolution: 'kept_existing' | 'adopted_new' | 'merged',
    notes: string
  ) => {
    setErrorBanner(null);
    try {
      await resolvePrdConflict(prdId, conflictId, resolution, notes);
      await loadWorkspace();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to resolve conflict.');
    }
  };

  const handleSubmitFeedback = async (payload: {
    originalDecision: string;
    humanCorrection: string;
    ruleToApplyFuture: string;
  }) => {
    setErrorBanner(null);
    try {
      await submitFeedbackRule({
        ...payload,
        sessionId: activeSessionId || undefined,
      });
      await loadWorkspace();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save feedback rule.');
    }
  };

  const handleRunTests = async (suite: 'all' | 'collections' | 'dialer' | 'whatsapp') => {
    setErrorBanner(null);
    const res = await runSandboxTestsApi(suite);
    await loadWorkspace();
    return res.result;
  };

  const handleToggleFaultMode = async (enabled: boolean) => {
    setErrorBanner(null);
    try {
      await toggleFaultModeApi(enabled);
      await loadWorkspace();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to toggle fault mode.');
    }
  };

  const handleResetSandbox = async () => {
    setErrorBanner(null);
    try {
      await resetSandboxApi();
      await loadWorkspace();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to reset sandbox.');
    }
  };

  const handleRunEvals = async () => {
    setErrorBanner(null);
    try {
      await runEvaluationSuiteApi();
      await loadWorkspace();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Evaluation suite failed.');
    }
  };

  const handleResetWorkspace = async () => {
    setErrorBanner(null);
    try {
      await resetWorkspaceApi();
      setActiveSessionId(null);
      await loadWorkspace();
      navigatePage('home');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Reset failed.');
    }
  };

  const pendingPrCount =
    workspace?.pullRequests.filter((p) => p.status === 'pending_review').length || 0;
  const openTicketCount =
    workspace?.tickets.filter((t) => t.status !== 'validated_closed').length || 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#07142B] text-blue-50">
      {/* Top Bar Contract: Deep Navy Blue with 3 zones separated by gap-8 */}
      <header className="bg-[#040D1F] text-white border-b border-blue-900/80 px-6 py-3.5 flex items-center justify-between gap-8">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            navigatePage('home');
          }}
          className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          OpsForge
        </a>

        <nav className="flex items-center gap-6 text-sm font-medium text-blue-200 overflow-x-auto">
          {[
            ['home', 'Home'],
            ['desk', 'My Requests'],
            ['prds', 'Product Specs'],
            ['prs', 'Code Fixes'],
            ['knowledge', 'Rules & Help'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => navigatePage(id as PageRoute)}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activePage === id
                  ? 'border-blue-400 text-white'
                  : 'border-transparent hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveSessionId(null);
              navigatePage('home');
            }}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            New Request
          </button>
        </div>
      </header>

      {/* Blue Secondary Workspace Bar */}
      {workspace && (
        <div className="bg-[#0A1B3B] border-b border-blue-900/70 px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-blue-200 tabular-nums">
            <button
              type="button"
              onClick={() => navigatePage('tickets')}
              className={`hover:text-white transition-colors ${
                activePage === 'tickets' ? 'text-white font-semibold underline' : ''
              }`}
            >
              Tickets ({openTicketCount})
            </button>
            <span aria-hidden="true" className="text-blue-700">·</span>
            <button
              type="button"
              onClick={() => navigatePage('prs')}
              className={`hover:text-white transition-colors ${
                activePage === 'prs' ? 'text-white font-semibold underline' : ''
              }`}
            >
              Pending Fixes ({pendingPrCount})
            </button>
            <span aria-hidden="true" className="text-blue-700">·</span>
            <button
              type="button"
              onClick={() => navigatePage('sandbox')}
              className={`hover:text-white transition-colors ${
                activePage === 'sandbox' ? 'text-white font-semibold underline' : ''
              }`}
            >
              Test Sandbox
            </button>
            <span aria-hidden="true" className="text-blue-700">·</span>
            <button
              type="button"
              onClick={() => navigatePage('evals')}
              className={`hover:text-white transition-colors ${
                activePage === 'evals' ? 'text-white font-semibold underline' : ''
              }`}
            >
              Quality Checks
            </button>
            <span aria-hidden="true" className="text-blue-700">·</span>
            <button
              type="button"
              onClick={() => navigatePage('audit')}
              className={`hover:text-white transition-colors ${
                activePage === 'audit' ? 'text-white font-semibold underline' : ''
              }`}
            >
              Activity Log
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="rbac-role" className="text-blue-200">
              View as:
            </label>
            <select
              id="rbac-role"
              value={workspace.profile.role}
              onChange={(e) => handleRoleSwitch(e.target.value as UserRole)}
              className="bg-[#102652] border border-blue-700 rounded-md px-2.5 py-1 text-xs font-medium text-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              {workspace.allRoles.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.actorName} ({r.label})
                </option>
              ))}
            </select>

            {workspace.profile.permissions.includes('reset_workspace') && (
              <button
                type="button"
                onClick={handleResetWorkspace}
                className="px-2.5 py-1 text-xs font-medium text-blue-100 bg-[#102652] border border-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
              >
                Reset Demo
              </button>
            )}
          </div>
        </div>
      )}

      {errorBanner && (
        <div className="max-w-6xl w-full mx-auto px-6 pt-4">
          <div className="bg-red-950/70 border border-red-700 text-red-200 px-4 py-3 rounded-md text-xs flex items-center justify-between gap-4">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="font-medium underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Spacious Centered Full-Blue Frontend Page Viewport */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-8">
        {isLoading || !workspace ? (
          <div className="bg-[#0D2042] border border-blue-800 rounded-xl p-8 text-sm text-blue-200">
            Loading OpsForge...
          </div>
        ) : (
          <>
            {activePage === 'home' && (
              <HomePortalPage
                sessions={workspace.sessions}
                profile={workspace.profile}
                isSubmitting={isSubmitting}
                onSubmitNewRequest={handleSubmitNewRequest}
                onOpenSession={(id) => {
                  setActiveSessionId(id);
                  navigatePage('desk');
                }}
                onNavigatePage={navigatePage}
              />
            )}

            {activePage === 'desk' && (
              <AgentDeskView
                sessions={workspace.sessions}
                activeSessionId={activeSessionId}
                profile={workspace.profile}
                isSubmitting={isSubmitting}
                onSelectSession={(id) => setActiveSessionId(id)}
                onSubmitNewRequest={handleSubmitNewRequest}
                onSendMessage={handleSendMessage}
                onNavigatePage={navigatePage}
              />
            )}

            {activePage === 'prs' && (
              <PullRequestsPage
                pullRequests={workspace.pullRequests}
                profile={workspace.profile}
                onReviewPr={handleReviewPr}
              />
            )}

            {activePage === 'tickets' && (
              <TicketsPage
                tickets={workspace.tickets}
                profile={workspace.profile}
                onTicketAction={handleTicketAction}
              />
            )}

            {activePage === 'prds' && (
              <PrdsPage
                prds={workspace.prds}
                profile={workspace.profile}
                onApprovePrd={handleApprovePrd}
                onResolveConflict={handleResolveConflict}
              />
            )}

            {activePage === 'knowledge' && (
              <KnowledgePage
                knowledgeBase={workspace.knowledgeBase}
                feedbackLog={workspace.feedbackLog}
                profile={workspace.profile}
                onSubmitFeedback={handleSubmitFeedback}
              />
            )}

            {activePage === 'sandbox' && (
              <SandboxPage
                sandboxFiles={workspace.sandboxFiles}
                sandboxDb={workspace.sandboxDb}
                sandboxLogs={workspace.sandboxLogs}
                simulatedFaultMode={workspace.simulatedFaultMode}
                profile={workspace.profile}
                onRunTests={handleRunTests}
                onToggleFaultMode={handleToggleFaultMode}
                onResetSandbox={handleResetSandbox}
              />
            )}

            {activePage === 'evals' && (
              <EvaluationsPage
                evalRuns={workspace.evalRuns}
                onRunEvals={handleRunEvals}
              />
            )}

            {activePage === 'audit' && <AuditPage auditLog={workspace.auditLog} />}
          </>
        )}
      </main>
    </div>
  );
}

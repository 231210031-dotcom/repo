import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import type { RequestSession, UserRole } from './src/types.ts';
import { runAgentTurn } from './server/agent.ts';
import {
  ROLE_PROFILES,
  issueSessionToken,
  requireAuth,
  requirePermission,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { runEvaluationSuite } from './server/evaluator.ts';
import { SANDBOX_APP_LOGS, SANDBOX_DB, runSandboxTestSuite } from './server/sandbox.ts';
import { store } from './server/store.ts';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'opsforge-server' });
  });

  // Auth / RBAC session issuance
  app.post('/api/auth/session', (req, res) => {
    const role = String(req.body?.role || 'ops_requester') as UserRole;
    const customName = typeof req.body?.actorName === 'string' ? req.body.actorName : undefined;
    if (!ROLE_PROFILES[role]) {
      res.status(400).json({ error: 'Invalid role selected.' });
      return;
    }
    const token = issueSessionToken(role, customName);
    const profile = ROLE_PROFILES[role];
    res.json({
      token,
      profile: {
        ...profile,
        actorName: customName?.trim() || profile.actorName,
      },
      allRoles: Object.values(ROLE_PROFILES),
    });
  });

  // Workspace bootstrap state
  app.get('/api/workspace', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = store.getState();
    res.json({
      auth: req.auth,
      profile: ROLE_PROFILES[req.auth!.role],
      allRoles: Object.values(ROLE_PROFILES),
      sessions: state.sessions,
      prds: state.prds,
      pullRequests: state.pullRequests,
      tickets: state.tickets,
      knowledgeBase: state.knowledgeBase,
      feedbackLog: state.feedbackLog,
      auditLog: state.auditLog,
      evalRuns: state.evalRuns,
      sandboxFiles: state.sandboxFiles,
      sandboxDb: SANDBOX_DB,
      sandboxLogs: SANDBOX_APP_LOGS,
      simulatedFaultMode: state.simulatedFaultMode,
    });
  });

  // Create a new request session and execute first AI agent turn
  app.post(
    '/api/sessions',
    requireAuth,
    requirePermission('submit_request'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const prompt = String(req.body?.prompt || '').trim();
        const scenarioTag =
          typeof req.body?.scenarioTag === 'string' ? req.body.scenarioTag : undefined;
        const stakeholderName =
          typeof req.body?.stakeholderName === 'string' && req.body.stakeholderName.trim()
            ? req.body.stakeholderName.trim()
            : req.auth!.actorName;
        const stakeholderRole =
          typeof req.body?.stakeholderRole === 'string' && req.body.stakeholderRole.trim()
            ? req.body.stakeholderRole.trim()
            : ROLE_PROFILES[req.auth!.role].label;

        if (!prompt) {
          res.status(400).json({ error: 'Prompt text is required.' });
          return;
        }

        const state = store.getState();
        const sessionId = `REQ-${100 + state.sessions.length + 1}`;
        const session: RequestSession = {
          id: sessionId,
          title: prompt.length > 72 ? `${prompt.slice(0, 69)}...` : prompt,
          scenarioTag,
          createdBy: stakeholderName,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          classification: 'unclassified',
          classificationReason: 'Pending initial investigation',
          classificationConfidence: 0,
          classificationHistory: [],
          status: 'gathering_context',
          missingInfo: [],
          findings: [],
          linkedPrIds: [],
          linkedTicketIds: [],
          messages: [],
          totalLatencyMs: 0,
          totalTokens: 0,
          totalCostUsd: 0,
        };
        state.sessions.unshift(session);
        store.addAudit({
          actor: stakeholderName,
          role: req.auth!.role,
          action: `Submitted request ${sessionId}`,
          entityType: 'session',
          entityId: sessionId,
          details: prompt,
        });

        const result = await runAgentTurn({
          session,
          userText: prompt,
          actorName: stakeholderName,
          actorRoleLabel: stakeholderRole,
        });

        res.json(result);
      } catch (err) {
        console.error('Error creating session:', err);
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to process agent turn.',
        });
      }
    }
  );

  // Continue conversation in an existing session (supports simulating different stakeholders!)
  app.post(
    '/api/sessions/:id/messages',
    requireAuth,
    requirePermission('reply_conversation'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const state = store.getState();
        const session = state.sessions.find((s) => s.id === req.params.id);
        if (!session) {
          res.status(404).json({ error: 'Session not found.' });
          return;
        }
        const message = String(req.body?.message || '').trim();
        if (!message) {
          res.status(400).json({ error: 'Message text is required.' });
          return;
        }

        const stakeholderName =
          typeof req.body?.stakeholderName === 'string' && req.body.stakeholderName.trim()
            ? req.body.stakeholderName.trim()
            : req.auth!.actorName;
        const stakeholderRole =
          typeof req.body?.stakeholderRole === 'string' && req.body.stakeholderRole.trim()
            ? req.body.stakeholderRole.trim()
            : ROLE_PROFILES[req.auth!.role].label;

        const result = await runAgentTurn({
          session,
          userText: message,
          actorName: stakeholderName,
          actorRoleLabel: stakeholderRole,
        });

        res.json(result);
      } catch (err) {
        console.error('Error sending message:', err);
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to process reply.',
        });
      }
    }
  );

  // Pull Request HITL Approval / Merge / Reject (Senior Engineer or Admin)
  app.post(
    '/api/pull-requests/:id/review',
    requireAuth,
    requirePermission('merge_pr'),
    (req: AuthenticatedRequest, res) => {
      const state = store.getState();
      const pr = state.pullRequests.find((p) => p.id === req.params.id);
      if (!pr) {
        res.status(404).json({ error: 'Pull request not found.' });
        return;
      }

      const decision = String(req.body?.decision || '');
      const notes = String(req.body?.notes || '').trim();

      if (decision === 'approve_merge') {
        if (!pr.testRun.passed) {
          res.status(400).json({ error: 'Cannot merge a Pull Request whose sandbox tests failed.' });
          return;
        }
        if (state.sandboxFiles[pr.filePath]) {
          state.sandboxFiles[pr.filePath].content = pr.proposedCode;
        }
        pr.status = 'approved_merged';
        pr.reviewedBy = req.auth!.actorName;
        pr.reviewNotes = notes || 'Approved and merged to sandbox repository.';
        pr.updatedAt = new Date().toISOString();

        const session = state.sessions.find((s) => s.id === pr.sessionId);
        if (session) {
          session.status = 'resolved_pending_validation';
          session.messages.push({
            id: `msg-${Date.now()}-sys`,
            sender: 'system',
            content: `${pr.id} was approved & merged to ${pr.filePath} by ${req.auth!.actorName}. Ready for requester validation.`,
            timestamp: new Date().toISOString(),
          });
        }

        store.addAudit({
          actor: req.auth!.actorName,
          role: req.auth!.role,
          action: `Approved and merged ${pr.id} into sandbox ${pr.filePath}`,
          entityType: 'pr',
          entityId: pr.id,
          details: pr.reviewNotes,
        });
      } else if (decision === 'reject') {
        pr.status = 'rejected';
        pr.reviewedBy = req.auth!.actorName;
        pr.reviewNotes = notes || 'Changes requested by reviewer.';
        pr.updatedAt = new Date().toISOString();
        store.addAudit({
          actor: req.auth!.actorName,
          role: req.auth!.role,
          action: `Rejected ${pr.id}`,
          entityType: 'pr',
          entityId: pr.id,
          details: pr.reviewNotes,
        });
      } else {
        res.status(400).json({ error: 'Decision must be approve_merge or reject.' });
        return;
      }

      store.save();
      res.json({ pullRequest: pr });
    }
  );

  // PRD Approval (Product Manager or Admin)
  app.post(
    '/api/prds/:id/approve',
    requireAuth,
    requirePermission('approve_prd'),
    (req: AuthenticatedRequest, res) => {
      const state = store.getState();
      const prd = state.prds.find((p) => p.id === req.params.id);
      if (!prd) {
        res.status(404).json({ error: 'PRD not found.' });
        return;
      }
      if (prd.conflicts.some((c) => c.status === 'unresolved')) {
        res.status(400).json({
          error: 'Cannot approve PRD while unresolved stakeholder conflicts exist.',
        });
        return;
      }

      const action = req.body?.action === 'requested_changes' ? 'requested_changes' : 'approved';
      const notes = String(req.body?.notes || 'Approved for engineering execution.');
      const now = new Date().toISOString();

      prd.status = action === 'approved' ? 'approved' : 'draft';
      prd.approvalHistory.push({
        action,
        actor: req.auth!.actorName,
        role: req.auth!.role,
        notes,
        timestamp: now,
      });
      prd.updatedAt = now;

      store.addAudit({
        actor: req.auth!.actorName,
        role: req.auth!.role,
        action: `${action === 'approved' ? 'Approved' : 'Requested changes on'} ${prd.id} v${prd.version}`,
        entityType: 'prd',
        entityId: prd.id,
        details: notes,
      });
      store.save();
      res.json({ prd });
    }
  );

  // PRD Conflict Resolution (Product Manager or Admin)
  app.post(
    '/api/prds/:id/conflicts/:conflictId/resolve',
    requireAuth,
    requirePermission('resolve_conflict'),
    (req: AuthenticatedRequest, res) => {
      const state = store.getState();
      const prd = state.prds.find((p) => p.id === req.params.id);
      if (!prd) {
        res.status(404).json({ error: 'PRD not found.' });
        return;
      }
      const conflict = prd.conflicts.find((c) => c.id === req.params.conflictId);
      if (!conflict) {
        res.status(404).json({ error: 'Conflict not found.' });
        return;
      }

      const resolution = String(req.body?.resolution || 'kept_existing');
      if (!['kept_existing', 'adopted_new', 'merged'].includes(resolution)) {
        res.status(400).json({ error: 'Invalid conflict resolution type.' });
        return;
      }
      const notes = String(req.body?.notes || '').trim();
      const now = new Date().toISOString();

      conflict.status = resolution as typeof conflict.status;
      conflict.resolutionNotes = notes || `Resolved via ${resolution}`;
      conflict.resolvedBy = req.auth!.actorName;
      conflict.resolvedAt = now;

      if (resolution === 'adopted_new' || resolution === 'merged') {
        prd.version += 1;
        prd.agreedDecisions.push({
          id: `DEC-${String(prd.agreedDecisions.length + 1).padStart(2, '0')}`,
          decision: notes || conflict.conflictingRequirement,
          owner: req.auth!.actorName,
          agreedAt: now,
        });
        prd.versions.push({
          version: prd.version,
          updatedAt: now,
          updatedBy: req.auth!.actorName,
          summaryOfChanges: `Resolved conflict ${conflict.id} (${resolution})`,
        });
      }

      const stillBlocked = prd.conflicts.some((c) => c.status === 'unresolved');
      prd.status = stillBlocked ? 'conflict_blocked' : 'pending_approval';
      prd.updatedAt = now;

      const session = state.sessions.find((s) => s.id === prd.sessionId);
      if (session && !stillBlocked) {
        session.status = 'awaiting_approval';
      }

      store.addAudit({
        actor: req.auth!.actorName,
        role: req.auth!.role,
        action: `Resolved conflict ${conflict.id} on ${prd.id} (${resolution})`,
        entityType: 'prd',
        entityId: prd.id,
        details: conflict.resolutionNotes,
      });
      store.save();
      res.json({ prd });
    }
  );

  // Ticket ownership & validation / reopen lifecycle
  app.post(
    '/api/tickets/:id/action',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const state = store.getState();
      const ticket = state.tickets.find((t) => t.id === req.params.id);
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      const action = String(req.body?.action || '');
      const note = String(req.body?.note || '').trim();
      const rolePerms = ROLE_PROFILES[req.auth!.role].permissions;
      const now = new Date().toISOString();

      if (action === 'validate_close') {
        if (!rolePerms.includes('validate_ticket')) {
          res.status(403).json({ error: 'RBAC denied: validate_ticket permission required.' });
          return;
        }
        ticket.status = 'validated_closed';
        ticket.followUpLog.push({
          timestamp: now,
          actor: req.auth!.actorName,
          note: note || 'Validated delivered solution resolves the original problem. Closed.',
        });
      } else if (action === 'reopen') {
        if (!rolePerms.includes('reopen_ticket')) {
          res.status(403).json({ error: 'RBAC denied: reopen_ticket permission required.' });
          return;
        }
        ticket.status = 'reopened';
        ticket.reopenCount += 1;
        ticket.followUpLog.push({
          timestamp: now,
          actor: req.auth!.actorName,
          note: note || 'Reopened: delivered solution did not address the original issue.',
        });
      } else if (action === 'mark_delivered') {
        if (!rolePerms.includes('manage_ticket')) {
          res.status(403).json({ error: 'RBAC denied: manage_ticket permission required.' });
          return;
        }
        ticket.status = 'delivered_awaiting_validation';
        ticket.followUpLog.push({
          timestamp: now,
          actor: req.auth!.actorName,
          note: note || 'Marked as delivered; awaiting requester validation.',
        });
      } else if (action === 'follow_up') {
        ticket.followUpLog.push({
          timestamp: now,
          actor: req.auth!.actorName,
          note: note || 'Follow-up ping sent to stakeholders.',
        });
      } else {
        res.status(400).json({ error: 'Unsupported ticket action.' });
        return;
      }

      ticket.updatedAt = now;
      store.addAudit({
        actor: req.auth!.actorName,
        role: req.auth!.role,
        action: `Ticket ${ticket.id} action: ${action}`,
        entityType: 'ticket',
        entityId: ticket.id,
        details: note || ticket.status,
      });
      store.save();
      res.json({ ticket });
    }
  );

  // Continuous Learning: Submit Human Feedback Correction
  app.post(
    '/api/feedback',
    requireAuth,
    requirePermission('submit_feedback'),
    (req: AuthenticatedRequest, res) => {
      const originalDecision = String(req.body?.originalDecision || '').trim();
      const humanCorrection = String(req.body?.humanCorrection || '').trim();
      const ruleToApplyFuture = String(req.body?.ruleToApplyFuture || '').trim();
      const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : undefined;

      if (!originalDecision || !humanCorrection || !ruleToApplyFuture) {
        res.status(400).json({ error: 'All feedback fields are required.' });
        return;
      }

      const state = store.getState();
      const entry = {
        id: `FB-${String(state.feedbackLog.length + 1).padStart(3, '0')}`,
        sessionId,
        originalDecision,
        humanCorrection,
        ruleToApplyFuture,
        submittedBy: req.auth!.actorName,
        submittedRole: req.auth!.role,
        createdAt: new Date().toISOString(),
      };
      state.feedbackLog.unshift(entry);
      store.addAudit({
        actor: req.auth!.actorName,
        role: req.auth!.role,
        action: `Recorded human feedback rule ${entry.id}`,
        entityType: 'feedback',
        entityId: entry.id,
        details: ruleToApplyFuture,
      });
      store.save();
      res.json({ feedback: entry });
    }
  );

  // Sandbox direct actions: run tests, toggle simulated fault mode, reset sandbox
  app.post(
    '/api/sandbox/run-tests',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const suite = (String(req.body?.suite || 'all') as 'all' | 'collections' | 'dialer' | 'whatsapp');
      const state = store.getState();
      const result = runSandboxTestSuite(state.sandboxFiles, suite, state.simulatedFaultMode);
      store.addAudit({
        actor: req.auth!.actorName,
        role: req.auth!.role,
        action: `Manual sandbox test run (${suite}): ${result.passedCount}/${result.total} passed`,
        entityType: 'sandbox',
        entityId: suite,
        details: result.passed ? 'Passed' : 'Failed',
      });
      res.json({ result });
    }
  );

  app.post(
    '/api/sandbox/fault-mode',
    requireAuth,
    requirePermission('toggle_fault_mode'),
    (req: AuthenticatedRequest, res) => {
      const state = store.getState();
      state.simulatedFaultMode = Boolean(req.body?.enabled);
      store.addAudit({
        actor: req.auth!.actorName,
        role: req.auth!.role,
        action: `Simulated CI failure mode set to ${state.simulatedFaultMode}`,
        entityType: 'sandbox',
        entityId: 'fault_mode',
        details: state.simulatedFaultMode
          ? 'WhatsApp staging integration check will deliberately fail to demonstrate failure recovery.'
          : 'Normal deterministic test assertions restored.',
      });
      store.save();
      res.json({ simulatedFaultMode: state.simulatedFaultMode });
    }
  );

  app.post(
    '/api/sandbox/reset',
    requireAuth,
    requirePermission('run_sandbox_tests'),
    (req: AuthenticatedRequest, res) => {
      store.resetSandboxFiles();
      store.addAudit({
        actor: req.auth!.actorName,
        role: req.auth!.role,
        action: 'Reset sandbox files to baseline buggy state',
        entityType: 'sandbox',
        entityId: 'reset',
        details: 'Restored initial sandbox codebase.',
      });
      res.json({
        sandboxFiles: store.getState().sandboxFiles,
        simulatedFaultMode: store.getState().simulatedFaultMode,
      });
    }
  );

  // Run Live AI Evaluation Suite
  app.post('/api/evals/run', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const report = await runEvaluationSuite();
      res.json({ report });
    } catch (err) {
      console.error('Evaluation run failed:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to run evaluation suite.',
      });
    }
  });

  // Reset entire workspace (Admin only)
  app.post(
    '/api/workspace/reset',
    requireAuth,
    requirePermission('reset_workspace'),
    (_req: AuthenticatedRequest, res) => {
      const fresh = store.resetAll();
      res.json({ ok: true, state: fresh });
    }
  );

  // Downloadable source code & assignment deliverables ZIP
  app.get('/api/export/zip', requireAuth, async (_req: AuthenticatedRequest, res) => {
    try {
      const rootDir = path.resolve(process.cwd());
      const zip = new JSZip();

      const allowedRootFiles = [
        'package.json',
        'tsconfig.json',
        'vite.config.ts',
        'index.html',
        'metadata.json',
        '.env.example',
        '.gitignore',
        'README.md',
        'server.ts',
      ];

      for (const rel of allowedRootFiles) {
        const full = path.resolve(rootDir, rel);
        if (full.startsWith(rootDir + path.sep) && fs.existsSync(full) && fs.statSync(full).isFile()) {
          zip.file(rel, fs.readFileSync(full));
        }
      }

      const addDirSafe = (relDir: string) => {
        const fullDir = path.resolve(rootDir, relDir);
        if (!fullDir.startsWith(rootDir + path.sep) || !fs.existsSync(fullDir)) return;
        for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
          const entryRel = path.join(relDir, entry.name);
          const entryFull = path.resolve(rootDir, entryRel);
          if (!entryFull.startsWith(rootDir + path.sep)) continue;
          if (entry.isDirectory()) {
            addDirSafe(entryRel);
          } else if (entry.isFile()) {
            zip.file(entryRel.replace(/\\/g, '/'), fs.readFileSync(entryFull));
          }
        }
      };

      addDirSafe('src');
      addDirSafe('server');
      addDirSafe('docs');

      const state = store.getState();
      if (state.evalRuns.length > 0) {
        zip.file('exports/latest-eval-report.json', JSON.stringify(state.evalRuns[0], null, 2));
      }
      zip.file(
        'exports/workspace-audit-snapshot.json',
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            prds: state.prds,
            pullRequests: state.pullRequests,
            tickets: state.tickets,
            feedbackLog: state.feedbackLog,
            auditLog: state.auditLog,
          },
          null,
          2
        )
      );

      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="opsforge-platform.zip"');
      res.send(buffer);
    } catch (err) {
      console.error('Failed to build ZIP export:', err);
      res.status(500).json({ error: 'Failed to generate downloadable ZIP archive.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(3000, '0.0.0.0', () => {
    console.log('OpsForge server running on http://localhost:3000');
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});

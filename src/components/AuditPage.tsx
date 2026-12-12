import type { AuditEvent } from '../types';

interface AuditPageProps {
  auditLog: AuditEvent[];
}

export function AuditPage({ auditLog }: AuditPageProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">
          Audit Trail & Architecture Log
        </h1>
        <p className="text-sm text-blue-200 mt-0.5">
          Chronological record of autonomous tool decisions, human approvals, and architectural trade-offs.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-[#0D2042] border border-blue-800/80 rounded-lg p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">
            Immutable Decision & Action Audit Trail
          </h2>
          <div className="divide-y divide-blue-800/70 max-h-[560px] overflow-y-auto">
            {auditLog.map((ev) => (
              <div key={ev.id} className="py-2.5 text-xs space-y-1">
                <div className="flex items-center justify-between text-blue-300">
                  <div>
                    <span className="font-mono font-semibold text-sky-300 mr-2">{ev.id}</span>
                    <span className="font-medium text-white">{ev.actor}</span>{' '}
                    <span>({ev.role})</span>
                  </div>
                  <span className="font-mono tabular-nums">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <div className="font-medium text-blue-100">{ev.action}</div>
                {ev.details && <div className="text-blue-200">{ev.details}</div>}
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#0D2042] border border-blue-800/80 rounded-lg p-5 space-y-4 text-xs leading-relaxed text-blue-100">
          <h2 className="text-base font-semibold text-white">
            Architecture, Decision Log & Known Limitations
          </h2>
          <div>
            <h3 className="font-semibold text-sky-300">1. Dynamic Tool Loop vs. Hardcoded Trees</h3>
            <p className="mt-1">
              OpsForge uses Gemini 4 Hydrogen function calling in an iterative 8-step loop rather than a static questionnaire. Tool declarations cover KB/org-rule search, DB querying, log inspection, TypeScript sandbox testing, PRD conflict flagging, PR creation, and escalation.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-sky-300">2. Real In-Process TypeScript Sandbox</h3>
            <p className="mt-1">
              Proposed code patches are transpiled with esbuild and executed in an isolated Node VM against deterministic assertions. Rejected alternative: spawning shell test processes per tool call.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-sky-300">3. Human-in-the-Loop & RBAC Safety</h3>
            <p className="mt-1">
              The AI cannot merge code to the sandbox or overwrite locked PRD decisions. Merges require Senior Engineer/Admin role; PRD approvals and conflict resolutions require Product Manager/Admin role; closure validation requires Requester/Admin role.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-sky-300">4. Known Limitations</h3>
            <ul className="list-disc pl-4 mt-1 space-y-1 text-blue-200">
              <li>State persists to local atomic JSON storage rather than an external multi-region database.</li>
              <li>Sandbox VM supports pure TypeScript service logic without external network or database drivers.</li>
              <li>Automated evaluations verify behavioral and grounding criteria; prose nuance remains human-reviewed.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Play, CheckCircle2, XCircle } from 'lucide-react';
import type { EvalRunReport } from '../types';

interface EvaluationsPageProps {
  evalRuns: EvalRunReport[];
  onRunEvals: () => Promise<void>;
}

export function EvaluationsPage({ evalRuns, onRunEvals }: EvaluationsPageProps) {
  const [runningEvals, setRunningEvals] = useState(false);

  const handleRunEvals = async () => {
    setRunningEvals(true);
    try {
      await onRunEvals();
    } finally {
      setRunningEvals(false);
    }
  };

  const latestEval = evalRuns[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">
            AI Evaluation Harness
          </h1>
          <p className="text-sm text-blue-200 mt-0.5">
            Live end-to-end evaluation across the 5 mandatory scenarios measuring classification accuracy, grounding, conflict safety, latency, and cost.
          </p>
        </div>

        <button
          type="button"
          disabled={runningEvals}
          onClick={handleRunEvals}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md disabled:opacity-50 whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{runningEvals ? 'Evaluating 5 Scenarios...' : 'Run Evaluation Suite'}</span>
        </button>
      </div>

      {!latestEval ? (
        <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-10 text-center text-xs text-blue-200">
          No evaluation runs executed yet. Click "Run Evaluation Suite" to benchmark the live agent across all 5 scenarios.
        </div>
      ) : (
        <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-blue-800/70">
            <div>
              <div className="text-xs text-blue-300">Pass Rate</div>
              <div className="text-2xl font-semibold text-white font-mono tabular-nums mt-0.5">
                {latestEval.passedCases}/{latestEval.totalCases}
              </div>
            </div>
            <div>
              <div className="text-xs text-blue-300">Overall Rubric Score</div>
              <div className="text-2xl font-semibold text-white font-mono tabular-nums mt-0.5">
                {latestEval.overallScorePct}%
              </div>
            </div>
            <div>
              <div className="text-xs text-blue-300">Total Latency</div>
              <div className="text-2xl font-semibold text-white font-mono tabular-nums mt-0.5">
                {(latestEval.totalLatencyMs / 1000).toFixed(1)}s
              </div>
            </div>
            <div>
              <div className="text-xs text-blue-300">Estimated Total Cost</div>
              <div className="text-2xl font-semibold text-white font-mono tabular-nums mt-0.5">
                ${latestEval.totalCostUsd.toFixed(5)}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {latestEval.results.map((res) => (
              <div key={res.caseId} className="border border-blue-800 bg-[#0A1B3B] rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-sky-300 mr-2">
                      {res.caseId}
                    </span>
                    <span className="text-sm font-semibold text-white">{res.title}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                    <span className={res.passed ? 'text-emerald-300 font-semibold' : 'text-red-300 font-semibold'}>
                      {res.passed ? 'PASS' : 'FAIL'} ({res.score}%)
                    </span>
                    <span className="text-blue-300">{res.latencyMs}ms</span>
                    <span className="text-blue-300">{res.tokens} tok</span>
                  </div>
                </div>

                <div className="text-xs text-blue-200">
                  Prompt: "{res.prompt}" · Classified:{' '}
                  <span className="font-mono text-white">{res.classificationActual}</span> · Tools:{' '}
                  <span className="font-mono text-sky-200">{res.toolsInvoked.join(', ') || 'none'}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {res.criteria.map((c, idx) => (
                    <div
                      key={idx}
                      className="text-xs flex items-start gap-2 bg-[#081630] border border-blue-800 rounded p-2.5"
                    >
                      {c.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 mt-0.5 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-300 mt-0.5 shrink-0" />
                      )}
                      <div>
                        <div className="font-medium text-white">{c.criterion}</div>
                        <div className="text-blue-200 mt-0.5">{c.notes}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { Play, RotateCcw, CheckCircle2, XCircle, ShieldAlert } from 'lucide-react';
import type { RoleProfile, TestSuiteRunResult } from '../types';

interface SandboxPageProps {
  sandboxFiles: Record<
    string,
    { path: string; language: string; description: string; content: string }
  >;
  sandboxDb: Record<string, Array<Record<string, unknown>>>;
  sandboxLogs: Record<
    string,
    Array<{ timestamp: string; level: string; service: string; message: string }>
  >;
  simulatedFaultMode: boolean;
  profile: RoleProfile;
  onRunTests: (suite: 'all' | 'collections' | 'dialer' | 'whatsapp') => Promise<TestSuiteRunResult>;
  onToggleFaultMode: (enabled: boolean) => Promise<void>;
  onResetSandbox: () => Promise<void>;
}

export function SandboxPage({
  sandboxFiles,
  sandboxDb,
  sandboxLogs,
  simulatedFaultMode,
  profile,
  onRunTests,
  onToggleFaultMode,
  onResetSandbox,
}: SandboxPageProps) {
  const fileNames = Object.keys(sandboxFiles);
  const [selectedFile, setSelectedFile] = useState<string>(fileNames[0] || '');
  const [selectedDb, setSelectedDb] = useState<string>('transactions');
  const [lastTestRun, setLastTestRun] = useState<TestSuiteRunResult | null>(null);
  const [runningTests, setRunningTests] = useState(false);

  const canModifySandbox = profile.permissions.includes('run_sandbox_tests');

  const handleRunTests = async () => {
    setRunningTests(true);
    try {
      const res = await onRunTests('all');
      setLastTestRun(res);
    } finally {
      setRunningTests(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">
            Live Sandbox Environment & Tests
          </h1>
          <p className="text-sm text-blue-200 mt-0.5">
            Browse the sandbox codebase, inspect database records and service logs, and execute deterministic unit tests.
          </p>
        </div>
      </div>

      <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <button
            type="button"
            disabled={runningTests}
            onClick={handleRunTests}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-md disabled:opacity-50 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{runningTests ? 'Running Suite...' : 'Run Sandbox Test Suite'}</span>
          </button>

          <label className="inline-flex items-center gap-2 text-blue-100 cursor-pointer">
            <input
              type="checkbox"
              checked={simulatedFaultMode}
              disabled={!canModifySandbox}
              onChange={(e) => onToggleFaultMode(e.target.checked)}
              className="rounded border-blue-600 bg-[#081630] text-blue-500"
            />
            <span className="inline-flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-300" />
              <span>Simulate CI Regression Failure (Scenario 5)</span>
            </span>
          </label>
        </div>

        <button
          type="button"
          disabled={!canModifySandbox}
          onClick={onResetSandbox}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#102652] border border-blue-700 text-blue-100 hover:bg-blue-800 rounded-md disabled:opacity-40 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Sandbox to Baseline</span>
        </button>
      </div>

      {lastTestRun && (
        <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg overflow-hidden">
          <div className="px-4 py-3 bg-[#102652] border-b border-blue-800 flex items-center justify-between text-xs">
            <span className="font-semibold text-white">
              Test Execution Result · {lastTestRun.passed ? 'ALL PASSED' : 'FAILURES DETECTED'}
            </span>
            <span className="font-mono tabular-nums text-sky-300">
              {lastTestRun.passedCount}/{lastTestRun.total} passed · Patched: {lastTestRun.againstPatch ? 'Yes' : 'Baseline'}
            </span>
          </div>
          <div className="divide-y divide-blue-800/70">
            {lastTestRun.results.map((r, i) => (
              <div key={i} className="px-4 py-2.5 text-xs flex items-start justify-between gap-4">
                <div className="flex items-start gap-2">
                  {r.passed ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-red-300 mt-0.5 shrink-0" />
                  )}
                  <div>
                    <span className="font-mono text-blue-300">{r.suite}</span>{' '}
                    <span className="text-white">{r.name}</span>
                    {r.error && (
                      <p className="mt-1 font-mono text-[11px] text-red-300">{r.error}</p>
                    )}
                  </div>
                </div>
                <span className="font-mono text-blue-300 tabular-nums shrink-0">{r.durationMs}ms</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-[#0D2042] border border-blue-800/80 rounded-lg p-4 space-y-2">
          <h2 className="text-sm font-semibold text-white mb-2">Sandbox Service Modules</h2>
          {fileNames.map((fp) => (
            <button
              key={fp}
              type="button"
              onClick={() => setSelectedFile(fp)}
              className={`w-full text-left p-2.5 rounded-md border text-xs transition-colors ${
                selectedFile === fp
                  ? 'border-blue-500 bg-[#122B59] text-white'
                  : 'border-blue-800/80 bg-[#0A1B3B] hover:bg-[#102652] text-blue-100'
              }`}
            >
              <div className="font-mono font-medium">{fp}</div>
              <div className="text-[11px] text-blue-300 mt-0.5">
                {sandboxFiles[fp].description}
              </div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-8 bg-[#0D2042] border border-blue-800/80 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-blue-300 pb-2 mb-3 border-b border-blue-800/70">
            <span className="font-mono font-semibold text-sky-300">{selectedFile}</span>
            <span>Live Sandbox Source</span>
          </div>
          <pre className="font-mono text-[11px] leading-relaxed bg-[#081630] border border-blue-800 rounded p-3 overflow-x-auto max-h-96 text-blue-100">
            {sandboxFiles[selectedFile]?.content}
          </pre>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Sandbox Database Records</h3>
            <select
              value={selectedDb}
              onChange={(e) => setSelectedDb(e.target.value)}
              className="text-xs border border-blue-700 rounded px-2 py-1 bg-[#081630] text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
            >
              {Object.keys(sandboxDb).map((tbl) => (
                <option key={tbl} value={tbl}>
                  {tbl}
                </option>
              ))}
            </select>
          </div>
          <pre className="font-mono text-[11px] bg-[#081630] border border-blue-800 rounded p-3 overflow-x-auto max-h-64 text-blue-100">
            {JSON.stringify(sandboxDb[selectedDb] || [], null, 2)}
          </pre>
        </div>

        <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-white">Application Service Logs</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {Object.values(sandboxLogs)
              .flat()
              .map((log, i) => (
                <div key={i} className="text-xs border border-blue-800 rounded p-2.5 bg-[#081630]">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span
                      className={
                        log.level === 'ERROR'
                          ? 'text-red-300 font-semibold'
                          : log.level === 'WARN'
                            ? 'text-amber-300 font-semibold'
                            : 'text-sky-300'
                      }
                    >
                      {log.level} · {log.service}
                    </span>
                    <span className="text-blue-300 tabular-nums">{log.timestamp}</span>
                  </div>
                  <p className="text-blue-100 mt-1">{log.message}</p>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}

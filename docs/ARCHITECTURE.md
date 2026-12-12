# Architecture & Design Documentation

## System Overview

OpsForge separates reasoning, sandbox execution, governance, and UI into four clean layers:

1. **React + TypeScript Workspace (`src/`)**:
   - **Agent Desk**: Multi-turn natural language desk with collapsible tool-execution traces, stakeholder simulation, classification revision tracking, and per-turn token/latency/cost telemetry.
   - **Tickets & PRs**: Human-in-the-loop Pull Request diff + sandbox test review, plus ticket ownership tracking with requester validation and reopening.
   - **PRDs & Knowledge**: Evolving PRD manager with locked agreed decisions, stakeholder conflict resolution controls, organisational knowledge base, and continuous learning feedback rules.
   - **Sandbox & Evals**: Live sandbox code/DB/log explorer, deterministic unit test runner, live 5-scenario Gemini evaluation harness, and audit trail.

2. **Express API & RBAC Layer (`server.ts`, `server/auth.ts`)**:
   - Issues HMAC-SHA256 signed Bearer session tokens held in React memory.
   - Enforces server-side RBAC across 4 roles (`ops_requester`, `product_manager`, `senior_engineer`, `admin`).

3. **Autonomous Gemini Tool-Calling Engine (`server/agent.ts`)**:
   - Uses `@google/genai` (`gemini-4-hydrogen`, `ThinkingLevel.MEDIUM`) with 11 `FunctionDeclaration` tools in an iterative 8-step loop.
   - Injects human feedback rules from `feedbackLog` dynamically into the system instruction so corrections affect future decisions.

4. **Executable TypeScript Sandbox & Persistent Store (`server/sandbox.ts`, `server/store.ts`)**:
   - Transpiles sandbox modules via `esbuild` and runs deterministic unit tests inside Node `vm.runInNewContext`.
   - Persists sessions, PRDs, PRs, tickets, KB, feedback, eval reports, and audit events atomically to `data/platform-state.json`.

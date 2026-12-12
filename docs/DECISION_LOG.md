# Engineering Decision Log

## 1. Dynamic Function-Calling Loop vs. Hardcoded State Machine
- **Considered**: Fixed decision-tree workflow routing by keyword/regex classifier.
- **Rejected**: Hardcoded workflows fail on unseen problem statements, ambiguous requirements, and mid-conversation classification revisions (e.g., 7 PM rule initially framed as a bug).
- **Implemented**: Iterative Gemini 4 Hydrogen tool-calling loop where the model decides which logs, DB tables, source files, or KB rules to inspect before classifying or acting.

## 2. In-Process TypeScript Sandbox VM (`esbuild` + `node:vm`) vs. Shell `npm test`
- **Considered**: Writing patches to disk and spawning child `npm test` processes.
- **Rejected**: Spawning shell processes per tool iteration adds multi-second latency, risks filesystem race conditions during concurrent sessions, and weakens isolation.
- **Implemented**: In-memory `esbuild.transformSync` + `node:vm` execution with a 500ms timeout against deterministic test suites, enabling safe pre-PR patch validation in milliseconds.

## 3. Conflict-Guarded PRDs with Locked Decisions
- **Considered**: Allowing `upsert_prd` to overwrite PRD fields directly.
- **Rejected**: Silently overwrites previously agreed compliance/product decisions when a second stakeholder introduces contradictory requirements.
- **Implemented**: Separate `agreedDecisions` lock list + mandatory `flag_prd_conflict` tool that puts the PRD into `conflict_blocked` until a Product Manager explicitly resolves it.

## 4. Atomic Server-Side JSON Persistence vs. External DB Setup
- **Considered**: Requiring external database provisioning before running sandbox tools.
- **Rejected**: Would block zero-setup demonstration and server-side tool mutations in single-container deployments.
- **Implemented**: Atomic temp-file rename persistence (`data/platform-state.json`) cleanly isolated behind `PlatformStore`, ready to swap for PostgreSQL/Firestore in multi-instance production.

# Known Limitations & Unresolved Problems

1. **Single-Node Persistence**: Workflow state persists to `data/platform-state.json` using atomic renames. Multi-replica horizontal scaling would require migrating `PlatformStore` to PostgreSQL or Firestore.
2. **Sandbox VM Scope**: The `node:vm` TypeScript runner executes pure business logic modules (`collectionsService.ts`, `dialerCompliance.ts`, `whatsappDispatcher.ts`, `agentAssistConfig.ts`) without external network calls or real database drivers.
3. **In-Memory Session Tokens**: Workspace role tokens are held in client React memory for session security and reset on full page reload (defaulting back to `ops_requester` until switched).
4. **Evaluation Grading Scope**: The automated 5-scenario evaluation suite verifies tool grounding, classification accuracy, conflict safety, and escalation behavior deterministically; prose clarity and nuance still require human review.
5. **External Integrations**: Sandbox logs and DB tables represent realistic collections/dialer/WhatsApp telemetry rather than live production webhooks or GitHub OAuth PRs.

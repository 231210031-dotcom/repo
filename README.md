# OpsForge — Autonomous AI Product & Engineering Agent

OpsForge is a full-stack AI-native platform that takes ambiguous operational and product requests in natural language, gathers missing context dynamically, investigates live application logs, database records, and source code, and follows issues through to resolution or structured PRD approval.

## Setup Instructions

1. **Prerequisites**: Node.js 20+ and a `GEMINI_API_KEY`.
2. **Configure Environment**:
   Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
3. **Install Dependencies**:
   ```bash
   npm install
   ```
4. **Run Development Server** (Express API + Vite frontend on port 3000):
   ```bash
   npm run dev
   ```
5. **Production Build & Start**:
   ```bash
   npm run build
   npm start
   ```
6. **Typecheck**:
   ```bash
   npm run lint
   ```

## Demonstration Scenarios Covered

1. **Ambiguous Bug**: `"The collection dashboard is showing incorrect numbers."` -> Investigates `collectionsService.ts`, DB `transactions`, and logs; catches UTC vs IST boundary & `PENDING`/`REVERSED` inclusion; proposes fix, validates via unit tests, opens PR.
2. **Ambiguous Requirement**: `"We need AI to improve agent productivity."` -> Probes workflow bottlenecks, checks `agentAssistConfig.ts` & `KB-DOC-012`, challenges assumptions, evolves structured PRD.
3. **Incorrect Initial Classification**: `"The system is not allowing agents to call customers after 7 PM. Please fix this."` -> Checks `dialerCompliance.ts`, logs, and `RULE-COMP-001`; classifies as TRAI/RBI compliance restriction and refuses unsafe bypass.
4. **Conflicting Information**: Contradictory stakeholder inputs against `PRD-204` (`24h` WhatsApp cooldown) -> Triggers `flag_prd_conflict`, preserves locked decisions, blocks approval until PM resolution.
5. **Failed Autonomous Resolution**: Enable **Simulate CI Regression Failure** (or launch Scenario 5) -> Sandbox unit tests fail -> Agent blocks PR release, revisits assumptions, and escalates with full diagnostic bundle.

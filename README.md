# Payload AI Assistant

A working CRM prototype with an AI assistant embedded throughout Payload's admin. Find contacts, inspect event registrations, prepare events and tasks, and generate deterministic KPI reports using natural language.

## Run locally

Requirements: Node.js 24 LTS, pnpm 11+, Docker Desktop with the Linux engine, and an Ollama Cloud API key.

```powershell
cd C:\Users\samyh\Projects\payload-ai-copilot
pnpm install
# On a fresh checkout only: copy .env.example to .env and fill in the secrets.
docker compose up -d
pnpm seed
pnpm dev
```

Open **http://localhost:3000/admin**. Log in with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` from the local `.env`. The supplied workspace has a generated admin password and is already seeded. Do not overwrite its `.env`.

PostgreSQL runs in Docker; Next.js/Payload runs directly on the host. The database is bound to **127.0.0.1:5433** because port 5432 was already occupied. Data persists in the `payload_ai_data` Docker volume. To stop only this database, run `docker compose stop`.

## Environment

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | Local PostgreSQL connection, using port 5433 |
| PAYLOAD_SECRET | Random server secret of at least 32 characters |
| OLLAMA_API_KEY | Server-only Ollama Cloud key |
| OLLAMA_BASE_URL | Defaults to https://ollama.com/api |
| OLLAMA_MODEL | gpt-oss:120b; selected after the smaller 20b model inconsistently requested optional fields |
| SEED_ADMIN_EMAIL | Demo admin login |
| SEED_ADMIN_PASSWORD | At least 12 characters; generated in this workspace |

`.env` is ignored by Git. Keys are never sent to the browser. Restart the development server after changing environment variables.

## Try it

Open **Ask Assistant** in the bottom-right corner.

- “Find Anna Müller.”
- “Find contacts from Acme.”
- “Show organizations without a contact person.”
- “How many people registered this month?”
- Open an event, then ask “How many people registered for this event?”
- “Create an event tomorrow at 18:00 called AI Workshop.”
- “Create a follow-up task for Anna Müller next Friday.”
- “Generate a KPI report for this month compared with last month.”

Creation returns a review card. Only the **Create event** or **Create task** button executes the mutation. Cancel revokes the proposal. Missing required details and ambiguous times prompt clarification. Optional details can be left out.

The context chip follows the current collection/record and can be removed. Conversations survive panel closing and client navigation, but not a full page reload. Use the plus button to start a new conversation.

## Architecture

```text
Payload admin provider / native-themed drawer
    → authenticated Next.js API, streamed status and result cards
    → AI Assistant Global (general, provider, collection/field access)
    → normalized schema registry from Payload config
    → provider-independent AI orchestration
    → Ollama Cloud tool selection
    → Zod-validated, permission-aware tools
    → Payload Local API
    → PostgreSQL

Create tool → private pending proposal
UI confirmation → owner + nonce + expiry + permission checks
    → database transaction → CRM create + proposal completion
```

- `src/collections/`: CRM and demo collections plus private assistant action metadata.
- `src/ai/providers/`: provider interface and Ollama adapter.
- `src/ai/schema/registry.ts`: sanitized collection discovery, field visibility, and AI capability registry.
- `src/ai/settings.ts`, `src/globals/AISettings.ts`: runtime settings and the admin-only Plugins → AI Assistant Global.
- `src/ai/prompts/system.ts`: clock/timezone/context-aware system prompt.
- `src/ai/tools/`: typed tool schemas, read services, and write proposal tools.
- `src/ai/actions.ts`: confirmation boundary and atomic write execution.
- `src/lib/analytics.ts`: deterministic statistics and comparisons.
- `src/components/ai/`: global panel, result cards, reports, and confirmations.
- `src/seed/`: repeatable non-destructive demo seeding.
- `tests/`, `scripts/integration.ts`: regression, database, live-provider, and browser checks.

Payload 3.90.2 and Next.js 16.3.6 were checked against the published peer dependencies before installation. Exact resolved dependencies are captured in `pnpm-lock.yaml`. The Payload import map is generated using `pnpm generate:importmap`; collection types use `pnpm generate:types`.

## Available tools

| Tool | Behavior |
| --- | --- |
| search_contacts | Name/email/organization/status lookup; 20 clickable matches plus total |
| search_organizations | Organization lookup; includes withoutContacts filter |
| search_events | Title/date/status lookup |
| get_event | Event details and lifetime registration statistics |
| registration_statistics | Deterministic statistics by registration date |
| generate_kpi_report | Event-cohort metrics with optional comparison period |
| create_event | Stores a proposal; no CRM mutation |
| create_task | Stores a proposal; no CRM mutation |
| list_collections | Lists the normalized collections and operations available to the AI |
| search_collection | Searches any discovered, AI-enabled collection using visible fields |
| get_record | Reads a current or explicit record from any discovered collection |
| create_record / update_record | Generic validated proposals; write only after UI confirmation |

Read tools execute immediately. There is no model-accessible confirmation tool, arbitrary SQL executor, or unrestricted query tool.

## Data and metric definitions

Seed: 10 organizations, 30 contacts, 10 events, 80 registrations, 20 tasks, and one admin. Dates span the previous, current, and next month relative to seeding. Two organizations have no contacts. All contact and organization data is fictional.

The seed skips CRM population when organizations already exist and never deletes existing records. It does not reset an existing admin password. Schema synchronization is enabled for local development; production schema changes should use reviewed Payload migrations.

All date ranges are **inclusive start, exclusive end**. Tools require explicit ISO timestamps with timezone offsets. The model receives the current clock and browser timezone; ambiguous natural language should be clarified before execution.

- Registration statistics filter `registrationDate`.
- KPI reports select events by `startDate` and include all registrations belonging to those events.
- Confirmed = the current `confirmed` status, not historical confirmations.
- Attendance rate = attended / (attended + no-shows).
- Average attendance rate = mean of event attendance rates with an observed attendance/no-show outcome.
- Capacity utilization = non-cancelled registrations for events with a defined positive capacity / those events' total capacity.
- Average registrations/event includes cancellations, matching the total registration count.
- Missing denominators return null and display a dash.
- Zero comparison baselines return no relative percentage; absolute changes remain available.
- Absolute changes in rate metrics are percentage points.
- Cancelled events remain in the event cohort; this is explicitly an all-status report.

The model explains these computed values; it never supplies the calculations.

## Security model

Authenticated users can read permitted Payload data. Admins and managers can create/update demo records. Only admins delete records, manage users' roles, or manage Plugins → AI Assistant settings; a user may edit their own profile but cannot elevate their role.

AI access is always an additional restriction: the collection operation must be enabled in AI Assistant settings and Payload must independently authorize the authenticated user with `overrideAccess: false`. The registry exposes only normalized fields, strips hidden and sensitive-looking fields, and applies an optional administrator allowlist. Provider credentials are write-only in Admin/API responses and are never returned by `/api/ai/settings`.

Every business Local API call supplies the authenticated user with `overrideAccess: false`. Narrow access overrides exist only for private proposal metadata and the explicitly privileged local seed/test scripts. The private collection is inaccessible through normal REST/GraphQL operations.

Proposals contain immutable validated arguments, a random nonce, owner, and 15-minute expiry. The confirmation endpoint accepts only the proposal ID, nonce, and decision; it never accepts replacement arguments. Permissions are checked again at confirmation. CRM creation and proposal completion share a database transaction. A unique action ID prevents duplicate CRM writes; a per-process lock serializes confirmation/cancellation for the single-host prototype. Replays of a completed confirmation return the original result.

AI endpoints require same-origin requests and Payload authentication, validate request bodies, cap conversation size, limit per-user request rates, cap tool loops, and apply provider timeouts. Untrusted CRM text is identified as data in the system prompt. Schema validation and the write boundary remain enforced regardless of model output.

Development logs record request metadata, redacted tool arguments/results, and timings. Passwords, API keys, and authentication tokens are excluded. No email adapter is configured: this demo does not send mail.

## Verification commands

```powershell
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build
# With pnpm dev running in another terminal:
pnpm exec playwright install chromium
pnpm test:e2e
```

- Unit tests: strict dates, period boundaries, exact KPIs, invalid tool input, pre-confirmation isolation, owner/nonce checks, expiry, cancellation, changed permissions, transaction rollback, and concurrent replay protection.
- Integration: real PostgreSQL searches, context, statistics, KPI comparisons, event/task proposals and confirmed writes; live Ollama search/context/statistics/report/event creation when a key is set.
- Browser: real login, live search, current-event context, rich report, proposal before mutation, confirmed persistence, navigation to the saved record, unauthenticated and cross-origin rejection.
- Browser screenshots are written to ignored `artifacts/`; traces and failures to ignored test output directories.
- Test-created CRM records are removed after successful verification. Private test proposals can remain as workflow audit metadata.
- No lint command is configured; strict TypeScript, tests, and production compilation are the current code checks.

## Prototype limits and roadmap

This is a local single-server demonstration, not a multi-tenant production deployment. Chat history and rate limits are process/client-local. Reports refuse cohorts larger than 10,000 records rather than silently truncating them. Read queries return 20 matches. A multi-instance deployment needs shared rate limiting and database row locking for cancellation/confirmation serialization.

Natural-language interpretation still depends on the model, including date and intent selection; review the explicit dates on confirmation cards. Ollama quota, latency, and availability depend on the account. Long chats must be reset after the bounded history limit. Seeding interrupted midway is not automatically repaired. Email delivery, billing, tenancy, PDF export, RAG, voice, and production deployment are intentionally excluded.

Next steps: extract the provider/tool engine into a Payload plugin, durable conversations, shared coordination, reviewed migrations, configurable field-level tool exposure, and additional AI providers.

References: [Payload installation](https://payloadcms.com/docs/getting-started/installation), [Payload custom components](https://payloadcms.com/docs/custom-components/root-components), [Ollama Cloud](https://docs.ollama.com/cloud).

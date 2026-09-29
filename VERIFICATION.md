# Verification — 29 September 2026

Story: an authenticated Payload user asks the AI Assistant to find data, explain deterministic reports, and create an event only after reviewing and confirming the proposed write.

| Boundary | Result | Evidence |
| --- | --- | --- |
| PostgreSQL | PASS | Docker Compose health check healthy; localhost:5433 |
| TypeScript | PASS | `pnpm typecheck` |
| Production build | PASS | `pnpm build`; all routes compiled and generated |
| Unit tests | PASS | 16 tests covering dates, KPIs, schemas, discovery, field filtering, RBAC arguments, and confirmation safety |
| Payload Local API | PASS | Real PostgreSQL CRM search, generic Products discovery/query, relationships, context, statistics, KPI comparisons |
| Write safety | PASS | Proposal did not change event count; confirm created exactly one record; replay returned same result |
| Task creation | PASS | Confirmed task with linked contact, persisted and cleaned up |
| Ollama | PASS | gpt-oss:120b returned live search, event, statistics, KPI and proposal tool results |
| Browser to API to database | PASS | Login, live proposal, count unchanged before confirmation, saved event after confirmation, navigation to saved record |
| Conversation/context | PASS | Required-title clarification, follow-up title retained, current-event context resolved, ambiguous AM/PM deferred |
| Cancellation | PASS | Cancelled proposal created no event |
| Endpoint security | PASS | Unauthenticated request 401; foreign Origin 403 |
| Settings access | PASS | Admin sees Plugins → AI Assistant; normal user is denied in both navigation and Global API |
| Native theme | PASS | Assistant font equals Payload body font; background changes through Payload light/dark theme tokens |
| Generic context | PASS | Discovered Product link navigates to its record and produces the current-record context chip |
| Responsive interface | PASS | 390px viewport, drawer fits; screenshot captured |
| Browser suite | PASS | 4 tests, final run 25.2 seconds; no page errors in primary flow |
| Dependency peers | PASS | No peer dependency issues |

The smaller gpt-oss:20b model occasionally requested optional organization data instead of creating a proposal. The final configuration uses the available gpt-oss:120b model, which passed the live integration and final browser suite.

Browser artifacts include welcome, search, KPI, proposal, saved-event, mobile, and dark-theme captures. Artifacts are local and Git-ignored.

Verification-created CRM events/tasks were deleted after testing. The 10 organizations, 30 contacts, 10 events, 80 registrations and 20 seeded tasks remain.

Limitations: single-process coordination/rate limiting, non-persistent chat history, bounded report sizes, and model-dependent language interpretation. See README for definitions and production-hardening needs. No lint command is configured.

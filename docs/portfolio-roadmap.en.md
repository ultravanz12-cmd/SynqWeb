# Portfolio Automation: Roadmap and Implementation Plan

> - **Status:** Plan only. No code has been changed yet.
> - **Deadline:** The whole implementation is finished and live by **January 5, 2027**.
> - **Tracker:** [Portfolio Automation: Roadmap and Implementation Plan](https://claude.ai/artifact/Cdv4fWJXHjzWpUFN38kGJX#0fcd6753-ac66) (Claude Doc, English tab). Task status is updated there, and this file is a copy of the same plan.
> - **Details and mockups:** [SynqWeb portfolio flow](https://claude.ai/artifact/PSxXtMQTHgKuC3AZHf8dBQ)
> - **Team:** 9 developers. Dev 1 to Dev 9 are placeholders; replace them with names before Phase 0.
> - **Tagalog version:** [portfolio-roadmap.md](portfolio-roadmap.md)

## Contents

1. [Goal](#1-goal)
2. [Decisions and open questions](#2-decisions-and-open-questions)
3. [Team split](#3-team-split)
4. [Timeline](#4-timeline)
5. [Tasks by phase](#5-tasks-by-phase)
6. [Dependencies and critical path](#6-dependencies-and-critical-path)
7. [Workload per developer](#7-workload-per-developer)
8. [Way of working](#8-way-of-working)
9. [Definition of Done](#9-definition-of-done)
10. [Risks](#10-risks)
11. [Rollout and rollback](#11-rollout-and-rollback)
12. [Out of scope for this roadmap](#12-out-of-scope-for-this-roadmap)

---

## 1. Goal

Today, the Admin adds every item to the Team Portfolio by hand. The Developer Portfolio pulls from tickets separately, and there is no way to assign a developer to a project.

After this roadmap:

- Every **closed** ticket and **completed** project enters the Team Portfolio automatically.
- Each developer gets their own **My Portfolio**, with pins and CSV export.
- Each project has a **project team**, and the project shows in its members' portfolios.
- Every item carries **proof**: who verified it, whether it met the SLA, whether it was reopened, and whether the problem came back.
- In the last phase, items get **Before / After** evidence: a screenshot and a PR link.

No new dependencies or services. Still Express and PostgreSQL.

---

## 2. Decisions and open questions

Eight decisions are made, and six more must be closed before Phase 1 starts.

### Decided

| Decided | Detail |
| --- | --- |
| Deadline | The whole implementation is finished and live by Jan 5, 2027. |
| Verified right away | Auto items go straight to `verified`. There is no draft or review step; the Admin can archive them. |
| Trigger | The ticket's `closed` status (End User confirm or Admin close). Not `resolved`, because a resolved ticket can still be reopened. |
| Credit | The developer of the **last `resolved` event** in the ticket's history, not the current assignee. |
| Confidence tier | `verified_by`: `enduser`, `admin` or `manual` |
| No FK on new links | `writeWorkspaceStore` deletes and rewrites the whole workspace, so links are checked in code. |
| Deferred | GitHub webhook (a Postgres job table, not BullMQ) and AI summaries |
| Out of scope | Draft gate, release clustering, a separate multi-lens feature, Redis and BullMQ |

### Open decisions, to close before Phase 1

| # | Question | Proposal | Decides |
| --- | --- | --- | --- |
| D1 | How does a project member with no closed ticket in that project show in the portfolio? | "Team member", at a lower tier | Product owner |
| D2 | What is the maximum number of pins? | 6 | Product owner |
| D3 | Should Mobile and Infrastructure be added to the portfolio categories? | Yes, to match developer specialties | Dev 1 |
| D4 | Feature flag name | `PORTFOLIO_AUTOMATION_ENABLED`, off by default | Dev 1 |
| D5 | Test runner | `node:test`, built into Node 24, so no new dependency | Dev 1 and Dev 9 |
| D6 | What gets cut if code complete is not reached? | Phase 4 first, then Phase 3. Phases 1 and 2 are not touched. | Product owner |

---

## 3. Team split

The nine developers are split into six workstreams.

| Workstream | Developers | Scope |
| --- | --- | --- |
| **Lead and integration** | Dev 1 | API contract, migration numbering, feature flag, review of every PR, and merging to `staging` |
| **A. Data** | Dev 2, Dev 3 | Migrations, `TABLES` in `workspaceStore.js`, `evidenceStore.js`, backfill script, audit labels |
| **B. Backend and automation** | Dev 4, Dev 5 | `portfolioAutomation.js`, controller hooks, new endpoints, CSV export |
| **C. Staff portal UI** | Dev 6, Dev 7 | Team Portfolio, Edit modal, Remove confirm, Projects team, Assign dropdown, Before/After |
| **D. Developer portal UI** | Dev 8 | My Portfolio, pins, downloads, My Projects |
| **E. QA and release** | Dev 9 | Test setup, test cases, regression testing, SOP verification, release checklist |

Each file has one owner. Others may change it when needed, but the owner reviews the PR.

| File | Owner |
| --- | --- |
| `backend/database/migrations/builder_db/015_*`, `016_*`, `017_*` | Dev 2 |
| `backend/database/workspaceStore.js` | Dev 2 |
| `backend/services/portfolioAutomation.js` (new) | Dev 4 |
| `backend/controllers/ticketController.js` | Dev 5 |
| `backend/controllers/workspaceController.js` | Dev 4 and Dev 5. Talk first before changing the same function. |
| `public/synqweb/dashboard.html` and `dashboard.js` | Dev 6 and Dev 7, split by section |
| `public/dev/*` | Dev 8 |
| `tests/` (new) | Dev 9, and each developer for their own feature |

---

## 4. Timeline

No task has a fixed day. What matters is the order: phases that do not depend on each other run in parallel, and four milestones lead to the release on Jan 5.

```text
Phase 0: Preparation
   │
   ├─► Phase 1: Auto portfolio ──────────────┐
   ├─► Phase 2: My Portfolio, CSV and proof ─┤
   ├─► Phase 3: Project team ────────────────┤
   └─► Phase 4: Evidence (can be cut, D6) ───┤
                                             │
                                             ▼
                                       Code complete
                                             │
                                             ▼
                            Test pass, regression and go/no-go
                                             │
                                             ▼
                                  Release: live on Jan 5
```

| Phase | Starts | Goal | Demo at the end |
| --- | --- | --- | --- |
| **0. Preparation** | First | Decisions, API contract, test setup and feature flag | API contract and a working `npm test` |
| **1. Auto portfolio** | After PF-02 and PF-03 | Auto items from tickets and projects, Edit, and safeguards | Close a ticket, and it shows in the Team Portfolio |
| **2. My Portfolio, CSV and proof** | Alongside Phase 1; the UI starts on mock data from PF-02 | Developer portfolio, pins, CSV, proof badges and regression | A developer downloads their own CSV |
| **3. Project team** | Alongside Phase 1, after PF-03 | `project_members`, My Projects, and projects in members' portfolios | An Admin sets a team, and it shows in My Projects |
| **4. Evidence** | When a developer is free; first to cut if time runs short | Before/After and PR link | Before/After for one ticket |
| **Release** | After code complete and every test pass | Regression, backfill and turning on the flag | Live in production on Jan 5 |

### Milestones

1. **Contract:** D1 to D6 are closed and the API contract is done (PF-01 and PF-02). Every other task starts from here.
2. **Code complete:** every Phase 1 to 4 task is merged to `staging`. If it is not reached, follow D6: cut Phase 4 first, then Phase 3.
3. **Test pass:** PF-1Q to PF-4Q, the full regression and the SOP check pass, followed by go/no-go.
4. **Release:** live on Jan 5, then monitored for 48 hours.

---

## 5. Tasks by phase

There are 45 tasks. None has a fixed day: a task can start once everything in its "Depends on" column is done. Task status lives in the Claude Doc, and the task owner updates it.

UI tasks that depend on an API start on mock data from PF-02 and connect to the API once it is merged. A task ending in Q, such as PF-1Q, is that phase's test pass.

### Phase 0: Preparation

| ID | Task | Owner | Done when |
| --- | --- | --- | --- |
| PF-01 | Close D1 to D6 | Dev 1 and product owner | Every item in section 2 is decided, and the answers are written here and in the Claude Doc |
| PF-02 | API contract for every new endpoint: request, response and errors | Dev 1, Dev 4 | `docs/portfolio-api.md` exists and is reviewed by Dev 5, Dev 6 and Dev 8 |
| PF-03 | Reserve migration numbers: 015 portfolio, 016 evidence, 017 project members | Dev 1 | Listed here; no other PR uses these numbers |
| PF-04 | Feature flag in `backend/config/env.js` and `.env.example` | Dev 1 | Off by default, with a test that no auto item is created while it is off |
| PF-05 | Test setup: a `tests/` folder, an `npm test` script using `node:test`, and a test database in Docker | Dev 9 | One sample test passes locally and in CI |
| PF-06 | Test plan from the cases in SynqWeb portfolio flow | Dev 9 | A list of cases per phase exists |

### Phase 1: Auto portfolio

| ID | Task | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| PF-10 | Migration 015: `source_type`, `source_ticket_id`, `owner_user_id`, `verified_by`, `pinned_at`, `pin_order`, `updated_at` on `portfolio_items`; `regression_of` on `tickets`; indexes | Dev 2 | PF-03 | `npm run db:migrate` runs twice without errors |
| PF-11 | New fields in `TABLES` in `workspaceStore.js`, with guards for users and projects | Dev 2 | PF-10 | New fields save and load; links to deleted records are empty |
| PF-12 | `portfolioAutomation.js`: `buildFromTicket`, `buildFromProject`, `upsertItem`, and credit to the last resolver | Dev 4 | PF-02 | Unit tests for mapping, credit and no duplicates |
| PF-13 | Hook in `updateTicketStatus` (confirm and close), and a `portfolio.auto_created` audit entry | Dev 5 | PF-04, PF-11, PF-12 | One item per closed ticket, in a single save |
| PF-14 | Hook in `updateProject`: completed, reopened (archived), and completed again (verified) | Dev 5 | PF-11, PF-12 | Only one item after completed, active, and completed again |
| PF-15 | `PATCH /api/workspace/portfolio/:id`: fields that come from the ticket are locked. Ticket Ref and developer Owner checks on `POST`. | Dev 5 | PF-11 | 400 for a duplicate or a missing ticket; 403 for developers |
| PF-16 | Audit labels: `portfolio.auto_created`, `portfolio.updated` | Dev 3 | None | Shown correctly in Audit Logs |
| PF-17 | `scripts/backfill-portfolio.js` for old closed tickets and completed projects | Dev 3 | PF-12 | Same item count when run twice |
| PF-18 | Team Portfolio UI: source chip, source filter, tier badge, Mobile and Infrastructure | Dev 6 | PF-02 | Works by keyboard; has an empty state; no `innerHTML` with user data |
| PF-19 | Edit modal, and Remove with a confirm and an Archive option. A message when a delete fails. | Dev 7 | PF-02 | Escape and the focus trap work; fields from the ticket are locked |
| PF-1Q | Phase 1 tests and a regression of the current ticket flow | Dev 9 | PF-13 to PF-19 | All pass on `staging` |

### Phase 2: My Portfolio, CSV and proof

| ID | Task | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| PF-20 | `GET /api/workspace/portfolio/mine`, paginated: tickets, projects and pending items. No client names. | Dev 1 | PF-11 | No other developer's items; no client in the response |
| PF-21 | CSV export for Admins and developers. Move `safeCsvCell` to `backend/global`. UTF-8 BOM, local date in the file name, and a `portfolio.exported` audit entry. | Dev 4 | PF-20 | A cell starting with `=` is text, not a formula; ñ shows correctly in Excel |
| PF-22 | `PATCH /api/workspace/portfolio/mine/:id/pin` | Dev 3 | PF-11 | 409 past the pin limit (D2); 404 for someone else's item |
| PF-23 | `PATCH /api/tickets/:id/regression` (backend) | Dev 2 | PF-10 | Admin and Super Admin only; the old item can no longer be Featured |
| PF-24 | Proof badges in the response: met SLA and no reopen | Dev 2 | PF-12 | Computed, not stored |
| PF-25 | My Portfolio in the Dev Portal: stats, projects, tickets, pending items, pins, Download CSV, and HTML built from the same data | Dev 8; Dev 7 on the HTML download | PF-20, PF-21, PF-22 | Matches the mockup; works at 400px wide |
| PF-26 | Export CSV button in the Team Portfolio | Dev 4 | PF-21 | Follows the current filter |
| PF-27 | Regression mark in the staff portal's ticket detail | Dev 7 | PF-23 | Has a confirm, and the badge shows on the card |
| PF-2Q | Phase 2 tests, including security: scope, 403 and formula injection | Dev 9 | PF-20 to PF-27 | All pass |

### Phase 3: Project team

| ID | Task | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| PF-30 | Migration 017 `project_members`, and a new `projectMembers` entry in `TABLES`, after projects | Dev 2 | PF-03 | Indexes on `project_id` and `user_id`; `removed_at` is kept |
| PF-31 | Members API (GET, POST, DELETE), `GET /projects/mine`, one Lead per project, and `project.member_added` and `project.member_removed` audit entries | Dev 5 | PF-30 | Same checks as `assigneeProblem`; 403 for developers |
| PF-32 | Ticket assignment: a non-member becomes a contributor automatically, and the developer list flags membership | Dev 4 | PF-31 | Current assignment still works |
| PF-33 | The project in each member's portfolio: role, ticket count, and tier per D1 | Dev 1 | PF-20, PF-30 | Correct for a Lead, developer, contributor and removed member |
| PF-34 | Team section in the staff portal's project modal | Dev 6 | PF-31 | Matches the mockup; warns about out-of-office members |
| PF-35 | Assign dropdown grouped by team | Dev 6 | PF-32 | The contributor notice is clear |
| PF-36 | My Projects in the Dev Portal, and a new `my-projects` entry in the developer's `ROLE_DEFAULT_MODULES` | Dev 8 | PF-31 | No client names |
| PF-3Q | Phase 3 tests | Dev 3, with Dev 9 | PF-30 to PF-36 | All pass |

### Phase 4: Evidence (first to cut if time runs short)

| ID | Task | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| PF-40 | Migration 016 `portfolio_evidence`, and `backend/database/evidenceStore.js` outside `TABLES` | Dev 2 | PF-03 | Evidence survives a workspace save |
| PF-41 | Optional "after" screenshot and PR link when resolving (backend). Only `https://` is accepted. | Dev 3 | PF-40 | 400 for `javascript:` and `http://` |
| PF-42 | Screenshot and PR link in the Dev Portal's resolve form | Dev 5 | PF-41 | Same limits as existing attachments |
| PF-43 | Before/After panel in the staff portal | Dev 7 | PF-41 | Only staff can see it |
| PF-44 | Privacy check: no screenshots in the developer's CSV or HTML | Dev 2 | PF-42, PF-43 | A test proves it |
| PF-4Q | Phase 4 tests | Dev 2, with Dev 9 | PF-40 to PF-44 | All pass |

### Release

| ID | Task | Owner |
| --- | --- | --- |
| PF-50 | Full regression test on `staging` | Dev 9 and everyone |
| PF-51 | SOP verification: `npm run sop:check`, `docker compose up -d --build`, and health checks | Dev 9 |
| PF-52 | Run the backfill in production, after a database backup | Dev 1 and Dev 3 |
| PF-53 | Turn on `PORTFOLIO_AUTOMATION_ENABLED` | Dev 1 |
| PF-54 | Watch the System Monitor and Audit Logs for 48 hours | Dev 1 and Dev 9 |

---

## 6. Dependencies and critical path

The critical path is six tasks in a row, from PF-03 to PF-25. A delay in any of them delays the release, so Dev 1, who also builds PF-20, helps here first.

| # | Task | Owner | Phase |
| --- | --- | --- | --- |
| 1 | PF-03: Migration numbers | Dev 1 | 0 |
| 2 | PF-10: Migration 015 | Dev 2 | 1 |
| 3 | PF-11: Fields in `TABLES` | Dev 2 | 1 |
| 4 | PF-20: `GET /portfolio/mine` | Dev 1 | 2 |
| 5 | PF-21: CSV export | Dev 4 | 2 |
| 6 | PF-25: My Portfolio in the Dev Portal | Dev 8; Dev 7 on the HTML download | 2 |

After these come PF-2Q, then the regression and the release.

Every arrow below comes from the "Depends on" column in section 5.

```text
Critical path:
PF-03 ─► PF-10 migration ─► PF-11 TABLES ─► PF-20 /mine ─► PF-21 CSV ─► PF-25 My Portfolio

Also waiting on each critical-path task:
PF-03 ─► PF-30 (Phase 3), PF-40 (Phase 4)
PF-10 ─► PF-23 regression API ─► PF-27 regression UI
PF-11 ─► PF-13 ticket hook, PF-14 project hook, PF-15 edit/validation, PF-22 pin ─► PF-25
PF-20 ─► PF-33 project in member portfolios
PF-21 ─► PF-26 Export CSV button
PF-25 ─► PF-2Q

The other starting point:
PF-02 contract ─► PF-12 service ─► PF-13, PF-14, PF-17 backfill, PF-24 badges
PF-02 contract ─► mock data for PF-18, PF-19 and PF-25
PF-04 flag ─► PF-13

Phases 3 and 4:
PF-30 ─► PF-31 ─► PF-32 ─► PF-35
              └─► PF-34, PF-36
PF-20 + PF-30 ─► PF-33
PF-40 ─► PF-41 ─► PF-42, PF-43 ─► PF-44
```

PF-02 (API contract) is the other starting point, and it is the first thing finished in Phase 0. UI tasks take their mock data from it, so UI work does not wait for the backend.

---

## 7. Workload per developer

Work is split by phase. Phases run in parallel, so a developer with no task in one phase is working in another phase at that time.

| Developer | Phase 0 | Phase 1 | Phase 2 | Phase 3 | Phase 4 | Release |
| --- | --- | --- | --- | --- | --- | --- |
| Dev 1 | PF-01 to PF-04 | Review, integration | PF-20 | PF-33 | Review, integration | PF-50, PF-52, PF-53, PF-54 |
| Dev 2 | Contract review | PF-10, PF-11 | PF-23, PF-24 | PF-30 | PF-40, PF-44, PF-4Q | PF-50 |
| Dev 3 | Contract review | PF-16, PF-17 | PF-22 | PF-3Q | PF-41 | PF-50, PF-52 |
| Dev 4 | PF-02 | PF-12 | PF-21, PF-26 | PF-32 | None | PF-50 |
| Dev 5 | Contract review | PF-13, PF-14, PF-15 | None | PF-31 | PF-42 | PF-50 |
| Dev 6 | Mock data from the contract | PF-18 | None | PF-34, PF-35 | None | PF-50 |
| Dev 7 | Mock data from the contract | PF-19 | PF-27, HTML download for PF-25 | None | PF-43 | PF-50 |
| Dev 8 | Contract review | None | PF-25 | PF-36 | None | PF-50 |
| Dev 9 | PF-05, PF-06 | PF-1Q | PF-2Q | With PF-3Q | With PF-4Q | PF-50, PF-51, PF-54 |

---

## 8. Way of working

Every PR targets `staging`, carries one task ID, and needs one approval from another workstream before it merges.

### Branches and PRs

- The base branch is `staging`. `main` is only for the release on Jan 5.
- Branch name: `feature/pf-12-portfolio-automation`
- PR title: `PF-12: Portfolio automation service`
- One task ID per PR, and each PR stays small so review is fast.
- One approval from another workstream. Dev 1 reviews migrations, the API contract and `workspaceStore.js`.
- PRs are reviewed within 2 hours of being opened.

### Meetings

| Meeting | When | Length |
| --- | --- | --- |
| Standup | Daily | 15 minutes |
| Sync | End of day | 15 minutes |
| Demo on `staging` | After each phase | 30 minutes |
| Go/no-go | After regression | 30 minutes |
| Retro | After the release | 30 minutes |

### Communication

- Once PF-02 is done, any change to the API contract needs Dev 1's approval. Update `docs/portfolio-api.md` before the code.
- When you change another workstream's file, its owner reviews it (section 3).
- Update a task's Status in the Claude Doc when it starts, when it has a PR, and when it is merged.

---

## 9. Definition of Done

A task is done only when it passes everything below. This is also the checklist for every PR.

### Code

- [ ] Follows `AGENTS.md`: semantic HTML, no inline `style` or event handlers, no `innerHTML` with user data, `'use strict'` or module scope, and null guards on the DOM.
- [ ] Every new query predicate has an index. Every list endpoint is paginated. No N+1 queries.
- [ ] Every new env var goes through `backend/config/env.js` and is documented in `.env.example`.
- [ ] Every data change writes an audit log entry.

### UI

- [ ] Works with the keyboard alone: Tab, Shift+Tab, Enter and Escape, with a visible `:focus-visible`.
- [ ] Contrast passes WCAG AA. `prefers-reduced-motion` is respected.
- [ ] No sideways scroll at 400px wide. No layout shift when an error appears.
- [ ] Has loading, empty, error and success states.

### Tests and verification

- [ ] New logic has tests, and `npm test` passes.
- [ ] `npm run sop:check` passes.
- [ ] When the backend or Docker changes: `docker compose up -d --build`, 200 on `/health`, `/ready`, `/` and `/login.html`, and 404 on `/.env`.
- [ ] No console errors.
- [ ] Reviewed, merged to `staging`, and demoed.

---

## 10. Risks

There are seven risks. The biggest is time before Jan 5, because almost every developer is fully booked.

| Risk | Impact | Mitigation | Owner |
| --- | --- | --- | --- |
| Time before Jan 5 is tight, and almost every developer is fully booked | Not everything ships by Jan 5 | Reach code complete before the test pass. If it is not reached, cut Phase 4 first, then Phase 3 (D6). | Dev 1, Product owner |
| `writeWorkspaceStore` deletes and rewrites the whole workspace on every save, and the hooks make saves more frequent | Concurrent changes can be lost (lost update) | Run each hook inside the same `ctx` and a single save. Test two tickets closing at the same time. Study direct SQL for the portfolio after the release. | Dev 1, Dev 2 |
| No test framework yet, and only one QA | Not enough tests before the release | PF-05 is in Phase 0. Each developer writes tests for their own feature; Dev 9 covers security and regression. | Dev 9 |
| Many PRs at once | Merges stall in review | One approval from another workstream, review within 2 hours, and small PRs (section 8) | Dev 1 |
| Migration numbers collide; there are already two `009_*` files | Migration order gets messy | 015 to 017 are reserved (PF-03), and only Dev 2 writes migrations | Dev 1 |
| Screenshots may contain personal data | Privacy | Before/After is staff-only, with a test in PF-44 | Dev 2, Dev 9 |
| [SynqWeb portfolio flow](https://claude.ai/artifact/PSxXtMQTHgKuC3AZHf8dBQ) is public and contains system details | Outsiders can see the API and file names | Change the page's sharing to organization only | Product owner |

---

## 11. Rollout and rollback

The feature flag stays off until the release, and turning it off is enough to stop the automation.

### Rollout

1. `PORTFOLIO_AUTOMATION_ENABLED` stays off while work is merged, up to code complete.
2. It is on in `staging` for demos and testing.
3. At the release on Jan 5: database backup, backfill, flag on, then 48 hours of monitoring.

### Rollback

- Every migration is additive: new columns and new tables, nothing deleted. The schema never needs rolling back.
- If something goes wrong, turn off the flag. No new auto items are created, and the manual Team Portfolio keeps working.
- A wrong auto item can be archived with Edit. For a bulk cleanup, delete the items whose `source_type` is `ticket` or `project`.

---

## 12. Out of scope for this roadmap

Four ideas are deferred, each with the point at which it will be revisited.

| Idea | Revisit when |
| --- | --- |
| GitHub webhook and ticket key parsing | Each project is mapped to its repo and a GitHub App exists. It will use a Postgres job table. |
| AI summaries | There is a decision on privacy and cost. Drafts only, approved by the Admin. |
| End User rating on confirm | After the release, once there is usage data |
| Direct SQL for the portfolio, instead of a full workspace save | Monitoring shows the lost-update risk |

# Portfolio Automation: Roadmap at Implementation Plan

> - **Status:** Plano pa lang. Wala pang binabagong code.
> - **Deadline:** Tapos at live ang buong implementation sa **Enero 5, 2027**. Magsisimula ito sa Disyembre 22, 2026.
> - **Araw ng trabaho:** Anim lang dahil sa Pasko at Bagong Taon: Dis 22, Dis 23, Dis 28, Dis 29, Ene 4 at Ene 5.
> - **Tracker:** [Portfolio Automation: Roadmap at Implementation Plan](https://claude.ai/artifact/Cdv4fWJXHjzWpUFN38kGJX) (Claude Doc). Doon ina-update ang Status ng bawat task, at kopya ng parehong plano ang file na ito.
> - **Detalye at mga mockup:** [SynqWeb portfolio flow](https://claude.ai/artifact/PSxXtMQTHgKuC3AZHf8dBQ)
> - **Team:** 9 na developer. Placeholder ang Dev 1 hanggang Dev 9; palitan ng mga pangalan bago ang Dis 22.

## Laman

1. [Layunin](#1-layunin)
2. [Mga napagpasyahan at mga bukas pang desisyon](#2-mga-napagpasyahan-at-mga-bukas-pang-desisyon)
3. [Hatian ng team](#3-hatian-ng-team)
4. [Timeline](#4-timeline)
5. [Mga task bawat phase](#5-mga-task-bawat-phase)
6. [Dependency at critical path](#6-dependency-at-critical-path)
7. [Workload ng bawat developer](#7-workload-ng-bawat-developer)
8. [Paraan ng trabaho](#8-paraan-ng-trabaho)
9. [Definition of Done](#9-definition-of-done)
10. [Mga panganib](#10-mga-panganib)
11. [Rollout at rollback](#11-rollout-at-rollback)
12. [Hindi kasama sa roadmap na ito](#12-hindi-kasama-sa-roadmap-na-ito)

---

## 1. Layunin

Sa ngayon, mano-manong inilalagay ng Admin ang bawat item sa Team Portfolio. Ang Developer Portfolio naman ay hiwalay na kumukuha sa tickets, at walang paraan para i-assign ang developer sa project.

Pagkatapos ng roadmap na ito:

- Kusang papasok sa Team Portfolio ang bawat **closed** na ticket at **completed** na project.
- May sariling **My Portfolio** ang bawat developer, may pin at may CSV.
- May **project team** ang bawat project, at lalabas ang project sa portfolio ng mga miyembro nito.
- May **patunay** ang bawat item: kung sino ang nag-verify, kung pasok sa SLA, kung na-reopen, at kung bumalik ang problema.
- Sa huling phase, may **Before / After** na ebidensya: screenshot at PR link.

Walang bagong dependency o serbisyo. Express at PostgreSQL pa rin.

---

## 2. Mga napagpasyahan at mga bukas pang desisyon

Walo na ang napagpasyahan, at pito pa ang kailangang isara bago mag-12:00 ng Dis 22.

### Napagpasyahan na

| Napagpasyahan | Detalye |
| --- | --- |
| Deadline | Tapos at live ang buong implementation sa Ene 5, 2027. Magsisimula ito sa Dis 22, 2026. |
| Verified agad | Diretsong `verified` ang auto item. Walang draft o review step; puwede itong i-archive ng Admin. |
| Trigger | `closed` ng ticket (confirm ng End User o close ng Admin). Hindi ang `resolved`, dahil puwede pa itong i-reopen. |
| Credit | Sa developer ng **huling `resolved` event** sa history ng ticket, hindi sa assignee ngayon. |
| Confidence tier | `verified_by`: `enduser`, `admin` o `manual` |
| Walang FK sa mga bagong link | Binubura at isinusulat ulit ng `writeWorkspaceStore` ang buong workspace, kaya sa code binabantayan ang mga link. |
| Ipinagpaliban | GitHub webhook (Postgres job table ang gagamitin, hindi BullMQ) at AI summaries |
| Hindi isasama | Draft gate, release clustering, hiwalay na multi-lens feature, Redis at BullMQ |

### Kailangang pagpasyahan bago mag-12:00 ng Dis 22

| # | Tanong | Mungkahi | Sino ang magpapasya |
| --- | --- | --- | --- |
| D1 | Paano lalabas sa portfolio ang miyembro ng project na walang closed na ticket doon? | "Kasama sa team", na mas mababa ang tier | Product owner |
| D2 | Ilan ang maximum na pin? | 6 | Product owner |
| D3 | Idadagdag ba ang Mobile at Infrastructure sa mga category ng portfolio? | Oo, para tugma sa specialty ng developer | Dev 1 |
| D4 | Pangalan ng feature flag | `PORTFOLIO_AUTOMATION_ENABLED`, naka-off by default | Dev 1 |
| D5 | Test runner | `node:test`, na kasama na sa Node 24 kaya walang bagong dependency | Dev 1 at Dev 9 |
| D6 | May pasok ba sa Dis 24 at Dis 31? | Gamitin bilang buffer kung may pasok; ito lang ang palugit ng plano | Product owner |
| D7 | Ano ang tatanggalin kapag hindi code complete sa Dis 29? | Phase 4 muna, saka Phase 3. Hindi gagalawin ang Phase 1 at 2. | Product owner |

---

## 3. Hatian ng team

Nahahati ang siyam na developer sa anim na workstream.

| Workstream | Mga developer | Saklaw |
| --- | --- | --- |
| **Lead at integration** | Dev 1 | API contract, numbering ng migration, feature flag, review ng bawat PR, at pag-merge sa `staging` |
| **A. Data** | Dev 2, Dev 3 | Mga migration, `workspaceStore.js` `TABLES`, `evidenceStore.js`, backfill script, audit labels |
| **B. Backend at automation** | Dev 4, Dev 5 | `portfolioAutomation.js`, mga hook sa controller, mga bagong endpoint, CSV export |
| **C. Staff portal UI** | Dev 6, Dev 7 | Team Portfolio, Edit modal, Remove confirm, Projects team, Assign dropdown, Before/After |
| **D. Developer portal UI** | Dev 8 | My Portfolio, pin, mga download, My Projects |
| **E. QA at release** | Dev 9 | Test setup, mga test case, regression testing, SOP verification, release checklist |

May iisang may-ari ang bawat file. Puwedeng galawin ito ng iba kapag kailangan, pero ang may-ari ang magre-review ng PR.

| File | May-ari |
| --- | --- |
| `backend/database/migrations/builder_db/015_*`, `016_*`, `017_*` | Dev 2 |
| `backend/database/workspaceStore.js` | Dev 2 |
| `backend/services/portfolioAutomation.js` (bago) | Dev 4 |
| `backend/controllers/ticketController.js` | Dev 5 |
| `backend/controllers/workspaceController.js` | Dev 4 at Dev 5. Mag-usap muna bago galawin ang iisang function. |
| `public/synqweb/dashboard.html` at `dashboard.js` | Dev 6 at Dev 7, hati ayon sa section |
| `public/dev/*` | Dev 8 |
| `tests/` (bago) | Dev 9, at bawat developer para sa sarili niyang feature |

---

## 4. Timeline

Anim na araw lang ng trabaho ang meron mula Dis 22 hanggang Ene 5, kaya sabay-sabay na ginagawa ang lahat ng phase.

| Araw | Petsa | Mangyayari |
| --- | --- | --- |
| Araw 1 | Martes, Dis 22 | Kickoff. Sarado ang D1 hanggang D7 at tapos ang API contract bago mag-12:00. Simula ng Phase 0, 1 at 2. |
| Araw 2 | Miyerkules, Dis 23 | Simula ng Phase 3. Demo sa `staging` sa hapon. |
| Buffer | Huwebes, Dis 24 | Araw ng trabaho lang kung may pasok (D6) |
| Pahinga | Biyernes, Dis 25 hanggang Linggo, Dis 27 | Pasko at weekend |
| Araw 3 | Lunes, Dis 28 | Simula ng Phase 4 |
| Araw 4 | Martes, Dis 29 | Code complete. PF-1Q at demo sa hapon. |
| Pahinga | Miyerkules, Dis 30 | Rizal Day |
| Buffer | Huwebes, Dis 31 | Araw ng trabaho lang kung may pasok (D6) |
| Pahinga | Biyernes, Ene 1 hanggang Linggo, Ene 3 | Bagong Taon at weekend |
| Araw 5 | Lunes, Ene 4 | Test pass ng Phase 2, 3 at 4 sa umaga. Buong regression, SOP check at go/no-go sa hapon. |
| Araw 6 | Martes, Ene 5 | Release: backup, backfill at pagbukas ng flag. Pagbabantay hanggang Ene 7. |

```text
              Dis 22    Dis 23    |  Dis 28    Dis 29    |  Ene 4     Ene 5
              U    H    U    H    |  U    H    U    H    |  U    H    U    H
Phase 0       ###  ###  ###       |                      |
Phase 1       ###  ###  ###  ###  |  ###  ###  ###  QQQ  |
Phase 2            ###  ###  ###  |  ###  ###  ###  ###  |  QQQ
Phase 3                 ###  ###  |  ###  ###  ###  ###  |  QQQ
Phase 4                           |  ###  ###  ###  ###  |  QQQ
Regression                        |                      |       ###
Release                           |                      |            ###  ###

U = umaga, H = hapon    ### = ginagawa    QQQ = test pass ng phase (PF-1Q hanggang PF-4Q)
|  = pahinga: Dis 24 hanggang 27, at Dis 30 hanggang Ene 3
```

### Mga gate

- **Dis 22, bago mag-12:00:** sarado ang D1 hanggang D7 (PF-01) at tapos ang API contract (PF-02).
- **Dis 29, dulo ng araw:** code complete, at naka-merge na sa `staging` ang lahat. Kapag hindi umabot, sundin ang D7: tanggalin muna ang Phase 4, saka ang Phase 3.
- **Ene 4:** test pass ng bawat phase sa umaga; buong regression, SOP check at go/no-go sa hapon.
- **Ene 5:** release, at pagbabantay hanggang Ene 7.

Buffer lang ang Dis 24 at Dis 31 kung may pasok (D6). Hindi sila kasama sa anim na araw ng plano.

---

## 5. Mga task bawat phase

45 ang task, at may nakatakdang araw ang bawat isa mula Dis 22 hanggang Ene 5. Nasa Claude Doc ang Status ng bawat task, at ang may-ari ng task ang nag-a-update nito.

Kalahating araw ang umaga o hapon. Nagsisimula sa mock data mula sa PF-02 ang UI task na nakadepende sa API, at ikinokonekta ito kapag na-merge na ang API. Ang task na nagtatapos sa Q, gaya ng PF-1Q, ay ang test pass ng phase na iyon.

### Phase 0: Paghahanda (Dis 22 hanggang Dis 23)

| ID | Task | May-ari | Kailan | Tapos kapag |
| --- | --- | --- | --- | --- |
| PF-01 | Isara ang D1 hanggang D7 | Dev 1 at product owner | Dis 22, umaga | Napagpasyahan na ang lahat sa seksyon 2, at nakasulat ang sagot dito at sa Claude Doc |
| PF-02 | API contract ng lahat ng bagong endpoint: request, response at mga error | Dev 1, Dev 4 | Dis 22, umaga (bago mag-12:00) | May `docs/portfolio-api.md` na na-review ng Dev 5, Dev 6 at Dev 8 bago mag-14:00 |
| PF-03 | I-reserve ang mga numero ng migration: 015 portfolio, 016 evidence, 017 project members | Dev 1 | Dis 22, umaga | Nakalista rito; walang ibang PR na gagamit sa mga numerong ito |
| PF-04 | Feature flag sa `backend/config/env.js` at `.env.example` | Dev 1 | Dis 22, hapon | Naka-off by default, at may test na walang kusang item kapag off |
| PF-05 | Test setup: folder na `tests/`, script na `npm test` gamit ang `node:test`, at test database sa Docker | Dev 9 | Dis 22 | Pumapasa ang isang sample test sa local at sa CI |
| PF-06 | Test plan mula sa mga kaso sa SynqWeb portfolio flow | Dev 9 | Dis 23, umaga | May listahan ng mga kaso bawat phase |

### Phase 1: Auto portfolio (Dis 22 hanggang Dis 29)

| ID | Task | May-ari | Kailan | Depende sa | Tapos kapag |
| --- | --- | --- | --- | --- | --- |
| PF-10 | Migration 015: `source_type`, `source_ticket_id`, `owner_user_id`, `verified_by`, `pinned_at`, `pin_order`, `updated_at` sa `portfolio_items`; `regression_of` sa `tickets`; mga index | Dev 2 | Dis 22, umaga | PF-03 | Tumatakbo ang `npm run db:migrate` nang dalawang beses nang walang error |
| PF-11 | Mga bagong field sa `TABLES` ng `workspaceStore.js`, may bantay sa user at project | Dev 2 | Dis 22, hapon | PF-10 | Nase-save at nababasa ang mga bagong field; walang laman ang link sa nabura na |
| PF-12 | `portfolioAutomation.js`: `buildFromTicket`, `buildFromProject`, `upsertItem`, at credit sa huling nag-resolve | Dev 4 | Dis 22 hapon hanggang Dis 23 | PF-02 | Unit tests para sa mapping, credit at walang doble |
| PF-13 | Hook sa `updateTicketStatus` (confirm at close), at audit na `portfolio.auto_created` | Dev 5 | Dis 28, hapon | PF-04, PF-11, PF-12 | Isang item kada closed na ticket, sa iisang save |
| PF-14 | Hook sa `updateProject`: completed, binuksan ulit (archived), at completed ulit (verified) | Dev 5 | Dis 29, umaga | PF-11, PF-12 | Iisang item lang pagkatapos ng completed, active, at completed ulit |
| PF-15 | `PATCH /api/workspace/portfolio/:id`: naka-lock ang mga field na galing sa ticket. Check ng Ticket Ref at ng Owner na developer sa `POST`. | Dev 5 | Dis 22 hapon hanggang Dis 23 umaga | PF-11 | 400 kapag doble o walang ganoong ticket; 403 para sa developer |
| PF-16 | Mga audit label: `portfolio.auto_created`, `portfolio.updated` | Dev 3 | Dis 22, hapon | Wala | Lumalabas nang tama sa Audit Logs |
| PF-17 | `scripts/backfill-portfolio.js` para sa lumang closed na ticket at completed na project | Dev 3 | Dis 23 hapon hanggang Dis 28 umaga | PF-12 | Parehong bilang ng item kapag pinatakbo nang dalawang beses |
| PF-18 | Team Portfolio UI: chip ng pinagmulan, filter ng pinagmulan, tier badge, Mobile at Infrastructure | Dev 6 | Dis 22 hapon hanggang Dis 23 | PF-02 | Gumagana sa keyboard; may empty state; walang `innerHTML` na may user data |
| PF-19 | Edit modal, at Remove na may confirm at opsyong Archive. May mensahe kapag pumalya ang bura. | Dev 7 | Dis 22 hapon hanggang Dis 23 | PF-02 | Gumagana ang Escape at focus trap; naka-lock ang mga field na galing sa ticket |
| PF-1Q | Mga test ng Phase 1 at regression ng kasalukuyang ticket flow | Dev 9 | Dis 29, hapon | PF-13 hanggang PF-19 | Pumapasa lahat sa `staging` |

### Phase 2: My Portfolio, CSV at patunay (Dis 22 hanggang Dis 29; test sa Ene 4)

| ID | Task | May-ari | Kailan | Depende sa | Tapos kapag |
| --- | --- | --- | --- | --- | --- |
| PF-20 | `GET /api/workspace/portfolio/mine`, naka-paginate: mga ticket, project at naghihintay. Walang pangalan ng client. | Dev 1 | Dis 23 | PF-11 | Walang item ng ibang developer; walang client sa response |
| PF-21 | CSV export para sa Admin at para sa developer. Ilipat ang `safeCsvCell` sa `backend/global`. May UTF-8 BOM, lokal na petsa sa pangalan ng file, at audit na `portfolio.exported`. | Dev 4 | Dis 28 | PF-20 | Text, hindi formula, ang cell na nagsisimula sa `=`; tama ang ñ sa Excel |
| PF-22 | `PATCH /api/workspace/portfolio/mine/:id/pin` | Dev 3 | Dis 23, umaga | PF-11 | 409 kapag lampas sa maximum na pin (D2); 404 sa item ng iba |
| PF-23 | `PATCH /api/tickets/:id/regression` (backend) | Dev 2 | Dis 23, hapon | PF-10 | Admin at Super Admin lang; hindi na puwedeng i-Featured ang lumang item |
| PF-24 | Proof badges sa response: pasok sa SLA at walang reopen | Dev 2 | Dis 29, umaga | PF-12 | Kinukuwenta at hindi sine-save |
| PF-25 | My Portfolio sa Dev Portal: stats, mga project, mga ticket, naghihintay, pin, Download CSV, at HTML na gumagamit ng parehong data | Dev 8; Dev 7 sa HTML download | Dis 22 hapon hanggang Dis 29 | PF-20, PF-21, PF-22 | Tugma sa mockup; gumagana sa 400px na lapad |
| PF-26 | Export CSV button sa Team Portfolio | Dev 4 | Dis 29, hapon | PF-21 | Sumusunod sa kasalukuyang filter |
| PF-27 | Regression mark sa ticket detail ng staff portal | Dev 7 | Dis 28, umaga | PF-23 | May confirm, at lumalabas ang badge sa card |
| PF-2Q | Mga test ng Phase 2, kasama ang security: scope, 403 at formula injection | Dev 9 | Ene 4, umaga | PF-20 hanggang PF-27 | Pumapasa lahat |

### Phase 3: Project team (Dis 23 hanggang Dis 29)

| ID | Task | May-ari | Kailan | Depende sa | Tapos kapag |
| --- | --- | --- | --- | --- | --- |
| PF-30 | Migration 017 `project_members`, at bagong `projectMembers` sa `TABLES`, pagkatapos ng projects | Dev 2 | Dis 23, umaga | PF-03 | May index sa `project_id` at `user_id`; napapanatili ang `removed_at` |
| PF-31 | Members API (GET, POST, DELETE), `GET /projects/mine`, isang Lead lang kada project, at audit ng `project.member_added` at `project.member_removed` | Dev 5 | Dis 23 hapon hanggang Dis 28 umaga | PF-30 | Parehong check sa `assigneeProblem`; 403 para sa developer |
| PF-32 | Pag-assign ng ticket: kusang contributor ang hindi miyembro, at may flag ng membership ang listahan ng developer | Dev 4 | Dis 29, umaga | PF-31 | Gumagana pa rin ang kasalukuyang pag-assign |
| PF-33 | Project sa portfolio ng bawat miyembro: role, bilang ng ticket, at tier ayon sa D1 | Dev 1 | Dis 28 | PF-20, PF-30 | Tama para sa Lead, developer, contributor at inalis na miyembro |
| PF-34 | Team section sa project modal ng staff portal | Dev 6 | Dis 28 hanggang Dis 29 umaga | PF-31 | Tugma sa mockup; may babala para sa out of office |
| PF-35 | Assign dropdown na nakagrupo ayon sa team | Dev 6 | Dis 29, hapon | PF-32 | Malinaw ang paalala tungkol sa contributor |
| PF-36 | My Projects sa Dev Portal, at bagong `my-projects` sa `ROLE_DEFAULT_MODULES` ng developer | Dev 8 | Dis 28 hapon hanggang Dis 29 umaga | PF-31 | Walang pangalan ng client |
| PF-3Q | Mga test ng Phase 3 | Dev 3, kasama ang Dev 9 | Ene 4, umaga | PF-30 hanggang PF-36 | Pumapasa lahat |

### Phase 4: Ebidensya (Dis 28 hanggang Dis 29; unang tatanggalin kapag huli)

| ID | Task | May-ari | Kailan | Depende sa | Tapos kapag |
| --- | --- | --- | --- | --- | --- |
| PF-40 | Migration 016 `portfolio_evidence`, at `backend/database/evidenceStore.js` na hindi kasama sa `TABLES` | Dev 2 | Dis 28 | PF-03 | Buo pa rin ang evidence pagkatapos ng save ng workspace |
| PF-41 | Opsyonal na "after" screenshot at PR link sa pag-resolve (backend). `https://` lang ang tinatanggap. | Dev 3 | Dis 28 hapon hanggang Dis 29 umaga | PF-40 | 400 para sa `javascript:` at `http://` |
| PF-42 | Screenshot at PR link sa resolve form ng Dev Portal | Dev 5 | Dis 29, hapon | PF-41 | Parehong limit ng attachment na meron na |
| PF-43 | Before/After panel sa staff portal | Dev 7 | Dis 29 | PF-41 | Staff lang ang nakakakita |
| PF-44 | Privacy check: walang screenshot sa CSV o HTML ng developer | Dev 2 | Ene 4, umaga | PF-42, PF-43 | May test na nagpapatunay |
| PF-4Q | Mga test ng Phase 4 | Dev 2, kasama ang Dev 9 | Ene 4, umaga | PF-40 hanggang PF-44 | Pumapasa lahat |

### Release (Ene 4 hanggang Ene 5)

| ID | Task | May-ari | Kailan |
| --- | --- | --- | --- |
| PF-50 | Buong regression test sa `staging` | Dev 9 at lahat | Ene 4, hapon |
| PF-51 | SOP verification: `npm run sop:check`, `docker compose up -d --build`, at mga health check | Dev 9 | Ene 4, hapon |
| PF-52 | Patakbuhin ang backfill sa production, may backup muna ng database | Dev 1 at Dev 3 | Ene 5, umaga |
| PF-53 | Buksan ang `PORTFOLIO_AUTOMATION_ENABLED` | Dev 1 | Ene 5, umaga |
| PF-54 | Bantayan ang System Monitor at Audit Logs sa loob ng 48 oras | Dev 1 at Dev 9 | Ene 5 hanggang Ene 7 |

---

## 6. Dependency at critical path

Anim na task ang critical path, mula PF-03 hanggang PF-25, at magkakasunod silang nakatakda mula Dis 22 hanggang Dis 29. Kapag naantala ang alinman dito, maaantala ang release, kaya dito unang tumutulong ang Dev 1, na siya ring gagawa ng PF-20.

| # | Task | May-ari | Kailan |
| --- | --- | --- | --- |
| 1 | PF-03: Numero ng migration | Dev 1 | Dis 22, umaga |
| 2 | PF-10: Migration 015 | Dev 2 | Dis 22, umaga |
| 3 | PF-11: Mga field sa `TABLES` | Dev 2 | Dis 22, hapon |
| 4 | PF-20: `GET /portfolio/mine` | Dev 1 | Dis 23 |
| 5 | PF-21: CSV export | Dev 4 | Dis 28 |
| 6 | PF-25: My Portfolio sa Dev Portal | Dev 8; Dev 7 sa HTML download | Dis 22 hapon hanggang Dis 29 |

Pagkatapos nito, PF-2Q at regression sa Ene 4, at release sa Ene 5.

Galing ang lahat ng arrow sa ibaba sa column na "Depende sa" ng seksyon 5.

```text
Critical path:
PF-03 ─► PF-10 migration ─► PF-11 TABLES ─► PF-20 /mine ─► PF-21 CSV ─► PF-25 My Portfolio

Naghihintay din sa bawat task ng critical path:
PF-03 ─► PF-30 (Phase 3), PF-40 (Phase 4)
PF-10 ─► PF-23 regression API ─► PF-27 regression UI
PF-11 ─► PF-13 ticket hook, PF-14 project hook, PF-15 edit/validation, PF-22 pin ─► PF-25
PF-20 ─► PF-33 project sa portfolio ng miyembro
PF-21 ─► PF-26 Export CSV button
PF-25 ─► PF-2Q

Ang isa pang simula:
PF-02 contract ─► PF-12 service ─► PF-13, PF-14, PF-17 backfill, PF-24 badges
PF-02 contract ─► mock data para sa PF-18, PF-19 at PF-25
PF-04 flag ─► PF-13

Phase 3 at 4:
PF-30 ─► PF-31 ─► PF-32 ─► PF-35
              └─► PF-34, PF-36
PF-20 + PF-30 ─► PF-33
PF-40 ─► PF-41 ─► PF-42, PF-43 ─► PF-44
```

Ang PF-02 (API contract) ang isa pang simula, at dapat tapos ito sa Dis 22 bago mag-12:00. Dito kinukuha ng mga UI task ang mock data, kaya hindi naghihintay ang UI sa backend.

---

## 7. Workload ng bawat developer

Halos puno ang bawat developer mula Dis 22 hanggang Dis 29. Bakante lang ang Dis 29 hapon ng Dev 2 at Dev 3, kaya sila ang unang tutulong kapag may naantala.

| Developer | Dis 22 | Dis 23 | Dis 28 | Dis 29 | Ene 4 | Ene 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Dev 1 | PF-01 hanggang PF-04 | PF-20 | PF-33 | Review, integration | Triage ng bug, PF-50, go/no-go | PF-52, PF-53, PF-54 |
| Dev 2 | PF-10, PF-11 | PF-30, PF-23 | PF-40 | PF-24; bakante sa hapon | PF-44, PF-4Q, PF-50 | Standby |
| Dev 3 | PF-16 | PF-22, PF-17 | PF-17, PF-41 | PF-41; bakante sa hapon | PF-3Q, PF-50 | PF-52 |
| Dev 4 | PF-02, PF-12 | PF-12 | PF-21 | PF-32, PF-26 | Ayusin ang bug, PF-50 | Standby |
| Dev 5 | PF-15 | PF-15, PF-31 | PF-31, PF-13 | PF-14, PF-42 | Ayusin ang bug, PF-50 | Standby |
| Dev 6 | PF-18 | PF-18 | PF-34 | PF-34, PF-35 | Ayusin ang bug, PF-50 | Standby |
| Dev 7 | PF-19 | PF-19 | PF-27, HTML download ng PF-25 | PF-43 | Ayusin ang bug, PF-50 | Standby |
| Dev 8 | PF-25 | PF-25 | PF-25, PF-36 | PF-36, PF-25 | Ayusin ang bug, PF-50 | Standby |
| Dev 9 | PF-05 | PF-06, mga test kasama ang mga developer | Mga test kasama ang mga developer | PF-1Q | PF-2Q, PF-50, PF-51 | PF-54 |

---

## 8. Paraan ng trabaho

Sa `staging` ang base ng bawat PR, isang task ID kada PR, at isang approval mula sa ibang workstream bago mag-merge.

### Branch at PR

- Base branch ang `staging`. Ang `main` ay para lang sa release sa Ene 5.
- Pangalan ng branch: `feature/pf-12-portfolio-automation`
- Pamagat ng PR: `PF-12: Portfolio automation service`
- Isang task ID kada PR, at maliit ang bawat PR para mabilis ang review.
- Isang approval mula sa ibang workstream. Si Dev 1 ang nagre-review ng migration, ng API contract at ng `workspaceStore.js`.
- Nire-review ang PR sa loob ng 2 oras mula nang buksan ito.

### Mga pulong

| Pulong | Kailan | Tagal |
| --- | --- | --- |
| Standup | Simula ng bawat araw ng trabaho | 15 minuto |
| Sync | Dulo ng bawat araw ng trabaho | 15 minuto |
| Demo sa `staging` | Dis 23 at Dis 29, hapon | 30 minuto |
| Go/no-go | Ene 4, pagkatapos ng regression | 30 minuto |
| Retro | Pagkatapos ng release | 30 minuto |

### Komunikasyon

- Pagkatapos ng Dis 22, kailangan ng pag-apruba ng Dev 1 ang anumang pagbabago sa API contract. I-update muna ang `docs/portfolio-api.md` bago ang code.
- Kapag gagalawin ang file ng ibang workstream, ang may-ari nito ang magre-review (seksyon 3).
- Bago ang bawat holiday, i-push ang lahat ng ginagawa at mag-iwan ng maikling handoff note sa PR.
- I-update ang Status ng task sa Claude Doc kapag sinimulan ito, kapag may PR na, at kapag na-merge na.

---

## 9. Definition of Done

Tapos lang ang isang task kapag pasado ito sa lahat ng nasa ibaba. Ito rin ang checklist sa bawat PR.

### Code

- [ ] Sumusunod sa `AGENTS.md`: semantic HTML, walang inline `style` o event handler, walang `innerHTML` na may user data, may `'use strict'` o module scope, at may null guard sa DOM.
- [ ] May index ang bawat bagong query predicate. Naka-paginate ang bawat list endpoint. Walang N+1.
- [ ] Bawat bagong env var ay dumadaan sa `backend/config/env.js` at nakadokumento sa `.env.example`.
- [ ] May audit log ang bawat pagbabago ng data.

### UI

- [ ] Gumagana gamit ang keyboard lang: Tab, Shift+Tab, Enter at Escape. May nakikitang `:focus-visible`.
- [ ] Pasado sa WCAG AA ang contrast. Sinusunod ang `prefers-reduced-motion`.
- [ ] Walang sideways scroll sa 400px na lapad. Walang layout shift kapag lumabas ang error.
- [ ] May loading, empty, error at success state.

### Test at verification

- [ ] May test ang bagong logic, at pumapasa ang `npm test`.
- [ ] Pumapasa ang `npm run sop:check`.
- [ ] Kapag nagbago ang backend o Docker: `docker compose up -d --build`, may 200 sa `/health`, `/ready`, `/` at `/login.html`, at 404 sa `/.env`.
- [ ] Walang error sa console.
- [ ] Na-review at na-merge sa `staging`, at na-demo.

---

## 10. Mga panganib

Siyam ang panganib. Pinakamabigat ang kakulangan ng oras: anim na araw lang ng trabaho, at halos puno ang bawat developer.

| Panganib | Epekto | Paano iiwasan | May-ari |
| --- | --- | --- | --- |
| Anim na araw lang ng trabaho, halos puno ang bawat developer, at mas maikli ang mga tantiya kaysa sa dating plano | Hindi aabot sa Ene 5 ang lahat | Code complete sa Dis 29. Kapag hindi umabot, tanggalin muna ang Phase 4, saka ang Phase 3 (D7). Gamitin ang Dis 24 at Dis 31 bilang buffer kung may pasok (D6). | Dev 1, Product owner |
| Binubura at isinusulat ulit ng `writeWorkspaceStore` ang buong workspace sa bawat save, at mas dadalas ang save dahil sa mga hook | Puwedeng mawala ang sabay na pagbabago (lost update) | Gawin ang hook sa loob ng parehong `ctx` at iisang save. Subukan ang sabay na pagsara ng dalawang ticket. Pag-aralan ang direktang SQL para sa portfolio pagkatapos ng release. | Dev 1, Dev 2 |
| Wala pang test framework, at iisa ang QA | Kulang ang test bago ang release | PF-05 sa unang araw. Bawat developer ang sumusulat ng test ng sariling feature; si Dev 9 ang sa security at regression. | Dev 9 |
| Maraming PR sa loob ng apat na araw | Naiipit ang merge sa review | Isang approval mula sa ibang workstream, review sa loob ng 2 oras, at maliit na PR (seksyon 8) | Dev 1 |
| Mahabang pahinga sa gitna: Dis 24 hanggang 27, at Dis 30 hanggang Ene 3 | Nawawala ang konteksto, at mabagal ang balik sa trabaho | I-push ang lahat bago ang holiday, may handoff note sa PR, at may sync sa dulo ng bawat araw | Lahat |
| Holiday leave ng ilang developer | Kulang ang tao sa mismong mga araw ng trabaho | Kumpirmahin ang pasok ng lahat bago ang Dis 22. Kapag may wala, ilipat ang task niya sa kapareho ng workstream. | Dev 1 |
| Magkabanggaan ang numero ng migration; may dalawang `009_*` na file na | Magulong pagkakasunod ng migration | Naka-reserve na ang 015 hanggang 017 (PF-03), at Dev 2 lang ang gagawa ng migration | Dev 1 |
| Puwedeng may personal na data ang mga screenshot | Privacy | Staff view lang ang Before/After, at may test sa PF-44 | Dev 2, Dev 9 |
| Public ang [SynqWeb portfolio flow](https://claude.ai/artifact/PSxXtMQTHgKuC3AZHf8dBQ), at may mga detalye ito ng system | Nakikita ng labas ang API at ang mga file | Gawing para sa organization lang ang sharing ng page | Product owner |

---

## 11. Rollout at rollback

Naka-off ang feature flag hanggang Ene 5, at sapat nang isara ito para huminto ang automation.

### Rollout

1. Naka-off ang `PORTFOLIO_AUTOMATION_ENABLED` habang mine-merge ang lahat hanggang Dis 29.
2. Bukas ito sa `staging` mula Dis 23 para sa demo at testing.
3. Sa Ene 5: backup ng database, backfill, pagbukas ng flag, at pagbabantay hanggang Ene 7.

### Rollback

- Lahat ng migration ay dagdag lang: bagong column at bagong table, walang binubura. Hindi kailangang ibalik ang schema.
- Kapag may problema, isara ang flag. Titigil ang paggawa ng bagong auto item, at gagana pa rin ang manual na Team Portfolio.
- Puwedeng i-archive ang maling auto item gamit ang Edit. Para sa malawakang paglilinis, tanggalin ang mga item na `ticket` o `project` ang `source_type`.

---

## 12. Hindi kasama sa roadmap na ito

Apat na ideya ang ipinagpaliban, at nakasulat dito kung kailan babalikan ang bawat isa.

| Ideya | Kailan babalikan |
| --- | --- |
| GitHub webhook at pag-parse ng ticket key | Kapag naka-map na ang bawat project sa repo nito at may GitHub App na. Postgres job table ang gagamitin. |
| AI summaries | Kapag may desisyon na sa privacy at gastos. Draft lang ito, at aaprubahan ng Admin. |
| Rating ng End User sa pagkumpirma | Pagkatapos ng release, kapag may datos na tungkol sa paggamit |
| Direktang SQL para sa portfolio, sa halip na buong workspace save | Kapag lumabas sa monitoring ang panganib na lost update |

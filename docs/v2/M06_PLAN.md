# ClickMenu M06-A · Service interface review and implementation plan

14 December 2026 · Planning baseline **1f7ba5a964fa1678aef3506d55ea43eefc7266b4** · [Handoff](HANDOFF.md) · [99 original screenshots](m06-a/README.md)

**Approval boundary.** The owner approved the M06-A direction and independent visual assessment. M06-B merged. M06-C merged in #56. M06-D Tables merged in #57. After the separate monitoring work (#58 and #59), [M06-E1 Orders](m06-e1/README.md) merged in #60 with A9 independently accepted. [M06-E2 Menu](m06-e2/README.md) merged in #61 with A10 independently accepted. [M06-E3 History](m06-e3/README.md) merged in #62 with A11 independently accepted. [M06-E4 Settings](m06-e4/README.md) merged in #63 with A12 independently accepted. [M06-E5 navigation](m06-e5/README.md) merged in #64 with A8 independently accepted. M06-E is complete. [F1 discovery](m06-f1/README.md) merged in #65 with C1–C3 accepted. See the [service comparisons](m06-d/README.md). Follow the [visual register](M06_REGISTER.md) and [comparison gallery](m06-b/README.md). The existing-interface descriptions below record M06-A. Preserve [requirements](REQUIREMENTS.md), [engineering](ENGINEERING.md), [contracts](CONTRACTS.md), M04-A, M04-B and M05 recovery. Keep [V3](V3_BACKLOG.md) deferred and costs at 0 TND.

The most important change is the first screen after sign-in. A server needs to see who is waiting, which table has requested the bill and what is safe to collect. Today they get the menu editor. A diner checking a shared bill has a similar detour through a cart. Make those tasks direct while keeping the proven transaction and recovery paths.

## A · Design tools and evidence

Start with the [curated walkthrough](m06-a/README.md#curated-walkthrough). See [skill setup and license notices](M06_SKILLS.md) for reproducible checkout, exact source and local formatting differences.

Started on clean main matching remote main. [PR #53](https://github.com/MA-Hosni/ClickMenu/pull/53) merged at the baseline. Tree c32760e3b765a5b48f6772a5a77f5e794a5a7c34 matches reviewed head 66f6809e05cf589150f96e015611d10aebefda34 with [passing quality and PostgreSQL CI](https://github.com/MA-Hosni/ClickMenu/actions/runs/49391503069). No separate merge run or open PR found. The [settlement](https://github.com/MA-Hosni/ClickMenu/pull/53#discussion_r4919704753) and [mobile close](https://github.com/MA-Hosni/ClickMenu/pull/53#discussion_r4919704768) threads still showed unresolved despite changes on that head. [Order Again](https://github.com/MA-Hosni/ClickMenu/pull/53#discussion_r4919704775) showed resolved. No thread action taken.

Inventory covered project, user, Codex system and loaded plugin skills. Project already had Frontend Design and Karpathy. User discovery/authoring, system setup, image and documentation skills and plugins for browser, documents, sites, presentations, spreadsheets, visualization, spaces and desktop utilities added no other copy of the requested guidance. CLAUDE.md delegates to AGENTS.md. All five entries below live under [the project skill directory](../../.agents/skills/).

| Entry and verified official snapshot | Local status / license | Applied here and during implementation |
|---|---|---|
| [frontend-design](https://github.com/anthropics/skills/tree/6e83444ffacecd38b93d1be8381967de84a427f6/skills/frontend-design) | Existing frontend-design, Apache-2.0. Body matched c82f95b | Preserve editorial food photography, cream paper, olive actions and distinct service typography |
| [impeccable](https://github.com/pbakaus/impeccable/tree/b19689d6f7b2b122e87f07d135100b2a0d0e1915/.agents/skills/impeccable) | Added impeccable, adapted 4.13.8, Apache-2.0 with notice | Operational hierarchy, critique, progressive disclosure, adaptation and error states |
| [vercel-react-best-practices](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-best-practices) | Added vercel-react-best-practices 1.0.0, MIT | One summary request, stable provider lifetime, lazy detail, isolated updates |
| [web-design-guidelines](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/web-design-guidelines) | Added web-design-guidelines 1.1.0, MIT | Forms, focus, target sizing, loading, bidi, wrapping and motion. Bundled rules matched [official text](https://github.com/vercel-labs/web-interface-guidelines/blob/434b7f91364665f2f733b310ec54809bf8f37937/command.md) |
| [karpathy-guidelines](https://github.com/multica-ai/andrej-karpathy-skills/tree/2c606141936f1eeef17fa3043a72095b4765b9c2) | Existing karpathy-guidelines, MIT | Restrict scope, prove issues, define a test per change and keep persistence intact |

[Codex discovery](https://developers.openai.com/codex/skills/) supports .agents/skills. Checked [installer definitions](https://github.com/vercel-labs/skills/blob/5a6667828c196eb777dd1dc55189464b6f08a333/src/agents/definitions.ts), source directories, front matter, licenses, references and setup paths before copying files. The [Vercel instructions](https://github.com/vercel-labs/agent-skills) use skills add. Only the two reviewed directories were copied. Their content hashes and pins join the two original entries in skills-lock.json. Verify names in a fresh Codex session. [Impeccable installation](https://github.com/pbakaus/impeccable) can bootstrap an engine and hooks. Installed only 15 written references with a clearly modified manual SKILL.md and the pin above. It is intentionally outside the upstream hash lock. No installer, downloaded engine, hook, global dependency or paid feature was used.

Use owner rules first, then project conventions and installed Next documentation, then design guidance. Decline a dramatic type change, ornamental motion, auto-generated context files or performance caching of private state. Apply the written guidance by inspecting the task on screen. No skill score substitutes for transaction or accessibility verification.

## B · What the current application shows

Local Chrome against an isolated tracked M05 app copy and disposable PostgreSQL 17 with five migrations. V2 and order intake were on only in that copy. Realtime was off. Eight synthetic dishes, three categories, local photography and separate customer and staff contexts. The gallery indexes **48** menu/queue views (8 widths × 3 languages × 2 surfaces) and **51** task views. Inspected captures in contact sheets with DOM geometry, route and component checks. Captures span different moments in service. No pixel-perfect comparison claim. Dev badge and compile indicators are excluded from findings.

Table 5 exercise ran a 12.000 TND ticket with an option, exact retry after reload, bill request, second 12.500 ticket, first cancellation, confirmation, preparation and completion of the second. Staff saw 12.500 TND cash in the native confirmation. A local response interruption after the handler ran led to explicit retry and release. The phone showed thanks and returned to browsing. A fresh checkout and authorized reset on the same QR returned HTTP 200 for reset. This is a usability observation, not a rerun of financial concurrency tests. QR rotation used another synthetic table. Browser-native prompts are described from their runtime text, not pictured. No reset screen, closed-session list or restaurant switch exists to photograph.

**Keep** the [landing composition](m06-a/home.jpg), [single scrolling page](m06-a/landing.jpg), [restaurant information](m06-a/info.jpg), clear [customization with running price](m06-a/custom.jpg), 44px sampled category and Add buttons, familiar compact food list, localized [private tracking](m06-a/tracking.jpg), [ticket item details](m06-a/detail.jpg), explicit recovery, and real imagery. The operational pages need stronger prioritization than the diner menu.

### Evidence ledger

High means a task, money decision or recovery is at risk. Medium means recurring friction. Low means refinement. Evidence is observed unless marked as a source gap. Each proposed change must pass its last-column check.

| Priority · screen / component | Evidence and impact | Proposed change and principle | Regression to guard |
|---|---|---|---|
| High · AdminShell / AdminLoginPage | [Menu](m06-a/products.jpg) is the redirect. [Mobile navigation](m06-a/nav.jpg) hides service behind a menu and “QR codes”. Extra steps on every shift | Tables first, persistent five destinations. Recognition | Auth redirect loop, abandoned catalog draft |
| High · TablesPage | [Create](m06-a/tables.jpg) opens first. [Saved](m06-a/saved.jpg) shows QR Active and editing fields even when occupied. A server cannot distinguish diners from enabled codes | Show occupancy and requests first. Separate credential management | Never infer vacancy from QR state or failed load |
| High · TablesPage line 91 | [Generated QR](m06-a/qr-overflow.jpg) expanded 375 to 518px. Another [creation](m06-a/generated.jpg) measured 508px. Long link pushes actions out of the viewport | Constrain grid children, wrap URL anywhere, reuse [rotation copy treatment](m06-a/rotation.jpg). Reflow | Preserve exact copied URL, downloadable code and optional print layout |
| High · Settlement | [Unfinished](m06-a/unfinished.jpg) and [eligible](m06-a/settlement.jpg) share space with label editing. Tiny adjacent methods launch native confirmation. Easy to miss the target or tap a different method | Focused bill drawer, selected method and deliberate named dialog. Error prevention | Freeze reviewed revision and amount through confirmation |
| High · Settlement recovery | [Uncertain](m06-a/uncertain.jpg) lives below Review bill. [After replay](m06-a/closed.jpg) the panel returns to management. An operator could repeat collection | Show recovery before new actions, persistent outcome with original reference. Visibility | No automatic retry, retargeting or leak on staff change |
| High · TablesPage data states | Injected [503](m06-a/error.jpg) shows an error and no-tables prompt together after [loading](m06-a/loading.jpg). Empty can be mistaken for safe | Exclusive error, empty and stale states. Localized retry | No phantom availability or exposed raw error |
| High · DineInOrdersPanel / Summary | [375 French](m06-a/queue-375-fr.jpg) and [320 English](m06-a/queue-320-en.jpg) stack session controls, tabs, completed value and filters ahead of actions. Completed value can be mistaken for revenue | Compress secondary controls and label completed value as operational only. Prioritize next ticket | Preserve scopes, sound, alerts and continuous passive monitoring |
| Medium · DineInOrderTicket | [Pending](m06-a/alert.jpg) has confirm, cancel and reject together. [Confirmed](m06-a/confirmed.jpg) places cancellation near preparation | One primary transition, separate destructive choices with explicit verbs. Proximity | Status-specific reasons and stale actions |
| High · TndPriceReview | [375 French](m06-a/fr-products.jpg) still contains English price review instructions and takes most of the first screen even when approved | Localize the full review, compact valid summary, expand required review. Comprehension | Never infer approval from draft or hide a stale warning |
| Medium · MenuItemEditor / CategoriesPanel / RestaurantPage | [Editor](m06-a/editor.jpg), [options and photos](m06-a/options.jpg), [sections](m06-a/categories.jpg) and [restaurant](m06-a/restaurant.jpg) split one saved revision across destinations | One shared draft indicator and explicit save scope. Continuity | Concurrent edits, image lifecycle and price drafts |
| High · HistoricalOrders / Settings | [Historical orders](m06-a/legacy.jpg) is an older order source. [Restaurant](m06-a/restaurant.jpg) has no intake switch. Source gaps prevent finding closed bills or pausing just intake | Separate session history and explicit switch. Match the service task | Never blend ledgers or override deployment controls |
| High · DineInCheckout / SessionBill | [Viewer](m06-a/viewer.jpg) opens a bag with zero. [Inside](m06-a/viewer-bill.jpg) an empty-cart message pushes shared totals down. Guests can assume there is no bill | Direct Orders and Bill targets keyed by authority. Task relevance | Shared view excludes private notes, tracking and mutations |
| Medium · MenuCategoryNavigation / MenuItemCard | [320 French](m06-a/menu-320-fr.jpg) crowds price and Add. [Arabic](m06-a/menu-320-ar.jpg) reverses reading order. Page widths 322/377/392/432 at 320/375/390/430, category rail extends past edge | Bound rail to parent, wrap price/action row, cue next category. Reflow | Keep intentional rail scrolling and keyboard focus visible |
| Medium · DineInCheckout | [Submitting](m06-a/pending.jpg) already warns a previous submission may have arrived. [Recovery](m06-a/recovery.jpg) and [reset](m06-a/reset.jpg) can look identical. Confusing during a handoff | Separate sending, uncertain and authority-changed copy. State feedback | Never discard frozen requests or convert them to new claims |
| Medium · SessionBill / receipt | [Receipt](m06-a/receipt.jpg) stacks several similar actions. [Two rounds](m06-a/rounds.jpg) and [cancelled](m06-a/cancelled.jpg) repeat amounts. Hard to identify what counts | Prioritize private recovery, then explicit new round. Separate pending from accepted, label exclusions | Preserve cancellation history and exact totals across pages |
| Medium · Modal / Sheet | [Arabic customer panel](m06-a/ar-cart.jpg) opens right while [staff detail](m06-a/ar-detail.jpg) opens left. Direction differs across portals | Apply language and direction to portal root, use inline-end placement and mirrored motion | Avoid double reversal of logical end and currency |
| Low · Paid confirmation | [Thanks](m06-a/paid.jpg) occupies a blank full sheet with two controls. [Order Again](m06-a/again.jpg) returns to browsing | Compact, clearly finished state with distinct dismissal and restart. Closure | No prior data, automatic checkout or removal of another tab’s draft |

## C · Current routes and component decisions

Paths below are relative to app or components. Follow [API reference](../API_REFERENCE.md), [database](../DATABASE_SCHEMA.md), [runbook](../DEPLOYMENT_AND_RUNBOOK.md) and [open findings](../REMEDIATION_REGISTER.md). None are closed by planning.

| Current route and owners | Preserve | Proposed integration / retire only after parity |
|---|---|---|
| / and /menu · customer/restaurant/RestaurantPage, RestaurantHeader, RestaurantHero, RestaurantInfo, RestaurantFooter | Branding, hours, location, language and single-page browsing | Keep landing distinct from registered checkout. No table authority from query strings |
| /t/[token] · menu/MenuCategoryNavigation, MenuSearch, MenuSection, MenuItemCard, MenuItemDetails | Active QR validation, images, dietary filters, options, selection and search | Bound narrow layout, keep visible table context, consolidate floating controls |
| Same page · ordering/DineInCheckout, SessionBill, shared/Modal, features/storefront/useDineInCheckout | One cart and submission state, server context, cross-tab lock and recovery | Add view selection within existing state. Retire empty-cart gateway to shared history |
| /track/[orderId] · CustomerOrderTracking | Private capability, copy, share, forget and refresh | Keep private status out of shared tabs. Retain invalid/expired recovery feedback |
| /admin/login and /admin · SignInPanel, AdminLoginPage, AdminAccount, AdminShell, AdminSidebar, AdminHeader, SessionSync | Staff checks, password flow, language, sign-out, customer link, session sync | Change successful entry and root together. Keep logout protected. Replace mobile destination menu after bottom bar works |
| /admin/tables and /admin/qr · TablesPage, QrPage, Settlement, useTableManagement | Creation, label, deactivate, inactive deletion, regenerate, rotate/recover, download, optional print, settlement retry | Operational grid and drawer. Keep QR deep link to management. Retire inline edit forms from normal cards |
| /admin/orders · OrdersPage, DineInOrdersPanel, DineInOrderTicket, DineInOrderDetailDrawer, HistoricalOrders | Processing, filters, elapsed time, notes, authorized refresh, distinct history stores | Compact queue and detail. Link existing separate history surfaces from History without unioning rows |
| /admin/menu, /admin/categories, /admin/restaurant · AdminProvider, MenuItemList, MenuItemEditor, PhotoField, TndPriceReview, CategoriesPanel, RestaurantPage | Shared catalog, validation, unsaved photos and saved settings | Select Menu for category URLs. Alias restaurant to Settings. Retire standalone primary links |

## D · Proposed visual system

The diner sees The Hood through warm paper, editorial type, food and broad olive actions. Staff see the same ink and olive in tighter work lists with obvious prices. Retain Click Menu branding. One dominant task per region. Use whitespace to separate tasks, rules to align related rows and cards only for independently actionable tables and tickets.

[globals.css](../../app/globals.css) maps Tailwind 4 through @theme inline, local faces, shared and admin variables, reveal transitions, reduced motion and print styles. Existing components mix responsive utilities with arbitrary pixel rules including 640px changes. Apply the existing variables first. Proposed values are a usage scale, not a mandate for new tokens.

| Role | Proposed specification |
|---|---|
| Surfaces | Paper #f8f7f2, white admin work surface, quiet #f4f4ef, menu card #eeeee5, scrim only for modal layers |
| Ink and action | Foreground #252b20, muted #666b5f, olive #3f4c2f with white, pressed #29351e, selected #e6ebdf. Test contrast for every pair |
| State | Pending, request and uncertainty use attention ink #7a4b00 on #fdf3df. Confirmed and preparing use plain text plus current action. Completed and paid use #4f6942 on #f1f4ed. Rejected, cancelled and zero use distinct words with quiet ink. Unpaid, destructive and error use #9a302d on #faf0ed. No color-only meaning |
| Type | DM Sans with current fallbacks for UI, Cormorant Garamond and Amiri for editorial titles. Preserve Arabic shaping. 14/20 metadata, 16/24 body and inputs, 18/24 ticket headings, 20/28 totals, 24/32 workspace titles, 32–48 editorial only. Convert to rem. Weights 400, 500, 600 where supported. Allow extra Arabic line height |
| Money | Existing localized TND formatter, integer millimes, three fractional digits, tabular numerals, inline-end alignment. Isolate number and currency together in bidi context. Never truncate, round to dinars or mix outstanding with collected |
| Geometry | 4, 8, 12, 16, 24, 32px rhythm. 12–16 phone gutter, 24 desktop. Existing 4px base radius, 6 controls, 8 panels. Retain established rounded diner CTA. 1px admin-line dividers, stronger primary-edge for essential outlines. One soft shadow using shadow-color on overlays only |
| Focus and motion | Visible 2px outline with 2px contrasting offset using primary-strong on light or white on dark. Verify ring on actual backgrounds. 120–160ms feedback, 200ms panel entry, 160ms exit. Reduced motion removes translation and stagger, keeps immediate feedback |
| Targets and widths | Aim 44×44 CSS px or larger, 48 primary mobile actions. Base single flow. 640 flexible rows, 768 tablet grids, 1024 sidebar and side panels, 1280 wider grids. Use available content width, never shrink actions to hit a column count |

Keep Lucide for established actions with accessible names. Reuse Base UI Button, Input, Textarea, Tabs, Sheet and Dialog. Avoid decorative gradient/glow, glass, invented accent colors, floating ornament, nested cards, badge rows, generic marketing, arbitrary icons, KPI panels, charts, oversized headings, scroll reveals that hide work, and unmodified library defaults.

## E–F · Navigation and screen specifications

**Shell.** Exactly Tables, Orders, Menu, History, Settings in that order. Default /admin/tables. Desktop sidebar collapses to a labeled accessible icon rail with focus/hover names and an expanded-state toggle. Phone and portrait tablet show all five in fixed bottom navigation with short localized labels, aria-current and safe-area padding. At 320 allow labels to wrap and grow the bar. Keep account, sign-out, language, sync and customer link in header or account popover. Login retains one labeled password field, submit/loading, safe failure and keyboard submission. No second app shell.

Maintain the same provider instance across routes. Preserve editor-local input buffers, file references, photo and option drafts when moving among pages. Where unmount would discard work, prompt to stay, save or explicitly discard first, including back navigation. Keep the originating route on failed save. Explicit reload can lose unsaved work. Never promise persistence across it.

**Tables.** Available card is quiet with a table label and explicit state. Occupied card shows accepted TND, order count, duration, unfinished count and text Bill requested when present. Separate QR status. Label changes and rotation belong behind Manage. Preserve stable physical ordering and a visible request cue without moving the tap target during refresh. A stale or unavailable summary shows last check and retry. Do not substitute zeros. Keep a path to recovery even if available or reoccupied. Show table creation, saved labels and digital code independently of settlement. Confirm destructive operations and explain immediate invalidation of old prints.

**Table drawer.** Inline-end on desktop, full viewport on mobile. Pin the label, status and close button. Put any prior uncertain attempt before current-party actions in its own original-visit context. Show request, start time, grouped rounds, statuses, quantities, options, submitted unit and line amounts. Show pending separately, accepted and outstanding across all pages. List unfinished rounds and link to Orders. Move reset to a separate ownership section. Explain that it retains the session and orders, revokes control and requires fresh checkout. Explicitly confirm against the latest owned context.

Keep total and review action visible without obscuring the last line. Require deliberate Cash, Card or Other selection and a separate confirmation. Show zero closure only at eligible zero. Put unpaid departure in a secondary disclosure with mandatory reason. A custom Base UI dialog shows table, original visit cue, exact amount, outcome, paid method or unpaid reason, Cancel and a specific action such as “Record 12.500 TND cash and close Table 5”. Focus the safe choice. Enter on open must not collect. Disable duplicate submit. Dismissal never undoes a dispatched request. Announce success and release, conflict requiring renewed review, or uncertainty requiring original retry. Never auto-retry.

**Orders.** Keep searchable-by-sight tickets with table and round/time at start, elapsed and explicit status at end, quantities and option modifiers under each line, relevant notes in protected detail, whole-ticket actions below. Pin compact In progress / Finished / All and time scope. Keep bill requests actionable to the right table, last sync with live/fallback/paused wording, refresh and optional sound. Avoid redundant timestamps and announcements. Empty queue differs from offline. No stations, thresholds, Kanban or partial actions.

**Menu.** Products and Categories tabs. Show save state near heading, compact current review with revision, full check instructions when needed. Search and filter before list. Separate quick availability from edit. Preserve language-specific names, descriptions, image picker/link/removal and preview, category, dietary choices, option rows and millime validation. Put field errors beside inputs. Maintain saved-versus-draft distinction and make Done editing distinct from Save catalog. Restore scroll and focus to the edited product. Keep category ordering and multilingual validation. No live toggle from an inconsistent draft.

**History.** Default proposed Today. Yesterday or inclusive custom dates, table and outcome filters above a paged list. On phone collapse secondary filters behind a summary and clear action. Each row shows restaurant-local closure date/time, table snapshot, outcome, final amount, applicable method. Detail is read-only and includes ticket rounds, immutable items, final and unpaid amounts, authorized reason, payment time and net collection where applicable. Keep normalized tickets and retained old orders in clearly separate views with their own empty, loading and error states. No aggregate report.

**Settings.** Put ordering switch and effective status first. Distinguish saved restaurant choice from deployment block and missing price review. Preserve name, tagline, description, address, hours and all existing configuration, with catalog save scope explicit. The operational switch has independent saved status, progress and retry. Never expose provider diagnostics or additional modes.

**Diner.** Keep restaurant header, language, information, category rail, search, filters and photos. Wrap long names without crowding price or Add. Product detail shows selected choices and updated amount above quantity and Add. Preserve sold-out explanation. Use one safe-area action strip rather than overlapping bubbles. Each target opens the corresponding region in a shared sheet. Keep keyboard and touch access to the last item. Cart shows only unsent quantities, optional fields and explicit place-order action. Separate progress from interrupted submission. Keep protected link, acknowledgement and private tracking actions distinct from group history. Show rounds by time and status with cancellation only where eligible. Bill separates accepted and pending with request acknowledgement. Preserve a clear thank-you, Close and Order Again after payment.

## G · Customer visibility matrix

| Authoritative state | Visible actions | Never do |
|---|---|---|
| Public menu / invalid QR | Browse, language, information, valid scan guidance | Activate or infer a table |
| Vacant or freshly released ownership after reset | Browse, Cart when relevant, deliberate reviewed checkout. Active unowned visit also has Orders and Bill | Bind on scan or convert a stale request into a claim |
| Owner | Cart for new products, Orders, Bill, pending-ticket cancel, request bill when allowed | Resubmit old quantities, edit submitted lines, block ordering after request |
| Other phone | Browse, Orders, Bill, read-only explanation, retained draft notice | Expose mutation controls, private notes, customer identity, private tracking or earlier visits |
| Intake off / unavailable product | Browse, keep draft, explain block, retain eligible existing operations | Submit an ineligible order or remove existing work |
| Sending / uncertain / stale / rate-limited | One progress state or exact authorized recovery path. Explain wait and recheck context | Create a new key for an uncertain request or take authority from cache |
| Paid proof / other turnover | Paid owner gets thanks, Close and explicit Order Again. Others reconcile fresh context only | Restore an old bill or clear newer storage. Close only dismisses. Restart requires valid fresh context and creates no visit |

## H · Staff visibility matrix

| State | Action or guard |
|---|---|
| Signed out, expired, revoked | Login only. Stop protected reads, conceal previous data and reauthorize |
| No assignment / unknown | Manage QR separately. No settlement. Unknown requires retry. Preserve scoped recovery |
| Active, owned / unowned | Review current session. Offer confirmed reset only with fresh owned context |
| Pending ticket | Confirm or reject whole ticket. Eligible staff cancellation requires reason. Customer can cancel pending only |
| Confirmed / preparing / completed | Advance confirmed to preparing, preparing to completed. M04 session staff may cancel any of these with confirmation and a nonblank reason while open and unpaid. Unbound archive rows are read-only. No ticket changes to closed/paid work |
| Rejected / cancelled | Historical visibility, zero charge. Leave session and owner intact |
| Any unfinished work | All three closure paths blocked even at zero. Explain exactly which work remains |
| All terminal, positive | Explicit full payment or exceptional unpaid departure with reason. No bill request prerequisite |
| All terminal, zero | Explicit zero close only, no fabricated payment |
| Uncertain / changed review | Explicit identical replay only for original attempt. Genuine conflict requires fresh review and consent |
| Closed | Read-only detail. Show original outcome. Replacement party uses independent state |
| Saved reviewed / dirty / stale menu | Show genuine approval, guided review or conflict respectively. Keep edits on failed save |
| Ordering blocked by deployment | Show effective block. No UI override |

## I · Placement sketches

Reading order below is logical start to end. Mirror horizontal placement in Arabic.

~~~text
Desktop
Sidebar        Tables                         Manage tables    Account
               Table 5 · occupied             Table 6 · available
               12.500 TND       2 orders
               18 min           Bill requested
               1 unfinished
                                      | Table 5 · 18 min           Close |
                                      | Recovery if present              |
                                      | Rounds → lines → options         |
                                      | Accepted / pending / outstanding |
                                      | Blocker or method → Review       |
                                      | Unpaid departure / Reset control |

Phone · Orders             Phone · Menu QR          Phone · Table drawer
Orders   Polling   Sound   The Hood        EN       Table 5          Close
Bill requested · 5         Table 5 · read only      Bill requested
In progress / Finished     Category rail            Rounds and lines
5 · Pending      3 min     Search / dietary         Pending / accepted
2 × Toast   + egg          Photo  Name              Ownership actions
Confirm   Other actions           Price             Outstanding 12.500 TND
[Five destinations]        [Orders] [Bill]          [Review settlement]
~~~

On phones replace the bottom bar while a modal owns focus. In owner mode add Cart to the strip. In payment confirmation replace underlying controls with the frozen summary and two unambiguous choices.

## J · Server work for M06

M06-C implements the protected endpoints and checkout rules below. See the [exact API contract](../API_REFERENCE.md#m06-c-operational-reads-and-ordering). M06-D connects Tables to the overview, settlement and reset APIs. H4 supersedes the internal chain for fresh installations.

1. **Operational tables.** Keep GET /api/admin/tables compatible for QR management. Use protected GET /api/admin/tables/overview. Return stable table ID, label, QR state, assignment-derived occupancy, active visit reference, generation/revisions as decimal strings, startedAt, accepted millimes, ticket count, unfinished count and request flag. Derive elapsed from server time. Preaggregate by visit before joining tables. Count tickets once, including historical terminal alternatives within that session. Use the M03 ledger rules for full quantities, prices, accepted states and consistency checks. No credentials, no per-card detail calls. Bound page size and order by stable table key. Test query count and compare to full review. A summary cannot authorize settlement.
2. **Detail.** Reuse GET /api/admin/settlement?tableId=…&page=0 (ten rounds per page, whole-session totals) and POST unchanged. Preserve the exact session/table-bound encrypted sessionStorage record before sending. Key stays in memory and requires another authorized read after remount. Retry only the original body and key on explicit staff action, including after turnover. Never show prior attempt details to another session. Logout, expiry or tab loss may end recovery. Check closed history before further action. Use existing GET and POST /api/admin/ownership/reset with current table, visit, generation, revision, explicit confirmation and key. No new ownership mechanism.
3. **History.** GET /api/admin/history?from=YYYY-MM-DD&to=YYYY-MM-DD&tableId=…&outcome=paid&limit=25&cursor=…. Accept paid, zero, unpaid or omit. Validate calendar dates, UUID, ordered range, bounded limit (proposed 1–50) and filter-bound cursor. Use closure instant in Africa/Tunis, inclusive start to exclusive next local midnight. Resolve Today and Yesterday server-side. Sort closedAt then visitId descending and seek strictly after that pair, fetching one extra row. Reset pagination when filters change. Return next cursor and one summary per closed visit with visit ID, table ID, first-ticket label snapshot, closedAt, final millimes, outcome, applicable method, outstanding. Reuse M05 result mapping, exceptional means unpaid, ordinary closure with payment means paid and without payment means zero. No joined-line duplication. Detail uses GET /api/admin/settlement?visitId=…&page=0 including protected reason. Use immutable payment less actual reversal for collection. Never count unpaid value or completed tickets as cash. No command from History.
4. **Ordering control.** Protected GET /api/admin/settings/ordering returns saved boolean, revision, deployment availability and effective intake restriction. POST only enabled and expectedRevision plus existing command key. Use runStaffCommand with staff reauthorization, lock singleton restaurant_settings id 1, CAS revision, update only mode and revision, atomic activity/receipt and applicable safe staff invalidation after commit. Open means enabled, closed means disabled, any non-open mode blocks. Preserve timezone, thresholds, assistance_policy and limits. Never let restaurant state override DINE_IN_ORDER_INTAKE_ENABLED, V2 gating, QR, price review, ownership or product availability. Expose only effective ordering state to public checkout. Browse, track, active operations, cancellation, requests, settlement and closure continue.
5. **Checkout race.** features/orders/order-intake.ts checks the deployment intake permission. On session checkout in order-service.ts, resolve authorized exact recovery before new-write gates. Lock catalog then settings before the physical table, visit, slot, tickets and lines, within the existing key-first hierarchy. Recheck mode under a lock conflicting with switch updates for both first orders and additional rounds, including reclaim. If disabled keep cart intact. Race both commit orders and test that a legitimate prior receipt remains recoverable. Do not put a fresh check ahead of protected replay or rely on a stale UI boolean.
6. **Transport and load.** Private no-store reads, current device-backed staff checks, same-origin bounded writes, existing error codes, rate limits and Retry-After. Return 401 on lost authority, 409 for stale decisions. Keep one SessionSync client, coalesce overlapping invalidations into a trailing reconciliation, cancel obsolete fetches on scope changes. Use one batched visible overview read and one selected detail, only on demand or required reconciliation. Isolate elapsed labels from data fetching. Keep M04-A visible Orders alive indefinitely while authenticated, 60s reconciliation when live, 5s fallback subject to backoff, hidden pause, immediate return and renewal without session extension. Other pages retain idle optimization. No customer Ably, new worker, unbounded retries or extra connection. Preserve the existing shared-IP poll budget.

## K–M · Reuse, accessibility and failure safeguards

Use the component dispositions in C. Keep business logic in features, route guards in existing adapters and presentation in components. Before implementation read relevant installed Next guides. Do not add another drawer library, state store or styling layer. Load detail when opened, keep polling out of individual cards and avoid rerendering the menu for a timer tick.

- **Money and stale state.** Always use immutable submitted prices including differently priced variants and free items. Use M05 review eligibility over all pages, no client recalculation. Changes to composition even at identical totals invalidate confirmation. Preserve full allocations, original quantities, BR-65, safe replay and immediate QR turnover. Test stale screens after replacement and failed delivery.
- **Orders.** [Session rules](../../features/orders/session.ts) implement the specific M04 [contract](CONTRACTS.md). Preserve staff cancellation with a reason through completion while unpaid, the internal mapping of Completed to served and customer cancellation only while pending. Unbound archive rows are read-only.
- **Catalog.** M04-B carries forward only existing valid locked approval for one persisted availability-only change at the expected revision. Preserve genuine review timestamp, provenance and option coverage including re-enabled dishes. All full saves retain existing invalidation policy. No approval for stale, invalid or unreviewed data. Keep newer edits, photos and discard baseline through toggle success/failure. A stale save preserves local work until explicit reload.
- **Ownership.** A valid copied permanent QR may read the current shared session remotely or compete for a vacant table under the approved tradeoff. It cannot authorize existing-owner actions. Keep server authorization, occupancy generation, stale-intent rejection, private capability recovery and separate staff auth. Reconcile on pageshow, reconnect and visibility with existing backoff. Cross-tab restart must validate fresh context before success, keep newer draft/pending/completion records, and survive 429/network failure.
- **Accessibility target.** [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/) including 4.5:1 normal text, 3:1 large text, essential controls and state indicators, 24 CSS px minimum targets subject to criterion exceptions, larger product targets in D. Check keyboard-only flow, skip link, landmarks, active tabs, explicit input labels, error descriptions and visible focus. Sheets trap focus, Escape dismisses, restore focus to trigger or nearest remaining row after turnover. Nested dialog returns to invoking method. Polite announcements for updates, urgent actionable failures only. Avoid reading clocks and full lists on each poll. Sound is opt-in with equivalent visual cue, deduplicated after hydration, reconnect and duplicate events.
- **Localization.** Use both feature dictionaries, set lang and dir including portals. Use logical margin, padding, borders and alignment. Mirror navigation arrows and slide direction, keep neutral icons, QR and prices unmirrored. Isolate IDs, mixed Latin/Arabic names and amounts using bdi or appropriate direction. Preserve separators and currency. Test Arabic line height, French expansion and user-entered text. Translate errors at the client from known codes.
- **Small screens.** Reserve bottom inset plus actual bar height and scroll padding. Use dynamic viewport sizing with fallback, keep focused fields and errors visible when the keyboard opens, prevent duplicate fixed footers. At 200% text and 400% desktop zoom preserve a 320px reflow without document scrolling sideways. Use local horizontal scrolling only for deliberate rails. Keep the last action accessible in portrait and landscape.

## N · Reviewable implementation sequence after approval

| Slice | Scope | Exit evidence |
|---|---|---|
| 1 | Baselines, shared focus/spacing, QR wrapping, dictionary gaps and logical sheets | Before/after phone and RTL pairs, keyboard return, digital QR |
| 2 | Protected table overview and history list with no UI change | PostgreSQL parity, pagination, local midnight boundaries, no per-card queries, migration integrity and full-schema authorization |
| 3 | Settings initialization after owner decision, switch command and intake gate | Both switch positions, stale key, deployment disabled, race with new and repeated checkout, receipt recovery |
| 4 | Tables grid, management, reset and settlement drawer/dialog | All three closures, no-bill-request case, rollback, uncertain retry after remount/reuse, auth loss |
| 5 | Orders density, alerts, Menu tabs, configuration and History detail | Queue timers, fallback, sound, price approval, concurrent edit, paged closed ledger |
| 6 | Activate complete five-link shell, redirects and default Tables when destinations work | Deep links, login/logout, tab history, unsaved editor navigation, RTL and safe areas |
| 7 | Customer action strip, focused sheet views, paid and read-only states | Two phones, two tabs, recovery, stale turnover and restart suite |
| 8 | Integrated accessibility, localization and visual review | Matrix below with evidence and remaining defects. Stop before M07 |

## O · Validation matrix

**Executed here.** The [gallery](m06-a/README.md) has every English, French and Arabic menu/queue pair at 320, 375, 390, 430, 768, 1024, 1280 and 1440 CSS px, plus selected state examples. Confirmed RTL document direction, sampled DOM widths, one reduced-motion rendering, local response loss and injected failure. This is desktop Chrome with emulated viewports. No claim of full keyboard, assistive technology, zoom, performance, real keyboard, physical device, production, live Ably or full test-suite verification.

**Required during implementation.** Repeat all three locales at each width. Compare real crops against this baseline using a consistent fixture and time. Capture fresh screenshots after hydration and after failure. Record intentional changes and unresolved defects.

| Coverage | Checks |
|---|---|
| 320 / 375 / 390 / 430 | Five labels, long FR and AR dish and table names, no overflow, safe areas, phone keyboard, bottom sheet and fixed actions, QR generation/rotation, cart and thanks |
| 768 / 1024 | Portrait to landscape, touch and keyboard, grid transitions, collapsed sidebar, RTL drawer edge and focus return, long bill across pages |
| 1280 / 1440 | Dense queue, full and collapsed navigation, readable line lengths, large option sets, large financial values, narrow effective width under zoom |
| Every surface | Loading, genuine empty, stale, failed, offline, 429, retry, signed out and expired. Contrast, focus order, text sizing, reduced motion, VoiceOver/TalkBack or desktop screen reader. Test no hidden focused controls |
| Customer scenarios 4–6, 11, 15–17, 20 | Owner, viewer, lost proof, reset, pending retry, repeated rounds, bill request, paid close versus restart, fresh party isolation. Retain all nine restart regressions |
| Staff scenarios 7–19, 21–22 | Staff/customer races, passive 30-minute clock, disconnected provider, trailing refresh, history boundaries, approval carry and invalidation, simultaneous settings/checkout, payment rollback and turnover, closed intake and polling fallback |

Before delivery run unit, type, lint, production build, browser suites, disposable PostgreSQL 17 integrations and baseline and incremental migration rehearsals, dependency audits, drift, whitespace and CI. Batch A separated application health from smoke discovery. Batch B resolved the local shared-IP budget gap. Hosted capacity and physical-device rehearsal remain open.

## P · Owner decision for M06-C

The owner approved explicit initialization of a **missing** restaurant_settings singleton with id 1, revision 1, mode closed, timezone Africa/Tunis and empty JSON objects for thresholds, assistance_policy and limits. Preserve any existing row. The M06-C operation must be idempotent and concurrency-safe. Never initialize through GET or customer traffic and never automatically enable ordering. The [schema](../../db/schema.ts) already has these fields. The [explicit M06-C script](../../scripts/initialize-restaurant-settings.sql) is available. No hosted provisioning has been performed.

[F2 cart and checkout](m06-f2/README.md) and C4 were independently accepted and merged in [#66](https://github.com/MA-Hosni/ClickMenu/pull/66) at fd40b195ab684b0b89d8cc328537eb90530a9f2b. [Quality and PostgreSQL integration passed on main](https://github.com/MA-Hosni/ClickMenu/actions/runs/49780453509).

C1–C7 are independently accepted. [F3](m06-f3/README.md#post-review-coderabbit-corrections) merged in [#67](https://github.com/MA-Hosni/ClickMenu/pull/67) at d0675feb9db3df0d27f255f9ad011d339bf2688d, including private receipt recovery after ownership transfer, ticket-based cancellation reconciliation and deterministic polling tests. [Quality and PostgreSQL integration passed on main](https://github.com/MA-Hosni/ClickMenu/actions/runs/49839899976).

C8 independently accepted. [M06-F4](m06-f4/README.md) merged in [#68](https://github.com/MA-Hosni/ClickMenu/pull/68) at 3c6e71281076fd2c13baf5f604d7aa9681fa9677. [Both main jobs passed](https://github.com/MA-Hosni/ClickMenu/actions/runs/49876594735). M06-F is complete.

[G1](m06-g1/README.md) independently accepted and merged in [#69](https://github.com/MA-Hosni/ClickMenu/pull/69) at b08f7eca18ae0d9ad2ef661b81bba3adf6d62894. [Main CI passed](https://github.com/MA-Hosni/ClickMenu/actions/runs/49889666563).

[G2](m06-g2/README.md) independently accepted and merged in #70. [G3](m06-g3/README.md) independently accepted and merged in [#71](https://github.com/MA-Hosni/ClickMenu/pull/71) at 3a30e9ca0e79374c746f797bf6c4520a141cea7a. [Both main jobs passed](https://github.com/MA-Hosni/ClickMenu/actions/runs/49934792989). [G4](m06-g4/README.md), including capture retention, was independently accepted and merged through [#72](https://github.com/MA-Hosni/ClickMenu/pull/72) at b042d3f99fcaae831ccfaf8275fe2d2cbe9c1a22. [Both main jobs passed](https://github.com/MA-Hosni/ClickMenu/actions/runs/49989450321).

[G5](m06-g5/README.md) names the homepage heading and hero from the restaurant identity when the tagline is blank. Two clean Chrome and PostgreSQL 17 journeys verified two rounds, one 23.200 TND settlement, zero outstanding, immutable History and immediate reuse. Former diners with a valid QR retain only the permitted shared view. No new blocker in this flow.

**Next action.** Independently review [Batch C archive evidence](pre-m07-c/README.md) and the [current 22-scenario inventory](m06-g5/ACCEPTANCE.md#current-inventory), then arrange the [private owner walkthrough](m06-g5/OWNER_CHECKS.md). S9, S10, M06 and operational gates remain open. [Batch B corrections](pre-m07-b/CORRECTIONS.md) were independently accepted and merged through [#82](https://github.com/MA-Hosni/ClickMenu/pull/82) at 764eeefa9692d136662fc78ebbf256e09e1d32a6. [Batch A1 checkout initialization](pre-m07-a1/README.md) was independently accepted and merged through [#81](https://github.com/MA-Hosni/ClickMenu/pull/81) at b3854bc6263374bdbb2928981a0a9c563204a8b7. [Batch A](pre-m07-a/README.md) was independently accepted and merged through [#80](https://github.com/MA-Hosni/ClickMenu/pull/80) at 316b484df22704eade879738906a5d4aecc288f5. The [H5 cleanup and integrated verification](m06-h5/README.md) was independently accepted and merged through [#79](https://github.com/MA-Hosni/ClickMenu/pull/79) at a5d785c60485478f775084713a96b0793c16e6a1. The [H4 commercial baseline](M06_H4.md) was independently accepted and merged through [#78](https://github.com/MA-Hosni/ClickMenu/pull/78) at 22925af. H2B was accepted and merged via [#77](https://github.com/MA-Hosni/ClickMenu/pull/77) at 60471f5. H2A was accepted and merged in [#76](https://github.com/MA-Hosni/ClickMenu/pull/76) at 4545011. History opens closed sessions and offers the same read-only ticket archive as Orders. Earlier descriptions of a third source are historical. H3 configuration safety was accepted and merged in [#75](https://github.com/MA-Hosni/ClickMenu/pull/75). The full-schema visit application is standard. Intake, restaurant preference, price approval and realtime remain independent. Defer physical and mobile [owner checks](m06-g5/OWNER_CHECKS.md) until engineering work ends. Record them against the [inventory](m06-g5/ACCEPTANCE.md). S9, S10 and M06 remain open. Preserve all M07 gates. M07 has not started.

# Pre-M07 Batch C · Archive search

[Current inventory](../m06-g5/ACCEPTANCE.md#current-inventory) · [Owner walkthrough](../m06-g5/OWNER_CHECKS.md) · [Release sequence](../ENGINEERING.md#m07-release-checklist)

Chrome on Windows, isolated checkout browser harness, synthetic tickets and fixed fixture clock. Before is [merged #82](https://github.com/MA-Hosni/ClickMenu/commit/764eeefa9692d136662fc78ebbf256e09e1d32a6). After is this branch's [shared component](../../../components/admin/orders/HistoricalOrders.tsx) with [localized hints](../../../features/admin/i18n/admin-copy.ts). Each pair is a direct screenshot of the focused control and surrounding layout after fonts and six ticket rows loaded. The first History capture attempt blocked missing history and table fixture routes. The complete comparison used explicit local responses for both and passed isolation on all nine views per build. No owner or hosted data.

## Before and after

| View | Before | After |
|---|---|---|
| French · Orders · 320 | [![Before, French · Orders · 320](before-fr320-orders.jpg)](before-fr320-orders.jpg) | [![After, French · Orders · 320](after-fr320-orders.jpg)](after-fr320-orders.jpg) |
| French · History · 375 | [![Before, French · History · 375](before-fr375-history.jpg)](before-fr375-history.jpg) | [![After, French · History · 375](after-fr375-history.jpg)](after-fr375-history.jpg) |
| French · Orders · 390 dark | [![Before, French · Orders · 390 dark](before-fr390dark-orders.jpg)](before-fr390dark-orders.jpg) | [![After, French · Orders · 390 dark](after-fr390dark-orders.jpg)](after-fr390dark-orders.jpg) |
| French · Orders · 375 at 150% root size | [![Before, French · Orders · 375 at 150% root size](before-fr375large-orders.jpg)](before-fr375large-orders.jpg) | [![After, French · Orders · 375 at 150% root size](after-fr375large-orders.jpg)](after-fr375large-orders.jpg) |
| English · Orders · 320 | [![Before, English · Orders · 320](before-en320-orders.jpg)](before-en320-orders.jpg) | [![After, English · Orders · 320](after-en320-orders.jpg)](after-en320-orders.jpg) |
| English · Orders · 375 | [![Before, English · Orders · 375](before-en375-orders.jpg)](before-en375-orders.jpg) | [![After, English · Orders · 375](after-en375-orders.jpg)](after-en375-orders.jpg) |
| Arabic RTL · Orders · 375 | [![Before, Arabic RTL · Orders · 375](before-ar375-orders.jpg)](before-ar375-orders.jpg) | [![After, Arabic RTL · Orders · 375](after-ar375-orders.jpg)](after-ar375-orders.jpg) |
| French · History · 768 | [![Before, French · History · 768](before-fr768-history.jpg)](before-fr768-history.jpg) | [![After, French · History · 768](after-fr768-history.jpg)](after-fr768-history.jpg) |
| French · Orders · 1440 | [![Before, French · Orders · 1440](before-fr1440-orders.jpg)](before-fr1440-orders.jpg) | [![After, French · Orders · 1440](after-fr1440-orders.jpg)](after-fr1440-orders.jpg) |

## Findings

- French previously truncated “référence” in both workspaces on phones. At 320 px the measured hint advance fell from 283.7 to 171.6 CSS px at the same 16 px text size. At 375 with enlarged text the new hint measures 257.5 px at 24 px. Full accessible name **Rechercher par nom, table ou référence**. Visible hint **Nom, table ou référence**.
- English also visibly lost the end of “reference” at 320. Its 255.3 px string became **Name, table, or reference** (181.4 px). The accessible name remains **Search by name, table, or reference**. Arabic retains **ابحث بالاسم أو الطاولة أو المرجع** and RTL alignment. [Server matching](../../../features/orders/order-list.ts) uses case-insensitive literal substrings for customer name and saved table label, and an order reference prefix.
- Keyboard Tab and Shift+Tab returned to the native searchbox with the existing focus outline. Accessibility snapshots exposed the full names. Document width matched viewport width throughout. The existing muted token gives calculated placeholder contrast of 5.49:1 on white and 6.97:1 on the dark surface. Native dates keep the browser locale. No search logic, input sizing, value handling, date control or global style changes.
- [Browser regression](../../../tests/browser/checkout-recovery.spec.mjs) strengthens three existing Orders cases with exact names, hints and 320 px fit. One added French History case checks keyboard navigation, empty results, clearing and retry after 503. The nine focused tests also cover pagination races, date filters, expiry and reflow. CSS scaling and fixture dark mode cannot establish physical OS behavior, speech, native date presentation or semantic translation approval.

## Local validation

Windows, Node 26 and a clean lockfile installation (existing blocked esbuild postinstall warning). TypeScript without emit, ESLint, 587 unit tests, nine focused archive tests, five smoke checks, one application-health check, 78 cross-engine workflows and 450 checkout tests passed. Only the full checkout count changed, from 449 to 450. Health initially refused untracked screenshots and passed after the reviewed gallery was staged. Production build and private source-map guard passed. The two H4 hashes match the accepted baseline. No database implementation changes or local database reruns. Use the PR's PostgreSQL integration job for this commit.

The owner launcher was inspected in source only. No existing database compatibility, phone route, live provider or production readiness is certified here.

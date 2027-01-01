# PERF-01B1 | Club Overview reads

A return from Customers used to pay for unmounting the report, scheduling a new fetch after 150 ms and rebuilding results after the response. The corrected [PERF-01A investigation](PERFORMANCE_CORRECTIONS.md) measured 180.5 ms to useful information and 172.8 ms without content across ten returns. An analytics read took 14.39 ms median on that machine. This stage targets that client lifecycle only.

## Seven paths

```text
Ownership    authenticated ClubAdmin → one generation → Overview map → selected key subscriber
Fresh        committed key → live snapshot under 30 s → render synchronously
Stale        matching snapshot under 5 min → render + one read → update in place
Missing      no eligible snapshot → scoped placeholders + one read → report or retry
Mutation     confirmed Club write → invalidate all report keys → reload active / defer inactive
Termination  known auth loss → stop → detach controllers + empty map → existing session recovery
Late result  completion → still current controller for this entry? → no → discard even a 401
```

## Why this boundary

[Workspace](../../components/admin/club/Workspace.tsx) already outlives section changes and owns navigation and draft coordination. In Stages 1 and 2 the hook (now in [AdminReads](../../components/admin/layout/AdminReads.tsx)) constructed a client-only lifetime per mounted authenticated Club workspace, with no process, route cache or provider-wide data. Only Overview subscribes through [useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore). Reads of unchanged snapshots return the same reference. The server snapshot is empty. Per-key notifications leave other readers alone. A change of query resets result-specific controls. Refreshing the same key keeps the chart, accessible table, focus and report node. Sections still unmount. No hidden dashboards or draft copies.

[The adapter](../../features/admin/club/overview-read.ts) admits the eight period identifiers and validates committed civil dates. Explicit page zero and omitted page match. Canonical order is period, custom from and to when applicable, then nonzero campaign page. Duplicates, extra fields and empty pages fail. Relative and custom dates remain separate even on identical days. A singleton restaurant, report definition and session generation are implicit in the store instance. Server comparison, sort and multilingual fields are fixed. Locale and chart selection change presentation only. No timezone or tenant selector exists here. The server supplies the business day, zone, as-of instant and next midnight. Discard all keys at the server interval measured conservatively from dispatch, including historical reports with current membership. Never derive Today from the browser calendar. An external timezone/configuration change needs a new read.

[The coordinator](../../features/admin/club/reads.ts) starts freshness and retention on success. Re-enter, focus or reconnect rechecks stale active results. Explicit refresh bypasses freshness. Invalidated entries remain eligible only for stale display. Five minutes is a hard discard even on failure. The single deadline timer removes inactive entries, reloads a still active successful key at expiry, or leaves a failed one for recovery. No 30-second poll. Evict least recently used inactive entries first at 12. Active owners are protected. Overview subscribes to one key at a time. This is not a concurrency limit for arbitrary numbers of future active domains.

A pending key shares its controller. Unsubscribe defers cancellation one microtask for same-commit reattachment. The last owner releases pending work. Deadline 18 seconds. Cancellation detaches ownership before aborting the transport. A server statement already underway can finish. Invalidation cancels superseded work and batches replacement in one microtask. Confirmed Workspace commands and non-file, non-test campaign writes conservatively mark all reports stale. Uncommitted date edits never dispatch. External registration, settlement, rewards, reversals, delivery workers and edits on other devices have no complete push signal here. Refresh explicitly for immediate reconciliation. No report can authorize a sale, reward or other command.

## Privacy and failures

The current staff contract has no unique public session identifier. Names alone cannot prove continuity. The mounted generation ends on known loss, even for the same singleton name. [Session signals](../../features/admin/auth/session-change.ts) carry only invalidation through a local event and BroadcastChannel with a storage-event fallback. Confirmed sign-in and sign-out responses notify peers. Once dirty-state consent is satisfied, sign-out clears locally before sending. An interrupted attempt leaves local recovery gated. A peer with no delivered signal relies on its next server check. Existing session reconciliation detects null, changed user or 401. The server expiry also bounds reuse. No extra identity request per section. Hiding or leaving the page clears data and aborts pending reads. Visibility return or persisted pageshow requires an authorized read. Local reload starts a new generation. Only non-sensitive period preferences remain in tab storage.

Analytics still checks intent, session and limits on every request with private no-store responses. A current 401 or expired session clears everything and enters Club recovery. Here 403 indicates forbidden request intent, so discard that result and allow manual recovery. A 429 enforces Retry-After across keys with no timer-driven retry. Offline, timeout, decoding/shape errors and server failures keep eligible data with a localized warning or show scoped retry if empty. The adapter checks essential rendering fields and time zone. Full accounting validation stays on the server. No client can detect silent remote revocation before a signal, expiry or server response. Background suspension can delay timers. Wall-clock deadlines assume a reasonable device clock.

## Extension decision

For PERF-01B2 measure one next Club read first. Define its complete key, sensitive lifetime, maximum active subscribers and mutation invalidations before using the coordinator. Keep separate domain instances, validators and freshness policy. Reuse cancellation, ownership and narrow subscription tests. Leave drafts, commands, Orders monitoring and commercial reconciliation with their existing owners. Evaluate TanStack Query with an owner decision if multiple domains require dependent invalidation graphs, pagination coordination, retry scheduling or complex garbage collection. A single read domain does not yet justify that dependency.

## Owner walkthrough

1. Use the running development server or start `npm run dev` in ClickMenu. Use the port Next prints if 3000 is occupied. Keep existing configuration and data. No migration, reset or extra service.
2. Sign in at http://localhost:3000/admin/login with the normal administrator account.
3. Open http://localhost:3000/admin/club?section=overview. In DevTools Network enable Preserve log and filter for `/api/admin/club/analytics`.
4. Reload once. Expect the shell, period controls and scoped placeholders until the first successful private read. Note the date, timezone, as-of time and totals.
5. Stay in this visible tab and click Customers in Club.
6. Within 30 seconds click Overview. The same figures should appear without a blank report or another analytics request.
7. Select Today, Yesterday, Today, last seven days and last thirty days. A new period should request once. Never show figures under the wrong dates.
8. Return to Today. Try a valid custom interval, Apply, switch away and reapply it. Return from campaign page two if available.
9. Check the Network rows. Fresh hits add zero analytics requests. Directory, session and other reconciliation reads still run. Keep DevTools docked so switching windows does not hide the page.
10. Leave for Customers for 35 seconds in the visible tab. Throttle the network and return before five minutes. Expect matching values, a quiet status on a slow read, and one refresh. Restore normal networking.
11. Press Refresh with Enter. Verify the as-of time and focus. Optional failure check with Network offline, then online. Expect a warning with retained figures, then recovery. A missing report must never become zeroes.
12. Open Club in a second tab. Sign out there, check that the first loses protected figures, sign in again and reopen Overview. Expect a new authorized request. A hidden tab must reauthorize on restoration.
13. Navigate between Customers and Overview and use Back and Forward. Check dates and report contents. Reload starts empty except for the period preference. Reappearing private data after logout, repeated fresh fetches or disappearing values during an eligible refresh are regressions.

## Stage 2 midnight recovery

[Review finding 5115059733](https://github.com/MA-Hosni/ClickMenu/pull/119#discussion_r5115059733) confirmed on 4f21449. A minor functional defect could strand an open Overview at restaurant midnight. PostgreSQL returns its snapshot instant and next local midnight. The client adds that interval to dispatch time, conservatively including outbound time. The first sweep can therefore request a replacement while the server is still on day D. If delivery misses the replacement's deadline, the store must reject it.

The sweep had already cleared the previous midnight. The old failure branch dropped the response but installed no new deadline. With a controlled clock the original test saw two requests instead of three, even though the subscriber and session remained valid. There was no throttle or cancellation in that reproduction.

### Recovery rules

- Only a completed, already expired report starts backoff. Keep the existing scoped loading state without old data. Try after 500 ms, then after another 1000 ms if the first recovery also returns an expired result. This spans short dispatch skew without an immediate burst. After two attempts show the normal error and require explicit Refresh. A successful response ends this sequence.
- The existing store sweep includes per-entry recovery deadlines. A shared rate limit defers dispatch until the later deadline without spending the allowance. If a dispatched recovery itself receives 429, ordinary Retry-After and manual retry apply. No automatic retry on network errors, timeout, malformed data or server failure.
- Session expiry wins ties. Recheck ownership and the current controller before accepting any result. Last unsubscribe releases recovery after the existing same-commit grace period. Manual dispatch, mutation invalidation, pause, page restoration and termination supersede old work. Focus and overlapping readers cannot reset the budget.
- The 30-second freshness, five-minute retention and 12-entry policy remain unchanged. No new permanent timer, polling, additional session read or authentication contract.

### Controlled acceptance

Run `node --test tests/analytics/club-reads.test.mjs` in an installed checkout. Use the isolated production [performance setup](PERFORMANCE.md) with `npm run perf:baseline -- --probe --overview --midnight` for [browser acceptance](../../tests/perf/midnight.mjs). No host clock adjustment. Synthetic sales on 31 December 2025 and 1 January 2026 supply real daily aggregates from the local reporting endpoint. The browser controls the Tunis clock fields and response delivery. These are simulated dates and timings, not a hosted midnight.

| Elapsed browser ms | Observed in Chromium, Firefox and WebKit |
|---:|---|
| 0 | Today shows 4.250 TND |
| 1000 | First deadline clears day D and dispatches replacement |
| 1101 | Response misses its 1100 ms deadline. No old report or error |
| 1601 | One automatic read shows 8.250 TND and 4.250 TND only as the previous comparison |

No manual input after opening. Three reads including initial load. Chromium additionally covered exit, a session-change signal, shortened session expiry, manual supersession, exhaustion, rate limiting and Arabic mobile restoration. The [verification ledger](TEST_MATRIX.md#perf-01b1-stage-2) separates fresh and retained results.

### Comparable production runs

Local Windows production builds, headless Chrome, synthetic staff, isolated PostgreSQL 17, same corrected probe. Five batches of 20 fresh returns and eight secondary journeys without video. Times in ms, medians unless indicated. Delta compares Stage 2 to Stage 1. Some independent local checks overlapped. Small differences do not establish a speed change.

| Metric | Pre-B1 | Stage 1 | Stage 2 | Delta | n per build |
|---|---:|---:|---:|---:|---:|
| Fresh display | 189.0 | 14.1 | 14.1 | 0 | 100 |
| Fresh p95 | 194.9 | 21.6 | 14.7 | −6.9 | 100 |
| DOM gap | 175.7 | 0 | 0 | 0 | 100 |
| Fresh analytics requests / DB calls | 100 / 1700 | 0 / 0 | 0 / 0 | 0 / 0 | 100 |
| Including initial load and period setup | 125 / 2125 | 20 / 340 | 20 / 340 | 0 / 0 | 5 batches |
| Restored period | 193.4 | 10.95 | 11.05 | +0.10 | 32 |
| Unvisited period | 194.0 | 45.5 | 34.7 | −10.8 | 24 |
| Campaign page return | 196.85 | 13.75 | 13.90 | +0.15 | 8 |
| Stale display with 3000 ms delay | 3205 | 16.35 | 14.7 | −1.65 | 8 |

Across 100, 300, 1000 and 3000 ms injected delays, Stage 2 display medians were 15.7, 14.4, 14.15 and 14.7 ms. Runner completion medians were 160, 360, 1061 and 3064 ms. One read per stale return. No observed fresh gap or secondary fresh skeleton. At cycles 10 and 20 median nodes stayed at 1904 and listeners at 395. Post-collection heap was 8.19 and 8.33 MB. This short test cannot establish indefinite heap stability.

## PERF-01B1 Stage 3

The owner found a lifetime gap outside Club. [Stage 3](PERF-01B1-STAGE3.md) moves the existing read handle into the authenticated route slot. The prior timings above measure transitions within Club. A document reload, hidden page or changed generation still requires authorization. No other domain migrated.

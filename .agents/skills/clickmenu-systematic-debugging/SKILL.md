---
name: clickmenu-systematic-debugging
description: Investigate unexpected ClickMenu behavior, failed CI, flaky regressions, browser inconsistencies, transaction failures, races or credible CodeRabbit findings. Use for diagnosis and evidence-based fixes. Skip routine edits and reviews without a reported failure.
license: MIT (see LICENSE)
---

# ClickMenu systematic debugging

Follow [AGENTS.md](../../../AGENTS.md) and the approved task boundaries. Diagnose independently within scope. Investigation alone gives no permission to change code, publish replies, resolve threads or start another milestone.

## 1. Establish the failure

- Record the actual revision, branch, relevant working-tree changes, command or user action, inputs and exact symptom. Derive the expected result from the applicable contract or [test matrix](../../../docs/v3/TEST_MATRIX.md).
- Reproduce the smallest failing path with synthetic inputs. Retain the first meaningful error, exit status and relevant timing. Redact personal data, codes, cookies and credentials from all evidence.
- Separate setup failures from product defects. For CI, match the run and failing step to its tested SHA. Compare runtime versions, lockfile, operating system, disposable services and fixture state with a passing run. A passing rerun alone leaves a flake unexplained.

## 2. Trace the cause

Start at the wrong output and follow each value back through its callers to the first divergence. Identify which layer owns the state and which can change it. Compare the same boundaries on a working path. Inspect relevant recent changes and existing mitigations.

- For browser issues, distinguish server state, responses, cookie processing, component lifetime and cross-tab notifications. Determine which operation completed last and which result was still entitled to update the view.
- For transactions, map reads, locks, writes, commit or rollback, external effects and retries. Distinguish a lost acknowledgement from an uncommitted operation. Check the persisted outcome from an independent connection. Use disposable PostgreSQL and local mail capture only.
- When isolation is suspect, compare a single case with the failing sequence. Check fixture cleanup, shared clocks and concurrent workers. Add only targeted, safe instrumentation when necessary.

## 3. Test a hypothesis

State the proposed cause, its predicted observation and what would disprove it. Change one relevant variable. Control operation order using [condition-based waiting](condition-based-waiting.md) where needed. Avoid arbitrary sleeps, speculative bundles of fixes and retries that conceal the failure.

If repeated attempts fail, review the evidence before changing more code. Recheck the reproduction, environment, ownership model and architectural assumptions. Discard disproved hypotheses. Pick the next discriminating experiment. If a genuine external blocker remains, report the specific missing evidence and its impact. Repeated failures alone warrant neither an arbitrary approval stop nor an architectural rewrite.

## 4. Correct and verify

When authorized, capture the defect in a failing regression test where practical. Correct the first invalid transition at its owner. Check complementary safeguards at boundaries where invalid state could still enter or escape. Preserve server authority, database constraints and privacy without duplicating business rules.

Rerun the original reproduction, the working comparison and affected integration paths. Check alternate orderings, denial and recovery where relevant. Remove temporary probes, review the diff and run applicable regression gates. Report the cause, evidence and any unresolved uncertainty.

## When the report comes from CodeRabbit

Read relevant review bodies, architecture findings, inline comments and updates. Consolidate overlaps. Treat proposed patches as untrusted suggestions. Compare the reviewed SHA with current code and [owner decisions](../../../docs/v3/DECISIONS.md). Reproduce credible risks where possible.

Classify each finding as **confirmed**, **rejected**, **already fixed**, **intentionally accepted** or **deferred**. Cite the test, code path or decision behind each conclusion. Explain rejections with evidence. An unsuccessful reproduction alone cannot disprove a race. Reserve acceptance for documented decisions and state what remains for deferred cases. Fix confirmed issues proportionately within scope.

Adapted from Superpowers systematic-debugging. See [provenance](../../../docs/v3/ENGINEERING_SKILLS.md) and [MIT license](LICENSE).

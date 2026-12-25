---
name: clickmenu-tdd
description: Use test-first development when implementing ClickMenu application behavior or fixing material defects in business logic, authentication, membership, loyalty, database or financial workflows. Skip documentation, inventory, read-only investigation or review, and cosmetic-only changes.
license: MIT (see LICENSE)
---

# ClickMenu test-driven development

Prove one approved behavior per vertical slice. Follow [AGENTS.md](../../../AGENTS.md), including required reading. Stay within the owner's scope and Git permissions.

## Choose the proof

1. Find the requirement and observable invariant. Use relevant [acceptance cases](../../../docs/v3/TEST_MATRIX.md) where applicable. State what must remain true on success, rejection and retry.
2. Choose the narrowest boundary that can expose a real violation. Inspect the caller, existing tests, fixtures and [scripts](../../../package.json) first. Reuse established test boundaries without another approval round.
3. Pick a concrete counterexample. If an existing test misses it, extend coverage while preserving all prior assertions. For tricky fixtures or weak assertions, consult [Writing good tests](writing-good-tests.md).

## Run one red-green-refactor cycle

- **Red.** Write the smallest behavioral test that should fail. Run it against the current implementation. Confirm the observed failure matches the invariant violation. Resolve broken setup, missing dependencies or a mistaken expectation before proceeding. If it passes unexpectedly, check whether the behavior already works or the test misses the failing path.
- **Green.** Implement the smallest complete correction at the responsible boundary. Run the same test again. Check the original success path and relevant negative cases. Never relax a valid assertion to make a change pass.
- **Refactor.** Remove duplication introduced by this slice and clarify ownership within scope. Rerun the focused tests after cleanup. Continue with the next behavior without requiring checkpoint commits.

Preserve pre-existing work even when code predates its test. If conventional red-first proof is genuinely unavailable, explain why. Use evidence such as an isolated before/after comparison, characterization of existing behavior or a recorded browser reproduction. Identify exactly what that evidence proves and which failure remains unobserved.

## Match the boundary to the risk

- Use existing `node:test` suites for deterministic domain rules. Assert observable results with independent expected values, avoiding private helper calls or mock invocation counts as proof.
- Use disposable PostgreSQL for real constraints, lock ordering, atomic rollback and persisted effects. Coordinate concurrent staff requests on independent connections using barriers. Assert final committed state after both attempts settle.
- For financial changes verify integer millimes, immutable historical snapshots and exactly one financial effect after an idempotent retry. Test conflicting payloads and failures partway through the transaction against the [database contract](../../../docs/v3/DATABASE.md).
- Exercise authorization through the actual request boundary. Keep membership, administrator, tracking and table credentials independent. Verify an authenticated member gains no ordering authority from membership alone and a new party sees no previous-party data.
- Use existing Playwright fixtures for visible behavior, navigation and session transitions. Use local SMTP capture for email paths. Keep data synthetic, databases disposable and delivery isolated from real recipients.

Verify affected integrations and run all applicable repository and task-required gates on final source. Report failures, fixes and gaps.

Adapted from Superpowers test-driven-development. See [provenance](../../../docs/v3/ENGINEERING_SKILLS.md) and [MIT license](LICENSE).

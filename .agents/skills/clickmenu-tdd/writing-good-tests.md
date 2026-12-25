# Writing good tests

Name the break a test must catch. A useful name identifies the trigger and consequence, such as “retry after a lost response returns the same receipt without another charge”.

- **Exercise the real boundary.** Let a disposable database enforce uniqueness. A fake repository returning a conflict cannot show that two transactions cannot both win.
- **Choose independent expectations.** For an approved calculation, use hand-checked millime values at the rounding boundary. Reusing the production calculation to generate the expected result can hide the same error on both sides.
- **Check both outcomes.** A rejected request should return the expected safe response and leave no partial write. Follow with a valid request to detect a poisoned retry key or leaked lock.
- **Check sensitivity.** Identify a plausible broken implementation that would still pass. Strengthen the assertion or fixture to distinguish it. If necessary, demonstrate the failure in an isolated disposable copy without disturbing existing work.
- **Keep the regression.** Add the reproducer to the suite that owns the contract. Replace temporary probes with durable assertions and retain redacted evidence.

Adapted from Superpowers writing-good-tests.md under the [MIT license](LICENSE).

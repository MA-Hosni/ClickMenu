# Condition-based waiting

Make the event that permits progress explicit. Register the observer before triggering the action. Bound each wait and report the last safe state on timeout. Release barriers and close resources in cleanup even when an assertion fails.

| Risk | Deterministic experiment |
| --- | --- |
| Late browser response | Hold the older response in a Playwright route. Wait for the newer operation to finish, release the older result and assert the current visible state. Repeat in reverse order. |
| Competing staff writes | Hold the relevant lock in one disposable transaction. Start the second on another connection, confirm contention with a bounded observation, release the first and inspect both results and committed rows. |
| Expiration during a pending operation | Pause at the boundary, advance the controlled clock across the deadline and resume. Check just before and at expiry. |
| Flaky UI assertion | Wait for an observable state such as an enabled action or visible error using Playwright's retrying assertions. A completed request alone may precede rendering. |

Use elapsed time as the test input only when time itself is contractual. A timeout bounds the experiment and cannot establish that an event occurred.

Adapted from Superpowers condition-based-waiting.md under the [MIT license](LICENSE).

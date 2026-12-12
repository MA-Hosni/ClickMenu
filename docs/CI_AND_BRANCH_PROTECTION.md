# CI and branch protection

The `CI` workflow runs on pull requests targeting `main` and pushes to `main`. Configure the repository's `main` branch protection or ruleset to require these exact GitHub Actions check names:

- `quality`
- `postgres-integration`

Remove stale or phantom required checks that no longer appear in the workflow; they can block merges indefinitely. If a workflow job is renamed, update the required check list at the same time. A required approval count of zero is compatible with this policy when the owner handles review separately; repository settings determine whether human review is required.

`quality` installs with `npm ci`, checks that `package-lock.json` stays unchanged, and runs TypeScript checking, ESLint, unit tests, the production build, `npm audit --omit=dev`, and patch whitespace checks. The production build receives only non-secret placeholder database and origin configuration. It does not connect to an application database.

`postgres-integration` runs the tracking recovery, transaction, dine-in order, catalog review, and image lifecycle harnesses against disposable PostgreSQL 17 containers created by the tests. These suites generate their own test credentials and do not use production or developer database URLs.

The full `npm audit` includes development dependencies and runs separately from the required checks. CI runs `npm audit --omit=dev`. The local Chromium checkout suite is available separately through `npm run test:browser:checkout`. It is outside the required Actions jobs.

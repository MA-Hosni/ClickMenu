# GitLab verification

[Pipeline configuration](../.gitlab-ci.yml) supplements [GitHub Actions](../.github/workflows/ci.yml). Follow the [dual remote workflow](DUAL_REMOTE_WORKFLOW.md). No deployment or cross-host credentials. Draft and regular MRs, default branch pushes, pushes without an MR and explicit web branch runs qualify. The workflow suppresses duplicate push pipelines for open MRs. Jobs are interruptible and cache only npm downloads by lockfile.

Follow [two-stage delivery](DUAL_REMOTE_WORKFLOW.md#two-stage-delivery). Record the initial pipeline URL, ID, SHA and available status once and stop. Inspect completed jobs, both security reports and review findings only on explicit owner continuation. Corrections restart this boundary.

## Test stage

- **quality** (30 min) runs Node 26 on Debian, npm ci, unchanged lockfile, typecheck, lint, all unit tests including disposable Git, synthetic production build, production audit and whitespace. Full history permits MR diff base or previous push SHA. With no previous SHA use the default branch merge base, or the parent / empty tree on main.
- **postgres-integration** (40 min) uses the same install, Chrome stable via Playwright, util-linux for the Linux bootstrap and Docker inside the ephemeral privileged [small Linux runner](https://docs.gitlab.com/ci/runners/hosted_runners/linux/). Set DOCKER_DRIVER=vfs because nested overlay mounts failed on the hosted runner. A private Unix socket and daemon in the job keep dynamic PostgreSQL 17 ports on the harness loopback. Never mount the host socket. Suites remove containers, the exit trap stops Docker and runner teardown discards the VM. No hosted database, real Gmail or Ably. Keep production variables out of project and group CI settings.
- **semgrep-sast** (15 min) and **secret_detection** (15 min) use the official [SAST](https://docs.gitlab.com/user/application_security/sast/) and [pipeline secret detection](https://docs.gitlab.com/user/application_security/secret_detection/pipeline/) templates. Both override optional failure. JS/TS sources including server routes, authentication, database, accounting and scripts are in scope, excluding generated output and dependencies. Analyzer rules, supported extensions and depth limit coverage. This does not prove every file or secret format was recognized. Secret detection follows template commit ranges, not full history. For a one-off web run select the history input as described in [security verification](SECURITY.md).

## Verify stage

**security-reports** (5 min) needs both scanner artifacts. Check the job counts and privately inspect gl-sast-report.json and gl-secret-detection-report.json in their respective jobs. Developer access, three-day expiry subject to GitLab latest-success retention. Never copy raw findings into logs or discussion. Missing, malformed or unsuccessful scans fail verification. The two reviewed Password in URL hits in b367246 (CI lines 50 and 51) are synthetic localhost build placeholders. Count these exact historical matches without blocking. Current builds omit credentials. Any other possible secret or unreviewed High/Critical SAST finding blocks even if confidence is absent. See the [review register](SECURITY_REVIEW.md). Scanner success alone says nothing about finding counts.

Free scanning and reviewer discussions do not guarantee paid dashboards, enforced approvals or Duo review. No dependency on trial entitlements. [Native dependency scanning](https://docs.gitlab.com/user/application_security/dependency_scanning/) requires Ultimate. npm audit --omit=dev remains mandatory. Never automatically fix dependencies.

## Reproduction and diagnosis

Use a clean clone with no application environment files or credentials, Node 26, Docker and local Chrome. Run the quality commands in order with the build-only placeholders in the YAML. For integration use PowerShell with Docker running.

```powershell
$env:CLICKMENU_TEST_CHROME = '1'
foreach ($suite in 'tracking-recovery','transactions','dine-in-orders','catalog-review','image-lifecycle','schema') {
  npm run "test:integration:$suite"
  if ($LASTEXITCODE) { throw $suite }
}
```

Use GitLab Pipeline Editor validation and inspect jobs by SHA. For pending jobs check verification notices, runner tags and namespace compute quota first. Check Docker startup, published ports, Chrome and script availability before diagnosing test failures. Keep loopback guards intact. Distinguish scanner infrastructure failures from blocked findings. Reproduce report validation with both private files outside Git and the [report checker](../scripts/security-reports.mjs). Review summed runner minutes in usage quotas before manual runs. The five repository job ceilings total 105 job minutes. Pipeline 3249115879 used 9m26s for these jobs and 3m32s for profile jobs. Estimate about 13 runner minutes per similar run before quota factors. The initial namespace quota showed 0 of 400 minutes used. During the existing Ultimate trial, GitLab also injected an application-security-testing stage with dependency, advanced SAST and secret detection profiles. These separate jobs consume additional minutes. They are managed outside this file and their artifacts are excluded from the repository jobs. Avoid rerunning account blocks, adding paid compute or moving full release journeys into every push. GitHub billing and Vercel checks are independent.

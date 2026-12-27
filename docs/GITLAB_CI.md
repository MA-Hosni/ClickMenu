# GitLab security verification

[GitHub Actions](../.github/workflows/ci.yml) runs quality and all six PostgreSQL integration suites on pull requests to main and pushes to main. Keep both jobs mandatory. If GitHub is unavailable, report the gap and hold acceptance. Keep production credentials out of CI.

## Run once for the candidate

1. Follow the [dual remote workflow](DUAL_REMOTE_WORKFLOW.md). Routine pushes, main syncs, tags and merge request events do not start the [repository pipeline](../.gitlab-ci.yml). Check for independently managed security policies before estimating costs.
2. On the final synchronized candidate or after a relevant correction, check remaining compute and existing runs for that SHA. In GitLab choose **Build → Pipelines → New pipeline**, select the feature branch, keep **secret-scan** at **incremental** and run once. Use a branch with this configuration. Older branches retain their previous triggers.
3. Record the branch, SHA, pipeline URL and initial status once and stop. Resume on owner continuation. Before merge require a successful scan and private report review for the exact candidate SHA. Reject missing, stale, incomplete or failed results. Check the analyzer log for the feature branch merge base and scanned commit range. Full Git history is requested for secret detection.
4. Run separately on synchronized main when refreshing the comparison baseline. A branch run may lack MR widgets. Use pipeline artifacts and the last reviewed baseline directly. Check actual job minutes including profiles. The three configured job timeouts total 35 minutes, not a usage estimate. Namespace profiles can consume additional minutes.

## Test stage

- **semgrep-sast** (15 min) and **secret_detection** (15 min) use the official [SAST](https://docs.gitlab.com/user/application_security/sast/) and [pipeline secret detection](https://docs.gitlab.com/user/application_security/secret_detection/pipeline/) templates. Both override optional failure. JS/TS sources including server routes, authentication, database, accounting and scripts are in scope, excluding generated output and dependencies. Analyzer rules, supported extensions and depth limit coverage. This does not prove every file or secret format was recognized. Secret detection follows template commit ranges, not full history. For a one-off web run select the history input as described in [security verification](SECURITY.md).

## Verify stage

**security-reports** (5 min) needs both scanner artifacts. Check the job counts and privately inspect gl-sast-report.json and gl-secret-detection-report.json in their respective jobs. Developer access, three-day expiry subject to GitLab latest-success retention. Never copy raw findings into logs or discussion. Missing, malformed or unsuccessful scans fail verification. The two reviewed Password in URL hits in b367246 (CI lines 50 and 51) are synthetic localhost build placeholders. One more exact historical match in 6d0f031 at docs/v3/OPERATIONAL_READINESS.md line 215 uses the same synthetic value. Count these exact historical matches without blocking. Any other possible secret or unreviewed High/Critical SAST finding blocks even if confidence is absent. See the [review register](SECURITY_REVIEW.md). Scanner success alone says nothing about finding counts.

Free scanning and reviewer discussions do not guarantee paid dashboards, enforced approvals or Duo review. No dependency on trial entitlements. [Native dependency scanning](https://docs.gitlab.com/user/application_security/dependency_scanning/) requires Ultimate. npm audit --omit=dev remains mandatory. Never automatically fix dependencies.

## Reproduction and diagnosis

Use a clean clone with no application environment files or credentials, Node 26, Docker and local Chrome. Run the quality commands in order with the build-only placeholders in the GitHub workflow. For integration use PowerShell with Docker running.

```powershell
$env:CLICKMENU_TEST_CHROME = '1'
foreach ($suite in 'tracking-recovery','transactions','dine-in-orders','catalog-review','image-lifecycle','schema') {
  npm run "test:integration:$suite"
  if ($LASTEXITCODE) { throw $suite }
}
```

Use GitLab Pipeline Editor validation and inspect jobs by SHA. For pending jobs check verification notices, runner tags and namespace compute quota first. Check Docker startup, published ports, Chrome and script availability before diagnosing test failures. Keep loopback guards intact. Distinguish scanner infrastructure failures from blocked findings. Reproduce report validation with both private files outside Git and the [report checker](../scripts/security-reports.mjs).

Namespace profiles may add Advanced SAST, dependency and additional secret scans. Inspect these separately. No paid services, cross-host credentials or deployments are configured here.

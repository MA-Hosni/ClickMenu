---
name: clickmenu-verification
description: Explicit final delivery check for ClickMenu. Reconcile requirements, the exact source snapshot, local verification, remote PR state and outstanding acceptance evidence when the user invokes this skill.
license: MIT (see LICENSE)
---

# ClickMenu delivery verification

Verification grants no permission to modify, publish, trigger reviews or deploy. Only the owner may merge. Never enable automatic merging.

## Establish what is being delivered

Record the base, branch, HEAD and working-tree status. Identify staged, unstaged and untracked changes, including pre-existing work. Compare the full intended diff with the authorized scope and acceptance criteria. Inspect every changed file for secrets, sensitive fixtures, unrelated changes, generated artifacts and inconsistent documentation. Check whitespace on the actual patch, including staged changes.

## Match claims to evidence

Use [AGENTS.md](../../../AGENTS.md), the owner's gates, [package scripts](../../../package.json) and [CI workflow](../../../.github/workflows/ci.yml). Preserve every mandatory gate. For documentation alone, check relevant links, metadata and consistency without adding unrelated application suites.

Run applicable checks on the final source with isolated resources. Read command output, exit codes, counts and skips. Record each gate separately as **passed**, **failed**, **skipped**, **unavailable** or **previous evidence**. Give reasons and the tested revision or working snapshot. After edits rerun affected checks. Never transfer a result to changed source without evidence.

- Separate TypeScript, ESLint, unit tests, disposable PostgreSQL integration, browser regressions, application E2E, production build and dependency audit.
- For a defect, confirm the original symptom and regression evidence. Distinguish automated assertions, rendered visual inspection and physical-device or restaurant acceptance.
- A build proves compilation and build checks. A Vercel check reports deployment status. Demonstrate application behavior independently and identify any physical acceptance still pending.

## Reconcile delivery

Recheck status and account for remaining files. If Git delivery was authorized, compare the tested tree with the commit, then verify local HEAD, remote branch and PR head match. Confirm the correct base and requested draft state. Match GitHub Actions to the latest head. Follow [two-stage delivery](../../../docs/DUAL_REMOTE_WORKFLOW.md#two-stage-delivery). After each publication inspect remote status once and stop. On explicit owner continuation inspect completed jobs, security reports and reviews. If any results are still pending, report them and stop without waiting or polling. Distinguish a PR merge test from the source commit. Report deployment checks separately.

Report gaps and risks. Never claim pending or unexecuted checks passed.

Adapted from Superpowers verification-before-completion. See [provenance](../../../docs/v3/ENGINEERING_SKILLS.md) and [MIT license](LICENSE).

# ClickMenu engineering skills

For delivery verification use the [dual remote workflow](../DUAL_REMOTE_WORKFLOW.md). Report local gates, GitHub Actions, Vercel and [GitLab jobs and security reports](../GITLAB_CI.md) separately for the verified SHA.

These repository-local techniques support [AGENTS.md](../../AGENTS.md) and the owner's approved contracts. They grant no permissions and do not change commercial decisions, Git workflow or required reading. Consult this inventory when maintaining tooling.

The owner's [two-stage delivery](../DUAL_REMOTE_WORKFLOW.md#two-stage-delivery) controls the timing of clickmenu-verification. Wait for all local checks. Inspect remote status once after publication and stop. Complete the remaining CI, security and review verification on explicit owner continuation only.

## Choosing guidance

Codex can select a relevant skill from its description or accept an explicit `$name`. Selection is model-dependent. Only the verification skill below requires explicit invocation. Load supporting material as needed.

| Local skill | Use |
| --- | --- |
| [karpathy-guidelines](../../.agents/skills/karpathy-guidelines/SKILL.md) | Narrow scope, surface assumptions and define success. |
| [frontend-design](../../.agents/skills/frontend-design/SKILL.md) | Establish visual direction for new UI within the approved design. |
| [impeccable](../../.agents/skills/impeccable/SKILL.md) | Review service workflows, layout and resilience using local references. |
| [vercel-react-best-practices](../../.agents/skills/vercel-react-best-practices/SKILL.md) | Examine React rendering, hydration and performance. |
| [web-design-guidelines](../../.agents/skills/web-design-guidelines/SKILL.md) | Review accessibility and interaction against the bundled rules. |
| [clickmenu-tdd](../../.agents/skills/clickmenu-tdd/SKILL.md) | Implement behavior and material fixes through red-green-refactor. |
| [clickmenu-systematic-debugging](../../.agents/skills/clickmenu-systematic-debugging/SKILL.md) | Investigate failures, races, flaky CI and credible review findings. |
| [clickmenu-verification](../../.agents/skills/clickmenu-verification/SKILL.md) | Explicitly reconcile final delivery evidence with scope and revision. |

Example requests

- `$clickmenu-tdd Cover the approved retry behavior before implementing it.`
- `$clickmenu-systematic-debugging Reproduce the reported delayed commit and classify the finding.`
- `$clickmenu-verification Check the final patch and distinguish current results from prior evidence.`

A confirmed regression may need diagnosis followed by TDD. Routine prose edits need neither. Frontend work can still use the existing design guidance.

## Provenance

The three ClickMenu skills are manual adaptations from [obra/superpowers](https://github.com/obra/superpowers) at [522986dabe61efd8bee711a6ffe30df679cf6195](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195). Each directory contains the upstream MIT license and copyright notice.

| Original directory and identifier | Local adaptation |
| --- | --- |
| [skills/test-driven-development](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195/skills/test-driven-development) | `clickmenu-tdd` adapts SKILL.md and [writing-good-tests.md](../../.agents/skills/clickmenu-tdd/writing-good-tests.md) for real transaction and browser evidence. Preserve existing work and allow explained alternative evidence. |
| [skills/systematic-debugging](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195/skills/systematic-debugging) | `clickmenu-systematic-debugging` incorporates root-cause-tracing.md and defense-in-depth.md into SKILL.md. Retains an adapted [condition-based-waiting.md](../../.agents/skills/clickmenu-systematic-debugging/condition-based-waiting.md). Adds review classification and replaces fixed stop counts with evidence-based reassessment. |
| [skills/verification-before-completion](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195/skills/verification-before-completion) | `clickmenu-verification` adapts SKILL.md for applicable gates and revision-specific reporting with [explicit-only policy](../../.agents/skills/clickmenu-verification/agents/openai.yaml). |

No upstream runtime, helper scripts, mandatory cross-skill calls, automatic Git operations or approval loops are included.

[skills-lock.json](../../skills-lock.json) records the four managed pins. [M06 installation notes](../v2/M06_SKILLS.md) document the fifth skill, Impeccable, a manual adaptation at `b19689d6f7b2b122e87f07d135100b2a0d0e1915`. Like Impeccable, the three adaptations are reproduced from Git and deliberately excluded from upstream hash tracking.

## Maintenance on Windows

Open the repository root in a fresh Codex session and check the skill picker. Restart if discovery is stale. An explicit-only skill can appear in the picker while absent from automatic context. Listing a skill or validating YAML does not prove the model chose or followed it. No Bash, global install or plugin is required.

For updates, review a new exact commit in isolated temporary staging. Compare the listed Markdown and LICENSE, adapt only relevant guidance, refresh the pin and preserve attribution. Review the diff, check links and run the bundled validator when available from PowerShell.

```powershell
$validator = Join-Path $HOME '.codex\skills\.system\skill-creator\scripts\quick_validate.py'
Get-ChildItem .agents/skills/clickmenu-* -Directory | ForEach-Object {
    python $validator $_.FullName
    if ($LASTEXITCODE -ne 0) { throw "Invalid skill $($_.Name)" }
}
```

To roll back, revert the dedicated tooling change through the normal review process, preserving subsequent handoff edits. Confirm the prior inventory and unchanged lockfile in a fresh session. No application or database rollback is needed.

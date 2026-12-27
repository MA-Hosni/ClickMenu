# One history on two hosts

GitHub is authoritative for pulls, owner merges, CodeRabbit and Vercel. GitLab project 90755032 adds review and [CI](GITLAB_CI.md). No automatic mirroring or second deployment. Run these PowerShell commands from the checkout with Git and Node 26. Authenticate independently through Git Credential Manager on each host. Never put credentials in URLs or CI.

## Two-stage delivery

**Stage 1.** Complete required local tests, builds, Git operations and authorized publication. Open or update one draft PR and one draft MR to main. Verify local HEAD, both branches and both review heads match, both bases are correct, main is untouched and automatic merge is off. Request GitLab Duo once only when confirmed included at no charge. Leave CodeRabbit triggering to the owner. For routine publication report GitLab security as awaiting manual execution. For a milestone candidate or relevant correction, run the [manual security pipeline](GITLAB_CI.md) once on the synchronized branch before acceptance. Inspect remote statuses once, record links, pipeline identifiers, exact SHAs and observed outcomes. Report missing checks as not yet observed and pending checks as pending. Disclose partial publication and attempt immediate safe repair. End the turn. No repeated checks, watches, sleeps, background monitoring or waiting on Vercel or reviews.

**Stage 2.** Only after explicit owner continuation, inspect completed GitHub and GitLab jobs, security artifacts, Vercel and reviewer findings for the published revision. If the candidate scan has not started, start it once, record its SHA and initial status and stop until the next continuation. Classify independently, reproduce defects, correct within authorization, verify locally and publish identical corrections to both existing reviews. Stop again after one initial inspection whenever new pipelines start. All security gates and owner-only merge rules remain in force.

## New checkout

```powershell
git clone https://github.com/MA-Hosni/ClickMenu.git
Set-Location ClickMenu
git remote -v
git remote add gitlab https://gitlab.com/clickmenu-group/ClickMenu.git
npm run git:fetch
npm run git:status
```

For existing clones skip clone and add only a missing remote. Check origin against the clone URL. Stop on unexpected destinations, including push overrides. The helper checks the exact HTTPS URLs. Keep one upstream on origin. The commands become available on main after the owner merges this change.

## Daily feature work

```powershell
npm run git:fetch
git switch feat/v3-m04-settlement-loyalty
npm run git:status
npm run git:sync
# Review, test and commit the intended changes locally.
npm run git:push
npm run git:status
```

Fetch refreshes both tracking namespaces without touching files. Status also fetches and compares local and remote commits. Sync fast-forwards a clean checkout from GitHub and can push that GitHub tip to a lagging GitLab. Local commits ahead stay local until push. Use `npm run git:push -- --publish` only for deliberate first publication, including a missing GitLab branch after a partial first push. Check both review heads, GitHub checks, Vercel and GitLab jobs and reports for that SHA.

## Recovery

Two pushes cannot be atomic. If GitHub fails, GitLab is untouched. On any uncertain outcome rerun status. Preserve successful updates. Correct connectivity or permissions and retry the same command with the same HEAD. If GitHub already has the intended commit, sync can catch up an existing GitLab branch. For a missing GitHub branch with GitLab history, local divergence or unique GitLab commits, stop and review with the owner.

```powershell
$b = git branch --show-current
git log --graph --left-right --oneline "origin/$b...gitlab/$b"
git log --graph --left-right --oneline "origin/$b...HEAD"
```

Preserve both histories for review on GitHub. Never force, reset, blindly pull twice or merge independently on GitLab.

## After the owner merges on GitHub

```powershell
git switch main
git fetch origin
git merge --ff-only origin/main
npm run git:sync-main
npm run git:status
```

The first merge introduces the npm helper itself. Fetch and fast-forward local main before invoking it. Afterward the same sequence remains safe. The helper checks ancestry, fast-forwards local main and copies the exact GitHub main commit to GitLab. Even after a squash, never recreate the squash or push the feature tip to main. If protected, an owner already permitted to push must run the same command. If nobody is permitted, report the block and retain protection. After verifying identical main SHAs, close any redundant open GitLab MR without merging and link the GitHub merge.

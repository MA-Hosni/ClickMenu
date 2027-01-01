# GitHub delivery

Use `origin` for [ClickMenu](https://github.com/MA-Hosni/ClickMenu). Check `git remote get-url origin`, `git status -sb` and `git fetch origin` before work. Preserve local edits. For a correction, use the existing PR branch.

## Two-stage delivery

1. Run the applicable [local checks](../AGENTS.md#tests-and-validation). Inspect the diff and commit only intended changes. When authorized, publish with `git push -u origin HEAD` from the feature branch. Open or update the draft PR. Compare `git rev-parse HEAD`, the remote feature tip and the PR head. Inspect Actions, deployment status and review activity once. Record missing or pending results and stop without polling.
2. On explicit owner continuation, verify the exact revision and base, both Actions jobs, deployment outcome and reviewer findings. Distinguish a merge-test run from the source head and an ignored preview from a deployment. Follow the [security checks](SECURITY.md). Reproduce findings before changing code. Repeat stage 1 after publishing corrections.

Only the owner may merge. Never enable automatic merging, force-push or push to main. After the owner merges, update a clean local main with:

```sh
git fetch origin
git switch main
git merge --ff-only origin/main
git status -sb
```

If the fast-forward fails, inspect the divergence and preserve local commits.

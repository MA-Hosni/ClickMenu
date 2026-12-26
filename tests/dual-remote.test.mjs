import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { synchronize } from "../scripts/dual-remote.mjs"

function setup(t) {
  const cwd = mkdtempSync(join(tmpdir(), "dual git "))
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 5 }))
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: "pipe" }).trim()
  const urls = {}
  git("init", "-b", "main")
  git("config", "user.name", "Fixture")
  git("config", "user.email", "git@example.invalid")
  git("config", "commit.gpgsign", "false")
  const commit = (name) => {
    git("commit", "--allow-empty", "-m", name)
    return git("rev-parse", "HEAD")
  }
  const base = commit("base")
  for (const name of ["origin", "gitlab"]) {
    urls[name] = join(cwd, ".git", name + ".git").replaceAll("\\", "/")
    git("init", "--bare", "-b", "main", urls[name])
    git("remote", "add", name, urls[name])
    git("push", name, "main")
  }
  const tip = (name, branch = "feat/test") =>
    git("ls-remote", name, "refs/heads/" + branch).split("\t")[0]
  const output = []
  const run = (...args) => {
    output.length = 0
    synchronize(args, cwd, urls, (line) => output.push(line))
    return output.join("\n")
  }
  git("switch", "-c", "feat/test")
  return { git, commit, base, tip, run, cwd, urls, output }
}

test("explicit first publication, equal tips, local ahead and repeat", (t) => {
  const { run, git, commit, tip } = setup(t)
  assert.match(run("status"), /missing/)
  assert.throws(() => run("push"), /publish/)
  run("push", "--publish")
  assert.equal(
    git("rev-parse", "--abbrev-ref", "@{upstream}"),
    "origin/feat/test"
  )
  assert.match(run("status"), /synchronized/)
  const next = commit("next")
  assert.match(run("status"), /local ahead 1/)
  run("push")
  run("sync")
  assert.equal(tip("origin"), next)
  assert.equal(tip("gitlab"), next)
})

test("a GitHub-only branch needs explicit publication and is never overwritten", (t) => {
  const { git, run, base, tip } = setup(t)
  git("push", "origin", "HEAD:feat/test")
  assert.match(run("status"), /GitLab missing/)
  assert.throws(() => run("push"), /publish/)
  run("push", "--publish")
  assert.equal(tip("gitlab"), base)
  assert.equal(tip("origin"), base)
})

test("fast-forward from GitHub and recover after partial rejection", (t) => {
  const { git, run, commit, tip, base, urls } = setup(t)
  run("push", "--publish")
  const next = commit("next")
  const hook = join(urls.gitlab, "hooks", "pre-receive")
  writeFileSync(hook, "#!/bin/sh\nexit 1\n", { mode: 0o755 })
  assert.throws(() => run("push"), /partial.*gitlab/i)
  assert.equal(tip("origin"), next)
  assert.equal(tip("gitlab"), base)
  rmSync(hook)
  assert.match(run("status"), /GitHub ahead/)
  run("sync")
  assert.equal(tip("gitlab"), next)
  git("switch", "-c", "other")
  const remote = commit("remote")
  git("push", "origin", "HEAD:feat/test")
  git("switch", "feat/test")
  assert.match(run("status"), /behind 1/)
  run("sync")
  assert.equal(git("rev-parse", "HEAD"), remote)
  assert.equal(tip("gitlab"), remote)
})

test("GitLab unique history, divergent remotes and divergent local stay untouched", (t) => {
  const { git, run, commit, tip, base } = setup(t)
  run("push", "--publish")
  git("switch", "-c", "other")
  const lab = commit("lab")
  git("push", "gitlab", "HEAD:feat/test")
  git("switch", "feat/test")
  assert.match(run("status"), /GitLab ahead/)
  assert.throws(() => run("sync"), /GitLab/)
  const local = commit("local")
  assert.throws(() => run("push"), /GitLab/)
  assert.equal(tip("origin"), base)
  git("switch", "main")
  const hub = commit("hub")
  git("push", "origin", "HEAD:feat/test")
  git("switch", "feat/test")
  assert.match(run("status"), /diverged/)
  assert.throws(() => run("sync"), /diverged/)
  assert.equal(tip("gitlab"), lab)
  assert.equal(tip("origin"), hub)
  assert.equal(git("rev-parse", "HEAD"), local)
})

test("dirty, detached, missing, misdirected and unreachable remotes fail safely", (t) => {
  const { git, run, urls, cwd, output } = setup(t)
  run("push", "--publish")
  writeFileSync(join(cwd, "edit"), "keep")
  assert.match(run("status"), /dirty/)
  assert.throws(() => run("sync"), /dirty/)
  assert.throws(() => run("push"), /dirty/)
  git("switch", "--detach")
  assert.throws(() => run("sync"), /detached/)
  git("switch", "feat/test")
  git("remote", "set-url", "--push", "gitlab", urls.origin)
  assert.throws(() => run("fetch"), /identity/)
  git("remote", "remove", "gitlab")
  assert.throws(() => run("fetch"), /gitlab/)
  urls.gitlab += "-unreachable"
  git("remote", "add", "gitlab", urls.gitlab)
  assert.throws(() => run("status"), /fetch/)
  assert.doesNotMatch(output.join(" "), /missing/)
})

for (const mode of ["--squash", "--no-ff"])
  test("main only follows owner " + mode, (t) => {
    const { git, run, commit, tip, base } = setup(t)
    commit("feature")
    assert.throws(() => run("sync-main"), /main/)
    git("switch", "-c", "owner", "main")
    git("merge", mode, "feat/test")
    const merged =
      mode === "--squash" ? commit("squash") : git("rev-parse", "HEAD")
    git("push", "origin", "HEAD:main")
    git("switch", "main")
    assert.throws(() => run("push"), /main/)
    assert.throws(() => run("sync"), /main/)
    assert.equal(tip("gitlab", "main"), base)
    run("sync-main")
    run("sync-main")
    assert.equal(tip("gitlab", "main"), merged)
    assert.equal(git("rev-parse", "HEAD"), merged)
    commit("unpublished")
    assert.throws(() => run("sync-main"), /main/)
    assert.equal(tip("origin", "main"), merged)
  })

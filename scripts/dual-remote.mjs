import { spawnSync } from "node:child_process"

const destinations = {
  origin: "https://github.com/MA-Hosni/ClickMenu.git",
  gitlab: "https://gitlab.com/clickmenu-group/ClickMenu.git",
}

function fail(message) {
  throw new Error(message)
}

// Tests substitute two local bare repositories. CLI destinations are fixed.
export function synchronize(
  args,
  cwd = process.cwd(),
  urls = destinations,
  log = console.log
) {
  const [action, flag] = args
  if (
    !["status", "fetch", "sync", "sync-main", "push"].includes(action) ||
    (args.length > 1 &&
      !(args.length === 2 && action === "push" && flag === "--publish"))
  )
    fail("Expected status, fetch, sync, sync-main or push [--publish]")
  function git(...argv) {
    const result = spawnSync("git", argv, {
      cwd,
      encoding: "utf8",
      windowsHide: true,
    })
    if (result.error || result.status === null) fail("Cannot run Git")
    return result
  }
  function read(...argv) {
    const r = git(...argv)
    if (r.status) fail("Git " + argv[0] + " failed")
    return r.stdout.trim()
  }
  function optional(...argv) {
    const r = git(...argv)
    if (r.status === 1) return ""
    if (r.status) fail("Cannot read " + argv[0])
    return r.stdout.trim()
  }
  function verify(name) {
    for (const direction of [[], ["--push"]]) {
      const r = git("remote", "get-url", ...direction, "--all", name)
      if (r.status || r.stdout.trim() !== urls[name])
        fail(name + " remote identity missing or incorrect")
    }
    if (
      optional("config", "--bool", "--get", "remote." + name + ".mirror") ===
      "true"
    )
      fail("Unsafe mirror remote")
  }

  const remotes = ["origin", "gitlab"]
  const failed = []
  for (const name of remotes) {
    try {
      verify(name)
      if (
        git(
          "fetch",
          "--no-tags",
          "--prune",
          "--no-recurse-submodules",
          name,
          "refs/heads/*:refs/remotes/" + name + "/*"
        ).status
      )
        fail(name + " fetch failed (check authentication and network)")
      log(name + " fetched")
    } catch (error) {
      failed.push(error.message)
    }
  }
  if (failed.length) fail(failed.join("\n"))
  if (action === "fetch") return

  const ref = optional("symbolic-ref", "-q", "HEAD")
  if (!ref.startsWith("refs/heads/")) fail("Cannot synchronize detached HEAD")
  const branch = ref.slice("refs/heads/".length)
  const head = read("rev-parse", "HEAD")
  const dirty = !!read("status", "--porcelain")
  const upstream = read("for-each-ref", "--format=%(upstream)", ref)
  const expected = "refs/remotes/origin/" + branch
  const tip = (name) =>
    optional(
      "rev-parse",
      "--verify",
      "--quiet",
      "refs/remotes/" + name + "/" + branch
    )
  const hub = tip("origin"),
    lab = tip("gitlab")
  function compare(a, b, left, right) {
    if (!a || !b) return "missing"
    if (a === b) return "synchronized"
    const [ahead, behind] = read(
      "rev-list",
      "--left-right",
      "--count",
      a + "..." + b
    )
      .split(/\s+/)
      .map(Number)
    if (ahead && behind)
      return (
        "diverged (" + left + " ahead " + ahead + ", behind " + behind + ")"
      )
    return ahead
      ? left + " ahead " + ahead
      : right + " ahead " + behind + " (" + left + " behind " + behind + ")"
  }
  log(
    branch +
      " " +
      (dirty ? "dirty" : "clean") +
      " HEAD " +
      head +
      " upstream " +
      (upstream || "unset")
  )
  log(
    "GitHub " + (hub || "missing") + " " + compare(head, hub, "local", "GitHub")
  )
  log(
    "GitLab " + (lab || "missing") + " " + compare(head, lab, "local", "GitLab")
  )
  log("Remote comparison " + compare(hub, lab, "GitHub", "GitLab"))
  if (action === "status") return
  if (dirty) fail("Working tree dirty. Commit or preserve changes first.")
  if ((branch === "main") !== (action === "sync-main"))
    fail("Only sync-main on checked-out main can synchronize main")
  if (upstream && upstream !== expected)
    fail("Unexpected upstream. Inspect branch tracking.")
  if (!hub || !lab) {
    if (flag !== "--publish" || (!hub && lab))
      fail(
        "Missing branch. Review before first publication with push --publish."
      )
  }
  const ancestor = (a, b) =>
    git("merge-base", "--is-ancestor", a, b).status === 0
  if (lab && !ancestor(lab, hub))
    fail("GitLab has unique commits or diverged. Review both histories.")
  const pushing = action === "push"
  const target = pushing ? head : hub
  if (pushing && hub && !ancestor(hub, head))
    fail("GitHub ahead or diverged. Synchronize first.")
  if (!pushing && head !== hub) {
    if (ancestor(head, hub)) read("merge", "--ff-only", hub)
    else if (branch === "main" || !ancestor(hub, head))
      fail("Local " + branch + " ahead or diverged. Review manually.")
    else log("Local commits remain unpublished")
  }

  function publish(name, previous) {
    verify(name)
    if (previous !== target) {
      const r = git(
        "push",
        "--no-follow-tags",
        "--recurse-submodules=no",
        name,
        target + ":" + ref
      )
      if (r.status)
        fail(
          name +
            " push rejected or uncertain. " +
            (/protected branch/i.test(r.stderr)
              ? "Branch protection refused the update."
              : "Check permissions and network.")
        )
    }
    if (read("ls-remote", "--refs", name, ref) !== target + "\t" + ref)
      fail(name + " tip changed. Fetch and review.")
    log(name + " verified " + target)
  }
  try {
    publish("origin", pushing ? hub : target)
  } catch (error) {
    fail(error.message + " GitLab untouched. Check git:status before retry.")
  }
  try {
    publish("gitlab", lab)
  } catch (error) {
    fail(
      "Partial synchronization. GitHub verified. gitlab unverified. " +
        error.message +
        " Inspect git:status and retry git:" +
        args.join(" -- ") +
        "."
    )
  }
  if (read("ls-remote", "--refs", "origin", ref) !== target + "\t" + ref)
    fail("GitHub changed during publication. Check git:status before retry.")
  if (!upstream) read("branch", "--set-upstream-to=origin/" + branch, branch)
  log("Remotes synchronized. Local HEAD " + read("rev-parse", "HEAD"))
}

if (import.meta.main) {
  try {
    synchronize(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

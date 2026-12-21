import test from "node:test"
import assert from "node:assert/strict"
import { EventEmitter } from "node:events"
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { ownerDownloads } from "./owner-downloads.mjs"

test("private owner exports survive context cleanup, reject foreign paths and never overwrite", async t => {
  const root = await mkdtemp(path.join(tmpdir(), "owner-test-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const page = new EventEmitter()
  const base = "https://localhost:1234"
  const downloads = ownerDownloads(base, root)
  downloads.watch(page)
  const source = path.join(root, "temporary")
  await writeFile(source, "fixture")
  function emit(name, origin = base) {
    page.emit("download", { suggestedFilename: () => name, url: () => "blob:" + origin + "/id", path: () => source })
  }
  emit("../outside-qr.svg")
  emit("C:\\outside-qr.svg")
  emit("table-qr.svg", base + "5")
  emit("table-qr.html")
  emit("table-qr.svg")
  emit("table-qr.svg")
  emit("table-qr.pdf")
  await downloads.finish()
  await rm(source)
  const entries = await readdir(root)
  assert.equal(entries.length, 1)
  const directory = path.join(root, entries[0])
  const files = await readdir(directory)
  assert.deepEqual(files.map(name => path.extname(name)).sort(), [".pdf", ".svg", ".svg"])
  for (const name of files) assert.equal(await readFile(path.join(directory, name), "utf8"), "fixture")
})

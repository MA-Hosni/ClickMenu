import { randomUUID } from "node:crypto"
import { constants } from "node:fs"
import { copyFile, mkdtemp } from "node:fs/promises"
import { homedir } from "node:os"
import path from "node:path"

// Keep requested exports after Playwright removes its temporary context files.
// Never use page-controlled text as a path component.
export function ownerDownloads(base, home = homedir()) {
  let directory
  const pending = new Set()
  async function save(download) {
    const match = /^(?:[a-z0-9-]+)-qr\.(svg|pdf)$/.exec(download.suggestedFilename())
    if (!match || !download.url().startsWith("blob:" + base + "/")) return
    const file = await download.path()
    if (!file) throw Error()
    directory ??= mkdtemp(path.join(home, "ClickMenu-private-"))
    const destination = path.join(await directory, "table-" + randomUUID() + "." + match[1])
    await copyFile(file, destination, constants.COPYFILE_EXCL)
    console.log("Private table QR saved to", destination, "— delete when finished.")
  }
  return {
    watch(page) {
      page.on("download", download => {
        const job = save(download).catch(() => console.error("QR download failed. Please try again."))
        pending.add(job)
        void job.finally(() => pending.delete(job))
      })
    },
    async finish() { await Promise.all(pending) },
  }
}

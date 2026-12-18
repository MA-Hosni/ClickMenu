// Local Windows owner testing only. No system trust-store or global configuration changes.
import { createHash, X509Certificate } from "node:crypto"
import { readFile, rm } from "node:fs/promises"
import { request } from "node:http"
import { createServer } from "node:https"
import { setDefaultCACertificates } from "node:tls"
import path from "node:path"
import { command } from "./lifecycle.mjs"

export async function localIngress(work, bind, signal) {
  const file = path.join(work, "loopback.key")
  const cert = await command("openssl", [
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1",
    "-keyout", file,
  ], 30000, signal)
  const key = await readFile(file)
  await rm(file)
  const spki = new X509Certificate(cert).publicKey.export({ type: "spki", format: "der" })
  const pin = createHash("sha256").update(spki).digest("base64")
  // Trust just this ephemeral certificate in this Node launcher and the disposable Chrome profile.
  setDefaultCACertificates([cert])
  let backend
  const proxy = createServer({ key, cert }, (req, res) => {
    if (!backend || req.headers.host !== host || !req.url.startsWith("/")) {
      res.writeHead(400).end()
      return
    }
    const headers = { ...req.headers }
    for (const name of Object.keys(headers))
      if (name.startsWith("x-forwarded-") || name === "forwarded") delete headers[name]
    const upstream = request({
      hostname: "127.0.0.1", port: backend, method: req.method, path: req.url,
      headers: { ...headers, "x-real-ip": req.socket.remoteAddress,
        "x-forwarded-proto": "https", "x-forwarded-host": host, "x-forwarded-port": String(port) },
    }, reply => {
      res.writeHead(reply.statusCode, reply.headers)
      reply.pipe(res)
    })
    res.on("close", () => upstream.destroy())
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502)
      res.end()
    })
    req.pipe(upstream)
  })
  const port = await bind(proxy, 0)
  const host = "127.0.0.1:" + port
  return {
    url: "https://" + host,
    args: ["--ignore-certificate-errors-spki-list=" + pin],
    forward(port) { backend = port },
    close() {
      backend = undefined
      proxy.close()
      proxy.closeAllConnections()
    },
  }
}

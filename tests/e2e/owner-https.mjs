// Local Windows owner testing only. No system trust-store or global configuration changes.
import { createHash, randomBytes, X509Certificate } from "node:crypto"
import { tmpdir } from "node:os"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { request } from "node:http"
import { createServer } from "node:https"
import { setDefaultCACertificates } from "node:tls"
import path from "node:path"
import { command } from "./lifecycle.mjs"

// A single disposable issuer for the optional USB rehearsal. Destroy its signing
// key before offering the public certificate. Never install or forward anything.
export async function androidCertificate(work, signal) {
  const scratch = await mkdtemp(path.join(tmpdir(), "clickmenu-usb-"))
  const issuer = path.join(scratch, "issuer.key")
  const root = path.join(scratch, "issuer.pem")
  const request = path.join(scratch, "leaf.csr")
  const key = path.join(scratch, "leaf.key")
  const run = (...args) => command("openssl", args, 30000, signal)
  const generate = ["-newkey", "rsa:2048", "-nodes", "-sha256"]
  const name = "ClickMenu USB " + randomBytes(6).toString("hex")
  const file = path.join(work, "ClickMenu-USB.crt")
  try {
    await run("req", "-x509", ...generate, "-days", "1", "-subj", "/CN=" + name,
      "-addext", "basicConstraints=critical,CA:TRUE,pathlen:0",
      "-addext", "keyUsage=critical,keyCertSign,cRLSign",
      "-addext", "nameConstraints=critical,permitted;IP:127.0.0.1/255.255.255.255,excluded;DNS:.",
      "-keyout", issuer, "-out", root)
    await run("req", "-new", ...generate, "-subj", "/CN=127.0.0.1",
      "-addext", "subjectAltName=IP:127.0.0.1", "-addext", "basicConstraints=critical,CA:FALSE",
      "-addext", "extendedKeyUsage=serverAuth", "-keyout", key, "-out", request)
    const cert = await run("x509", "-req", "-in", request, "-CA", root, "-CAkey", issuer,
      "-set_serial", "1", "-days", "1", "-sha256", "-copy_extensions", "copy")
    const ca = await readFile(root, "utf8")
    await writeFile(file, ca, { flag: "wx" })
    return { cert, ca, key: await readFile(key), file, name }
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 5 })
  }
}

async function desktopCertificate(work, signal) {
  const file = path.join(work, "loopback.key")
  const cert = await command("openssl", [
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1",
    "-keyout", file,
  ], 30000, signal)
  const key = await readFile(file)
  await rm(file)
  return { key, cert, ca: cert }
}

export async function localIngress(work, bind, signal, usb = false) {
  const credentials = await (usb ? androidCertificate : desktopCertificate)(work, signal)
  const { key, cert, ca } = credentials
  if (usb) {
    console.log("Temporary USB test issuer:", credentials.name)
    console.log("Public certificate only:", credentials.file)
    console.log("Verify SHA-256:", new X509Certificate(ca).fingerprint256)
    console.log("No phone connected or port forwarded. Follow the USB guide and remove test trust afterwards.")
  }
  const spki = new X509Certificate(cert).publicKey.export({ type: "spki", format: "der" })
  const pin = createHash("sha256").update(spki).digest("base64")
  // Trust just this ephemeral certificate in this Node launcher and the disposable Chrome profile.
  setDefaultCACertificates([ca])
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

import assert from "node:assert/strict"
import { createServer } from "node:net"
import { once } from "node:events"

const controls = new Map()
export function nextReply(port,reply) {
  const queue = controls.get(port)
  assert.ok(queue)
  queue.push(reply)
}
// One loopback-only SMTP sink. Keep synthetic MIME in this process only.
export async function capture() {
  const messages = []
  const replies = []
  const sockets = new Set()
  const server = createServer(socket => {
    sockets.add(socket)
    socket.on("close", () => sockets.delete(socket))
    socket.on("error", () => socket.destroy())
    const reply = replies.shift() ?? 250
    if (reply === "timeout") return
    socket.write("220 localhost ESMTP\r\n")
    let buffer = "", data = null
    socket.on("data", chunk => {
      buffer += chunk.toString()
      while (buffer.includes("\r\n")) {
        const line = buffer.slice(0, buffer.indexOf("\r\n"))
        buffer = buffer.slice(line.length + 2)
        if (data !== null) {
          if (line !== ".") { data += line + "\r\n"; continue }
          messages.push(data)
          data = null
          if (reply === "disconnect") return socket.destroy()
          socket.write(reply + " result\r\n")
        } else if (line === "DATA") {
          data = ""
          socket.write("354 start\r\n")
        } else if (line === "QUIT") socket.end("221 bye\r\n")
        else socket.write("250 localhost\r\n")
      }
    })
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const port=String(server.address().port)
  controls.set(port,replies)
  return { messages, replies, port, close() {
    controls.delete(port)
    for (const socket of sockets) socket.destroy()
    server.close()
  } }
}

export function content(mime, kind) {
  const part = mime.split("Content-Type: text/" + kind)[1]
  assert.ok(part)
  const [headers, ...body] = part.split("\r\n\r\n")
  const raw = body.join("\r\n\r\n").split("\r\n--")[0]
  return /encoding: base64/i.test(headers) ? Buffer.from(raw, "base64").toString() : raw
}

export function digits(message) {
  const code = content(message, "plain").match(/\b[0-9]{6}\b/)?.[0]
  assert.ok(code && content(message, "html").includes(code))
  return code
}

// A stand-in engine: speaks the JSON-lines pipe on stdio. The mode picks how it behaves or misbehaves.
const mode = process.argv[2]
const held = []
let buffer = ""
if (mode === "crash") {
  process.stderr.write("boom: the engine could not open its database")
  process.exit(3)
}
if (mode === "stubborn") process.on("SIGTERM", () => {})
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buffer += chunk
  for (let end = buffer.indexOf("\n"); end >= 0; end = buffer.indexOf("\n")) {
    const request = JSON.parse(buffer.slice(0, end))
    buffer = buffer.slice(end + 1)
    const reply = (body) => process.stdout.write(JSON.stringify({ version: 1, request_id: request.request_id, ...body }) + "\n")
    if (mode === "silent") continue
    if (mode === "exit-on-request") process.exit(3)
    if (mode === "error") reply({ error: { code: "not_found" } })
    if (mode === "failed-step") reply({ error: { code: "unavailable", reason: "preview_failed" } })
    if (mode === "echo-reversed") {
      held.push(() => reply({ ok: { type: "echo", operation: request.operation } }))
      if (held.length === 2) held.reverse().forEach((send) => send())
    }
    // Sends back the whole request line it received.
    if (mode === "echo-line") reply({ ok: { type: "echo", line: request } })
    // Answers get_status; on stop, "serve" exits cleanly, "ignore-stop" keeps running, "stubborn" also ignores SIGTERM.
    // Answers get_status, and exits at the request to stop without replying to it.
    if (mode === "exit-on-stop") {
      if (request.operation === "stop") process.exit(0)
      reply({ ok: { type: "status", status: { state: "running" } } })
    }
    // A crash: "serve" engines die on this request, with what a crashing engine prints.
    if (mode === "serve" && request.operation === "die") {
      process.stderr.write("boom: the engine fell over")
      process.exit(7)
    }
    if (mode === "serve" || mode === "ignore-stop" || mode === "stubborn") {
      if (request.operation === "stop") {
        reply({ ok: { type: "stopping" } })
        if (mode === "serve") process.exit(0)
      } else reply({ ok: { type: "status", status: { state: "running" } } })
    }
  }
})

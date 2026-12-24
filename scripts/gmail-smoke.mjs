import { createRequire } from "node:module"

const load = createRequire(import.meta.url)
const [intent, recipient, language, ...extra] = process.argv.slice(2)
if (intent !== "--send-real" || !recipient || !["en", "fr", "ar"].includes(language) || extra.length ||
    process.env.CLUB_SMTP_CAPTURE_PORT !== undefined) {
  console.error("Require --send-real, one controlled recipient and en, fr or ar. Disable capture first.")
  process.exitCode = 1
} else {
  try {
    // A standalone owner invocation has no Next runtime to set this default.
    process.env.NODE_ENV ??= "development"
    const { sender } = load("../features/communications/smtp.ts")
    const { template } = load("../features/communications/templates.ts")
    const { emailIdentity } = load("../features/members/identity.ts")
    const address = emailIdentity(recipient).email
    const send = sender()
    const letter = template("login", language, "TEST · " + process.env.EMAIL_FROM_NAME)("000000")
    const outcome = await send(address, { ...letter, subject: "[TEST · ClickMenu] " + letter.subject })
    if (outcome !== "sent") throw new Error()
    console.log("Test accepted by SMTP. Confirm receipt in the controlled inbox.")
  } catch {
    console.error("Test delivery unconfirmed. Check configuration and inbox before another attempt.")
    process.exitCode = 1
  }
}

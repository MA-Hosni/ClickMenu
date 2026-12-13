import { after } from "next/server"
import { dispatchSessions } from "../../features/realtime/outbox"
import { realtimeConfig } from "../../features/realtime/ably"

export function withDelivery(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    const response = await handler(request)
    if (response.ok && realtimeConfig()) after(() => dispatchSessions())
    return response
  }
}

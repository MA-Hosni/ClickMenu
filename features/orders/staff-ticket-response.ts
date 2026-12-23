// Earlier staff clients reject the entire response if a ticket has an extra key.
// Opt in through a header so updated clients also work against older servers.
const header = "X-ClickMenu-Cancel-Reason";
export const staffTicketHeaders = { [header]: "1" };

export function staffTicketResponse<T extends { cancelReason?: string | null }>(request: Request, ticket: T): T {
  if (!("cancelReason" in ticket) || request.headers.get(header) === "1") return ticket;
  const legacy = { ...ticket };
  delete legacy.cancelReason;
  return legacy;
}

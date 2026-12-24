// Exercise the real subscription and navigation lifecycle without a provider.
export function createClient() {
  const stats = window.staffStats ??= { opened: 0, closed: 0, subscriptions: 0 };
  stats.opened++;
  const connection = {
    state: "connected",
    on(listener) {
      window.setConnection = state => {
        connection.state = state;
        listener();
      };
    },
  };
  const handlers = new Map();
  window.emitStaff = data => handlers.get(data.type)?.({ data });
  const channel = {
    state: "attached",
    on() {},
    async subscribe(name, handler) { handlers.set(name, handler); stats.subscriptions++; },
  };
  return { connection, channels: { get: () => channel }, close() { handlers.clear(); stats.closed++; window.staffClosed?.(stats.closed); } };
}

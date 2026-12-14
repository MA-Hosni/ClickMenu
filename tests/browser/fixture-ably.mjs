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
  const channel = {
    state: "attached",
    on() {},
    async subscribe() { stats.subscriptions++; },
  };
  return { connection, channels: { get: () => channel }, close() { stats.closed++; } };
}

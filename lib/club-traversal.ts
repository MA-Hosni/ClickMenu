// At window's target phase Chromium can invoke listeners in registration
// order even with capture. Install the dispatcher before router hydration.
// Only a mounted workspace owns a callback. No draft lives in history.
export const clubTraversal: { handle?: (event: PopStateEvent) => void } = {}

// Stamp before paint. A Back action can precede passive effects, leaving
// a visibly visited Menu entry without a position on Forward.
// Leave the URL (including any tracking fragment) and router fields intact.
export function markCustomerEntry() {
  if (("navigation" in window && window.navigation) ||
      Number.isSafeInteger(history.state?.memberPosition)) return
  history.replaceState({ ...history.state, memberPosition: history.length - 1 }, "")
}

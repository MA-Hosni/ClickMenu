// At window's target phase Chromium can invoke listeners in registration
// order even with capture. Install the dispatcher before router hydration.
// Only a mounted workspace owns a callback. No draft lives in history.
export const clubTraversal: { handle?: (event: PopStateEvent) => void } = {}

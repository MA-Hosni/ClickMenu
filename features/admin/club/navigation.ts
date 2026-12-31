export function followsLink(event: MouseEvent, target: string, download: boolean) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey ||
      event.metaKey || event.shiftKey || event.altKey || download) return false
  return ["", "_self", "_parent", "_top"].includes(target.toLowerCase())
}

export function leavesEditor(
  event: MouseEvent,
  destination: URL,
  current: URL,
  target: string,
  download: boolean
) {
  if (!followsLink(event, target, download)) return false
  if (!["http:", "https:"].includes(destination.protocol)) return false
  // A trailing empty fragment also stays in this document. A plain URL
  // without a fragment may reload it, even when path and search match.
  return !(destination.href.includes("#") &&
    destination.origin === current.origin &&
    destination.pathname === current.pathname &&
    destination.search === current.search)
}

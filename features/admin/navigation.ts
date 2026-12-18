export const adminEntry = "/admin/tables"

export function workspace(section: string) {
  switch (section) {
    case "restaurant":
    case "tables":
    case "orders":
    case "history":
      return section
    default:
      return "menu"
  }
}

export const adminEntry = "/admin/tables"

export function workspace(section: string) {
  switch (section) {
    case "restaurant":
    case "tables":
    case "orders":
    case "history":
    case "club":
      return section
    default:
      return "menu"
  }
}

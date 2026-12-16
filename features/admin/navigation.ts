export function adminEntry(operations: boolean) {
  return operations ? "/admin/tables" : "/admin/menu"
}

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

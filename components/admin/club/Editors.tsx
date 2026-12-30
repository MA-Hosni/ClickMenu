import { Birthday } from "./occasions/Birthday"
import { GiftComposer } from "./occasions/Gift"
import { Designer } from "./loyalty/Designer"

import { Button } from "@/components/ui/button"
import { Membership } from "./loyalty/Membership"

import { Library } from "./rewards/Library"
import { useDisplay } from "./Customers"
import { type View, values } from "./view"
import s from "./workspace.module.css"

export function Editors(view: View) {
  const { data, query, save } = view
  const { w, saved } = useDisplay(data)
  switch (query.section) {
    case "settings":
      return (
        <form
          data-edit=""
          className={s.identity}
          onSubmit={(e) => save({ action: "brand", ...values(e) })}
        >
          <div>
            <h2>{w("identity")}</h2>
            <p id="brand-help">{w("identityHelp")}</p>
          </div>
          <label>
            {w("brand")}
            <input
              name="brand"
              aria-describedby="brand-help"
              maxLength={64}
              defaultValue={data.config.brand ?? ""}
              placeholder={saved.settings.name}
            />
          </label>
          <Button type="submit">{w("publish")}</Button>
        </form>
      )
    case "loyalty":
      return (
        <Designer
          view={view}
          levels={<Membership key={data.config.revision} view={view} />}
        />
      )
    case "gift":
      return <GiftComposer view={view} />
    case "birthday":
      return <Birthday view={view} />
    case "rewards":
      return <Library view={view} birthday={<Birthday view={view} />} />
    default:
      return null
  }
}

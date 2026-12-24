import { cookies } from "next/headers"
import Club from "@/components/customer/club/Club"
import { readPublicRestaurantName } from "@/features/catalog/catalog-store"
import { getDb } from "@/db"
import { restaurantSettings } from "@/db/schema"

export const metadata = { title: "Club", referrer: "no-referrer" } as const

export default async function ClubPage() {
  const jar = await cookies()
  const [name, [settings]] = await Promise.all([
    readPublicRestaurantName(),
    getDb().select({ timezone: restaurantSettings.timezone }).from(restaurantSettings).limit(1),
  ])
  // A cookie is only a hint to reserve the private view until the API responds.
  return (
    <Club
      name={name}
      timeZone={settings?.timezone ?? "Africa/Tunis"}
      checkSession={jar.has("__Host-cm-member") || jar.has("cm-member")}
    />
  )
}

import { Menu } from "@base-ui/react/menu"
import { LogOut, UserRound } from "lucide-react"
import { useTheme } from "next-themes"
import { workspace } from "@/features/storefront/i18n/workspace"
import { club } from "@/features/storefront/i18n/club"
import type { Language } from "@/lib/types"
import s from "./club.module.css"

export default function AccountMenu({
  language,
  initials,
  busy,
  profile,
  logout,
}: {
  language: Language
  initials: string
  busy: boolean
  profile: () => void
  logout: () => void
}) {
  const t = workspace[language]
  const { theme, setTheme } = useTheme()
  return (
    <Menu.Root defaultOpen>
      <Menu.Trigger data-account="" className={s.avatar} aria-label={t.profile}>
        {initials}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className="z-50" align="end" sideOffset={6}>
          <Menu.Popup
            dir={language === "ar" ? "rtl" : "ltr"}
            className="min-w-48 rounded-2xl border bg-background p-2 shadow-lg"
          >
            <Menu.Item className={s.option} onClick={profile}>
              <UserRound size={18} />
              {t.profile}
            </Menu.Item>
            <Menu.Group>
              <Menu.GroupLabel className="block px-3 pt-2 text-sm text-muted-foreground">
                {t.theme}
              </Menu.GroupLabel>
              <Menu.RadioGroup value={theme} onValueChange={setTheme}>
                {(["system", "light", "dark"] as const).map((id) => (
                  <Menu.RadioItem key={id} className={s.option} value={id}>
                    {t[id]}
                    <Menu.RadioItemIndicator>✓</Menu.RadioItemIndicator>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Group>
            <Menu.Item disabled={busy} className={s.option} onClick={logout}>
              <LogOut size={18} />
              {club[language].logout}
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}

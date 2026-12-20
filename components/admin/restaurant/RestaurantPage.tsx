"use client"

import { ExternalLink } from "lucide-react"
import { useAdmin } from "@/features/admin/AdminProvider"
import { validPublicUrl, contactHref, contactKeys } from "@/features/catalog/catalog-validation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { CatalogFeedback } from "../layout/AdminPageContent"
import Ordering from "./Ordering"

export default function RestaurantPage() {
  const {
    user,
    loading,
    catalog,
    saved,
    updateCatalog,
    clearNotice,
    t,
    catalogUnavailable,
    dirty,
    saveUncertain,
    conflict,
    saving,
    saveCatalog,
    photoDrafts,
    priceDrafts,
  } = useAdmin()
  if (!user || loading) return null
  const copy = t.settings
  const values = catalog.settings
  const errors: Partial<Record<keyof typeof values, string>> = {
    name: values.name.trim() ? undefined : copy.nameError,
    publicUrl: validPublicUrl(values.publicUrl) ? undefined : copy.urlError,
  }
  for (const key of contactKeys) {
    const input = values[key]?.trim()
    if (input && !contactHref(key, input)) errors[key] = key === "phone" ? copy.phoneError : copy.profileError
  }
  const menuDraft =
    dirty &&
    (photoDrafts.size > 0 ||
      priceDrafts.size > 0 ||
      JSON.stringify(catalog.items) !== JSON.stringify(saved.items) ||
      JSON.stringify(catalog.categories) !== JSON.stringify(saved.categories))
  function field(key: keyof typeof values, label: string, maxLength: number) {
    const error = errors[key]
    const url = ["publicUrl", "facebook", "instagram", "tiktok"].includes(key)
    const control = {
      id: "profile-" + key,
      name: key,
      maxLength,
      value: values[key] ?? "",
      dir: url || key === "phone" ? "ltr" : "auto",
      "aria-invalid": !!error,
      "aria-describedby": error ? "error-" + key : key === "publicUrl" ? "url-help" : undefined,
      className:
        "mt-1.5 min-h-11 w-full rounded-md border border-admin-control aria-invalid:border-admin-error bg-admin-surface px-3 py-2 text-base md:text-sm",
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const value = e.currentTarget.value
        updateCatalog((current) => ({ ...current, settings: { ...current.settings, [key]: value } }))
        clearNotice()
      },
    }
    return (
      <div>
        <label className="font-medium" htmlFor={control.id}>
          {label}
        </label>
        {key === "description" ? (
          <Textarea {...control} rows={4} />
        ) : (
          <Input {...control} required={key === "name"} type={url ? "url" : key === "phone" ? "tel" : "text"} />
        )}
        {error && (
          <p id={"error-" + key} className="mt-1 text-admin-error">
            {error}
          </p>
        )}
      </div>
    )
  }
  return (
    <div className="mx-auto max-w-[960px] pb-[env(safe-area-inset-bottom)] text-sm leading-relaxed [overflow-wrap:anywhere]">
      <h1 className="-mt-2 mb-3 font-sans text-xl font-semibold tracking-tight sm:text-2xl">{copy.title}</h1>
      <Ordering />
      {catalogUnavailable ? (
        <CatalogFeedback restaurant />
      ) : (
        <>
          <div className="grid gap-6 py-5 lg:grid-cols-2 lg:gap-10">
            <section className="min-w-0 space-y-4">
              <h2 className="font-sans text-lg font-semibold">{t.yourRestaurantTitle}</h2>
              {field("name", t.restaurantName, 100)}
              {field("tagline", t.tagline, 150)}
              {field("description", t.about, 1000)}
            </section>
            <div className="min-w-0 space-y-5">
              <section className="space-y-4">
                <h2 className="font-sans text-lg font-semibold">{copy.location}</h2>
                {field("address", t.address, 300)}
                {field("hours", t.hours, 300)}
              </section>
              <section className="space-y-4">
                <h2 className="font-sans text-lg font-semibold">{copy.contacts}</h2>
                {field("facebook", "Facebook", 1200)}
                {field("instagram", "Instagram", 1200)}
                {field("tiktok", "TikTok", 1200)}
                {field("phone", copy.phone, 32)}
              </section>
              <section>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2">
                  <h2 className="font-sans text-lg font-semibold">{t.publicMenuTitle}</h2>
                  <a
                    href="/menu"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1 font-medium underline"
                  >
                    {t.openCustomerMenu}
                    <ExternalLink aria-hidden size={15} />
                  </a>
                </div>
                {field("publicUrl", t.websiteAddress, 1200)}
                <p id="url-help" className="mt-1.5 text-admin-muted">
                  {t.publicMenuIntro} {t.websiteHint}
                </p>
              </section>
            </div>
          </div>
          <section className="border-t border-admin-line pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="max-w-xl flex-auto">
                <h2 className="font-sans text-base font-semibold">{copy.publication}</h2>
                <p id="publish-scope" className="text-admin-muted">
                  {copy.scope}
                </p>
                {(dirty || !catalog.revision) && (
                  <p className="mt-1 font-medium text-admin-attention-ink">
                    {menuDraft ? copy.menuDraft : copy.draft} {t.tndReviewEditInvalidates}
                  </p>
                )}
              </div>
              {!saveUncertain && (
                <Button
                  data-publication
                  aria-describedby="publish-scope"
                  variant="unstyled"
                  className="min-h-11 rounded-md bg-admin-ink px-4 py-2 font-medium text-admin-on-ink disabled:bg-admin-disabled-bg disabled:text-admin-muted disabled:opacity-100"
                  disabled={
                    !!(Object.values(errors).some(Boolean) || saving || conflict || (!dirty && catalog.revision))
                  }
                  onClick={() => void saveCatalog()}
                >
                  {saving ? t.saving : dirty || !catalog.revision ? copy.publish : t.saved}
                </Button>
              )}
            </div>
            <CatalogFeedback restaurant />
          </section>
        </>
      )}
    </div>
  )
}

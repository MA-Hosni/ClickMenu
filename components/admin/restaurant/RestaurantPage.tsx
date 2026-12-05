"use client";

import { ExternalLink } from "lucide-react";
import type { Catalog } from "../../../lib/types";
import { useAdmin } from "../../../features/admin/AdminProvider";
import { Input } from "../../ui/input";
import { Textarea } from "../../ui/textarea";

export default function RestaurantPage() {
  const { user, catalog, updateCatalog, clearNotice, t } = useAdmin();
  function setting<K extends keyof Catalog["settings"]>(key: K, value: Catalog["settings"][K]) {
    updateCatalog((current) => ({ ...current, settings: { ...current.settings, [key]: value } }));
    clearNotice();
  }
  return (
                
                  <fieldset
                    className="disabled:[&_input]:text-admin-readonly-ink disabled:[&_input]:bg-admin-readonly-bg disabled:[&_input]:opacity-100 disabled:[&_input]:[-webkit-text-fill-color:var(--admin-readonly-ink)]"
                    disabled={!user}
                  >
                    <section className="grid grid-cols-[minmax(200px,0.75fr)_minmax(0,1.25fr)] gap-9 p-[28px_0] border-b border-admin-line items-start first:pt-1 [@media(max-width:900px)]:gap-6 [@media(max-width:900px)]:grid-cols-[minmax(170px,0.6fr)_minmax(0,1fr)] [@media(max-width:640px)]:block [@media(max-width:640px)]:p-[24px_0]">
                      <div>
                        <h2 className="text-[1rem] font-medium leading-[1.4] m-[15px_0_8px] [@media(max-width:640px)]:mt-0">
                          {t.yourRestaurantTitle}
                        </h2>
                        <p className="text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70 [@media(max-width:640px)]:max-w-none [@media(max-width:640px)]:mb-5">
                          {t.yourRestaurantIntro}
                        </p>
                      </div>
                      <div className="p-5 bg-admin-panel rounded-[8px] [@media(max-width:640px)]:p-4.5">
                        <label className="block text-[0.8125rem] font-medium mb-5 last:mb-0">
                          {t.restaurantName}
                          <Input
                            className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                            maxLength={100}
                            value={catalog.settings.name}
                            onChange={(e) => setting("name", e.target.value)}
                          />
                        </label>
                        <label className="block text-[0.8125rem] font-medium mb-5 last:mb-0">
                          {t.tagline}
                          <Input
                            className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                            maxLength={150}
                            value={catalog.settings.tagline}
                            onChange={(e) =>
                              setting("tagline", e.target.value)
                            }
                          />
                        </label>
                        <label className="block text-[0.8125rem] font-medium mb-5 last:mb-0">
                          {t.about}
                          <Textarea
                            className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 resize-y leading-[1.6] [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                            rows={4}
                            maxLength={1000}
                            value={catalog.settings.description}
                            onChange={(e) =>
                              setting("description", e.target.value)
                            }
                          />
                        </label>
                      </div>
                    </section>
                    <section className="grid grid-cols-[minmax(200px,0.75fr)_minmax(0,1.25fr)] gap-9 p-[28px_0] border-b border-admin-line items-start [@media(max-width:900px)]:gap-6 [@media(max-width:900px)]:grid-cols-[minmax(170px,0.6fr)_minmax(0,1fr)] [@media(max-width:640px)]:block [@media(max-width:640px)]:p-[24px_0]">
                      <div>
                        <h2 className="text-[1rem] font-medium leading-[1.4] m-[15px_0_8px] [@media(max-width:640px)]:mt-0">
                          {t.findTableTitle}
                        </h2>
                        <p className="text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70 [@media(max-width:640px)]:max-w-none [@media(max-width:640px)]:mb-5">
                          {t.findTableIntro}
                        </p>
                      </div>
                      <div className="p-5 bg-admin-panel rounded-[8px] [@media(max-width:640px)]:p-4.5">
                        <label className="block text-[0.8125rem] font-medium mb-5 last:mb-0">
                          {t.address}
                          <Input
                            className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                            maxLength={300}
                            value={catalog.settings.address}
                            onChange={(e) => setting("address", e.target.value)}
                          />
                        </label>
                        <label className="block text-[0.8125rem] font-medium mb-5 last:mb-0">
                          {t.hours}
                          <Input
                            className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                            maxLength={300}
                            value={catalog.settings.hours}
                            onChange={(e) => setting("hours", e.target.value)}
                          />
                        </label>
                      </div>
                    </section>
                    <section className="grid grid-cols-[minmax(200px,0.75fr)_minmax(0,1.25fr)] gap-9 p-[28px_0] border-b border-admin-line items-start last:border-b-0 [@media(max-width:900px)]:gap-6 [@media(max-width:900px)]:grid-cols-[minmax(170px,0.6fr)_minmax(0,1fr)] [@media(max-width:640px)]:block [@media(max-width:640px)]:p-[24px_0]">
                      <div>
                        <h2 className="text-[1rem] font-medium leading-[1.4] m-[15px_0_8px] [@media(max-width:640px)]:mt-0">
                          {t.publicMenuTitle}
                        </h2>
                        <p className="text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70 [@media(max-width:640px)]:max-w-none [@media(max-width:640px)]:mb-5">
                          {t.publicMenuIntro}
                        </p>
                        {user && (
                          <a
                            className="inline-flex items-center gap-1.75 bg-none border-0 p-[8px_0] text-admin-ink text-[0.8125rem]! hover:underline"
                            href="/menu"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {t.openCustomerMenu} <ExternalLink size={14} />
                          </a>
                        )}
                      </div>
                      <div className="p-5 bg-admin-panel rounded-[8px] [@media(max-width:640px)]:p-4.5">
                        <label className="block text-[0.8125rem] font-medium mb-5 last:mb-0">
                          {t.websiteAddress}
                          <Input
                            className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                            type="url"
                            placeholder="https://your-cafe.com"
                            value={catalog.settings.publicUrl}
                            onChange={(e) =>
                              setting("publicUrl", e.target.value)
                            }
                          />
                          <small className="block text-admin-muted text-[0.8125rem] font-normal leading-normal mt-2">
                            {t.websiteHint}
                          </small>
                        </label>
                      </div>
                    </section>
                  </fieldset>

  );
}

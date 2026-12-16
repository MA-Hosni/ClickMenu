"use client";

import { Button } from "@/components/ui/button";

import { useId, useState } from "react";
import { ArrowLeft, Check, Plus, Trash2, X } from "lucide-react";
import type { Category, Language, MenuItem, MenuOption } from "../../../lib/types";
import { DIETARY_FLAGS } from "../../../lib/types";
import { toggleDietaryFlag } from "../../../lib/dietary";
import { formatTndPrice } from "../../../lib/money";
import { pickText } from "../../../lib/text";
import { useAdmin } from "../../../features/admin/AdminProvider";
import { formatMajorUnitsInput } from "../../../lib/money";
import { parsePriceDraft, priceDraftKey } from "../../../features/admin/price-draft";
import { cn } from "cn";
import PhotoField from "./PhotoField";
import AdminDishPhoto from "./AdminDishPhoto";
import { Input } from "../../ui/input";
import { Textarea } from "../../ui/textarea";

const languages: { id: Language; label: string }[] = [
  { id: "en", label: "English" },
  { id: "fr", label: "Français" },
  { id: "ar", label: "العربية" },
];
const label = (text: { en: string; fr: string; ar: string }, language: Language) => pickText(text, language);
const newId = () => crypto.randomUUID().replaceAll("-", "");

function PriceInput({ draftKey, price, onPrice }: {
  draftKey: string;
  price: number;
  onPrice: (price: number) => void;
}) {
  const { priceDrafts, setPriceText, showPriceErrors, clearNotice, t } = useAdmin();
  const [blurred, setBlurred] = useState(false);
  const errorId = useId();
  const text = priceDrafts.get(draftKey) ?? formatMajorUnitsInput(price);
  const error = (blurred || showPriceErrors) && parsePriceDraft(text).error;
  return (
    <>
      <Input
        className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
        type="text"
        inputMode="decimal"
        dir="ltr"
        value={text}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          const value = event.target.value;
          setPriceText(draftKey, value);
          const parsed = parsePriceDraft(value);
          if (parsed.price !== undefined) onPrice(parsed.price);
          else clearNotice();
        }}
        onBlur={() => {
          setBlurred(true);
          if (text === formatMajorUnitsInput(price)) setPriceText(draftKey, undefined);
        }}
      />
      {error && <small id={errorId} className="block mt-1 text-admin-error">{t[error]}</small>}
    </>
  );
}

export default function MenuItemEditor({
  item,
  onBack,
  removesDish,
  onDiscard,
}: {
  item: MenuItem;
  onBack: () => void;
  removesDish: boolean;
  onDiscard?: () => void;
}) {
  const { catalog, priceDrafts, uiLanguage, t, updateCatalog, markAvailabilityEdit, clearNotice, saving, photoDrafts, setPhotoDraft, restoreDishPrices } = useAdmin();
  const [language, setLanguage] = useState<Language>(uiLanguage);
  const categories = catalog.categories;
  const photo = photoDrafts.get(item.id);

  function editItem(patch: Partial<MenuItem>) {
    if (patch.available !== undefined) markAvailabilityEdit(item.id, true);
    updateCatalog((current) => ({
      ...current,
      items: current.items.map((row) => row.id === item.id ? { ...row, ...patch } : row),
    }));
    clearNotice();
  }
  function editOption(index: number, patch: Partial<MenuOption>) {
    editItem({ options: item.options.map((option, i) => i === index ? { ...option, ...patch } : option) });
  }
  function deleteItem() {
    if (!window.confirm(t.confirmDelete(label(item.name, uiLanguage)))) return;
    updateCatalog((current) => ({
      ...current,
      items: current.items.filter((row) => row.id !== item.id),
    }));
    setPhotoDraft(item.id, undefined);
    restoreDishPrices(item.id, new Map());
    onBack();
  }

  return (
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-x-5 pb-3">
                    <Button variant="unstyled" data-done
                      className="inline-flex min-h-11 items-center gap-2 font-semibold text-admin-accent hover:underline rtl:[&>svg]:-scale-x-100"
                      type="button"
                      onClick={onBack}
                    >
                      <ArrowLeft size={15} />
                      {t.doneEditing}
                    </Button>
                    <p className="text-[0.8125rem] text-admin-muted">{removesDish ? t.shell.newHelp : t.menuWorkspace.scope}</p>
                    </div>
                    <div className="grid min-w-0 items-start gap-3 lg:gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(14rem,32%)] xl:gap-10">
                      <div className="min-w-0">
                        <div
                          role="group" className="mb-4 flex flex-wrap gap-x-5 border-b border-admin-line"
                          aria-label={t.editTranslation}
                        >
                          {languages.map((lang) => (
                            <Button variant="unstyled"
                              type="button"
                              className={cn(
                                "border-0 border-b-2 border-b-transparent bg-none p-[8px_0] text-admin-muted text-[0.8125rem] [@media(max-width:640px)]:min-h-11",
                                language === lang.id &&
                                  "text-admin-accent font-semibold border-b-admin-accent",
                              )}
                              aria-pressed={language === lang.id}
                              lang={lang.id}
                              onClick={() => setLanguage(lang.id)}
                              key={lang.id}
                            >
                              {lang.label}
                            </Button>
                          ))}
                        </div>
                        <label className="block text-sm font-medium mb-4">
                          {t.dishName} ·{" "}
                          {
                            languages.find((lang) => lang.id === language)
                              ?.label
                          }
                          <Input
                            className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                            dir={language === "ar" ? "rtl" : "ltr"}
                            value={item.name[language]}
                            maxLength={100}
                            onChange={(e) =>
                              editItem({
                                name: {
                                  ...item.name,
                                  [language]: e.target.value,
                                },
                              })
                            }
                          />
                        </label>
                        <label className="block text-sm font-medium mb-4">
                          {t.description}
                          <Textarea
                            className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 resize-y leading-[1.6] [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                            dir={language === "ar" ? "rtl" : "ltr"}
                            rows={2}
                            value={item.description[language]}
                            maxLength={500}
                            onChange={(e) =>
                              editItem({
                                description: {
                                  ...item.description,
                                  [language]: e.target.value,
                                },
                              })
                            }
                          />
                          <small className="block text-admin-muted text-[0.8125rem] font-normal leading-normal mt-2">
                            {t.translationHint}
                          </small>
                        </label>
                        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-x-3">
                          <label className="block text-sm font-medium mb-4">
                            {t.priceTnd}
                            <PriceInput draftKey={item.id} price={item.price} onPrice={(price) => editItem({ price })} />
                          </label>
                          <label className="block text-sm font-medium mb-4">
                            {t.section}
                            <select
                              className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                              value={item.category}
                              onChange={(e) =>
                                editItem({
                                  category: e.target.value as Category,
                                })
                              }
                            >
                              {categories.map((category) => (
                                <option key={category.id} value={category.id}>
                                  {label(category.name, uiLanguage)}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <PhotoField
                          key={item.id}
                          value={item.image}
                          staged={Boolean(photo)}
                          onStage={(file) => setPhotoDraft(item.id, { file, key: crypto.randomUUID() })}
                          onChange={(image) => {
                            setPhotoDraft(item.id, undefined);
                            editItem({ image });
                          }}
                        />
                        <label className="block text-sm font-medium mb-4">
                          {t.labels}
                          <Input
                            className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                            value={item.tags.join(", ")}
                            onChange={(e) =>
                              editItem({
                                tags: e.target.value
                                  .split(",")
                                  .map((tag) => tag.trim())
                                  .filter(Boolean),
                              })
                            }
                            placeholder={t.labelsPlaceholder}
                          />
                          <small className="block text-admin-muted text-[0.8125rem] font-normal leading-normal mt-2">
                            {t.labelsHint}
                          </small>
                        </label>
                        <fieldset className="mb-5">
                          <legend className="text-[0.8125rem] font-medium mb-2">{t.dietaryFlags}</legend>
                          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-x-2">
                            {DIETARY_FLAGS.map((flag) => {
                              const flagLabel = flag === "gluten_free" ? t.dietaryGlutenFree
                                : flag === "vegetarian" ? t.dietaryVegetarian
                                  : flag === "vegan" ? t.dietaryVegan : t.dietarySpicy;
                              return (
                              <label key={flag} className="flex min-h-11 items-center gap-2.5 text-sm">
                                <input
                                  className="size-5 shrink-0 accent-admin-accent"
                                  type="checkbox"
                                  checked={item.dietaryFlags.includes(flag)}
                                  onChange={(event) => editItem({
                                    dietaryFlags: toggleDietaryFlag(item.dietaryFlags, flag, event.target.checked),
                                  })}
                                />
                                <span>{flagLabel}</span>
                              </label>
                              );
                            })}
                          </div>
                        </fieldset>
                        <label className="flex min-h-11 items-center gap-2.5 text-sm m-[6px_0_28px]">
                          <input
                            className="size-5 shrink-0 accent-admin-accent"
                            type="checkbox"
                            checked={item.available}
                            onChange={(e) =>
                              editItem({ available: e.target.checked })
                            }
                          />
                          <span>{t.availableToOrder}</span>
                        </label>
                        <section className="border-t border-admin-line pt-5.5">
                          <div className="flex flex-wrap items-center justify-between gap-x-2 mb-2.5">
                            <h2 className="font-sans text-base font-semibold m-0">{t.extrasTitle}</h2>
                            <Button variant="unstyled"
                              type="button"
                              className="inline-flex items-center gap-1.75 bg-none border-0 p-[8px_0] text-admin-ink text-[0.8125rem]! hover:underline"
                              disabled={item.options.length >= 12}
                              onClick={() =>
                                editItem({
                                  options: [
                                    ...item.options,
                                    {
                                      id: newId(),
                                      label: {
                                        en: "",
                                        fr: "",
                                        ar: "",
                                        [language]: t.newExtra,
                                      },
                                      price: 0,
                                    },
                                  ],
                                })
                              }
                            >
                              <Plus size={15} />
                              {t.addExtra}
                            </Button>
                          </div>
                          {item.options.length >= 12 && <p role="status">{t.menuWorkspace.optionLimit}</p>}
                          {item.options.length ? (
                            item.options.map((option, index) => (
                              <div
                                className="grid grid-cols-[minmax(0,1fr)_minmax(6rem,28%)_2.75rem] items-end gap-2 max-sm:grid-cols-[minmax(0,1fr)_2.75rem] max-sm:[&>label:first-child]:col-span-full"
                                key={option.id}
                              >
                                <label className="block text-[0.8125rem] font-medium m-0 mb-4">
                                  {t.extraName} · {language.toUpperCase()}
                                  <Input
                                    className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                                    dir={language === "ar" ? "rtl" : "ltr"}
                                    value={option.label[language]}
                                    maxLength={100}
                                    onChange={(e) =>
                                      editOption(index, {
                                        label: {
                                          ...option.label,
                                          [language]: e.target.value,
                                        },
                                      })
                                    }
                                  />
                                </label>
                                <label className="block text-[0.8125rem] font-medium m-0 mb-4">
                                  {t.extraTnd}
                                  <PriceInput draftKey={priceDraftKey(item.id, option.id)} price={option.price} onPrice={(price) => editOption(index, { price })} />
                                </label>
                                <Button variant="unstyled"
                                  type="button"
                                  className="mb-4 grid size-11 place-items-center rounded-md text-admin-error hover:bg-admin-paper"
                                  aria-label={t.removeExtra(
                                    label(option.label, uiLanguage),
                                  )}
                                  onClick={() =>
                                    editItem({
                                      options: item.options.filter(
                                        (_, i) => i !== index,
                                      ),
                                    })
                                  }
                                >
                                  <X size={17} />
                                </Button>
                              </div>
                            ))
                          ) : (
                            <p className="text-[0.8125rem] text-admin-muted leading-[1.65] my-4.5">
                              {t.noExtras}
                            </p>
                          )}
                        </section>
                        <div className="mt-6.5 pt-5.5 border-t border-admin-line flex flex-wrap items-center justify-between gap-3">
                          <Button variant="unstyled"
                            type="button"
                            className="inline-flex items-center gap-1.75 bg-none border-0 p-[8px_0] text-admin-error text-[0.8125rem]! hover:underline disabled:text-admin-muted"
                            disabled={catalog.items.length < 2}
                            onClick={deleteItem}
                          >
                            <Trash2 size={15} />
                            {t.deleteDish}
                          </Button>
                          <Button type="button" variant="outline" className="min-h-11 h-auto whitespace-normal" disabled={saving || !onDiscard} onClick={onDiscard}>
                            {t.discardDishEdits}
                          </Button>
                          {!onDiscard && <p role="status" className="text-sm text-admin-attention-ink">{t.menuWorkspace.missingCategory}</p>}
                          <Button className="min-h-11 h-auto whitespace-normal bg-admin-ink text-admin-on-ink"
                            type="button"
                            onClick={onBack}
                          >
                            {t.doneEditing} <Check size={15} />
                          </Button>
                        </div>
                      </div>
                      <aside className="order-first grid min-w-0 grid-cols-[minmax(4rem,24%)_minmax(0,1fr)] items-center overflow-hidden rounded-lg bg-admin-paper lg:sticky lg:top-6 lg:order-last lg:block">
                        <AdminDishPhoto
                          file={photo?.file}
                          src={item.image}
                          alt={label(item.name, language)}
                          className="block w-full aspect-square object-cover lg:aspect-[1.3] [&>span]:hidden"
                        />
                        <div
                          className="min-w-0 p-3 lg:p-5"
                          dir={language === "ar" ? "rtl" : "ltr"}
                        >
                          <span className="text-[0.8125rem] text-admin-muted max-lg:sr-only">
                            {t.menuPreview}
                          </span>
                          {/* Shows exactly what customers see, fallbacks included. */}
                          <h2 className="font-serif font-normal text-[1.5rem] leading-[1.2] m-[14px_0_10px] [@media(max-width:640px)]:text-[1.25rem] [@media(max-width:640px)]:m-[7px_0]">
                            {label(item.name, language) || t.previewName}
                          </h2>
                          <p className="text-[0.8125rem] leading-[1.7] text-admin-muted m-0 mb-5 max-lg:hidden">
                            {label(item.description, language) ||
                              t.previewDescription}
                          </p>
                          <strong className="money font-semibold">
                            {parsePriceDraft(priceDrafts.get(item.id) ?? formatMajorUnitsInput(item.price)).error ? t.menuWorkspace.invalid : formatTndPrice(item.price, language)}
                          </strong>
                          <span className="block text-[0.8125rem] text-admin-muted lg:mt-2">
                            {item.available
                              ? t.availableToOrder
                              : t.currentlySoldOut}
                          </span>
                        </div>
                      </aside>
                    </div>
                  </div>
  );
}

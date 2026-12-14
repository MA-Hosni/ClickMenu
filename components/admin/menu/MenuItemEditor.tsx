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
          if (!parsePriceDraft(text).error) setPriceText(draftKey, undefined);
        }}
      />
      {error && <small id={errorId} className="block mt-1 text-admin-error">{t[error]}</small>}
    </>
  );
}

export default function MenuItemEditor({
  item,
  onBack,
  onDiscard,
}: {
  item: MenuItem;
  onBack: () => void;
  onDiscard: () => void;
}) {
  const { catalog, uiLanguage, t, updateCatalog, markAvailabilityEdit, clearNotice, saving, photoDrafts, setPhotoDraft, restoreDishPrices } = useAdmin();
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
                  <div>
                    <Button variant="unstyled"
                      className="inline-flex items-center gap-1.75 bg-none border-0 p-[8px_0] text-admin-ink text-[0.8125rem]! hover:underline mb-5 rtl:[&>svg.lucide-arrow-left]:-scale-x-100"
                      type="button"
                      onClick={onBack}
                    >
                      <ArrowLeft size={15} />
                      {t.doneEditing}
                    </Button>
                    <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(250px,0.7fr)] gap-10 items-start [@media(max-width:1150px)]:gap-6 [@media(max-width:1150px)]:grid-cols-[minmax(0,1fr)_250px] [@media(max-width:900px)]:grid-cols-[minmax(0,1fr)_240px] [@media(max-width:640px)]:flex [@media(max-width:640px)]:flex-col-reverse [@media(max-width:640px)]:gap-6">
                      <div className="[@media(max-width:640px)]:w-full">
                        <div
                          className="inline-flex border-b border-admin-line gap-5.5 mb-6.25 [@media(max-width:640px)]:w-full [@media(max-width:640px)]:justify-between"
                          aria-label={t.editTranslation}
                        >
                          {languages.map((lang) => (
                            <Button variant="unstyled"
                              type="button"
                              className={cn(
                                "border-0 border-b-2 border-b-transparent bg-none p-[8px_0] text-admin-muted text-[0.8125rem] [@media(max-width:640px)]:min-h-11",
                                language === lang.id &&
                                  "text-admin-ink border-b-admin-accent",
                              )}
                              onClick={() => setLanguage(lang.id)}
                              key={lang.id}
                            >
                              {lang.label}
                            </Button>
                          ))}
                        </div>
                        <label className="block text-[0.8125rem] font-medium mb-5">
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
                        <label className="block text-[0.8125rem] font-medium mb-5">
                          {t.description}
                          <Textarea
                            className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 resize-y leading-[1.6] [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                            dir={language === "ar" ? "rtl" : "ltr"}
                            rows={3}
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
                        <div className="grid grid-cols-2 gap-5 [@media(max-width:640px)]:gap-3.5">
                          <label className="block text-[0.8125rem] font-medium mb-5">
                            {t.priceTnd}
                            <PriceInput draftKey={item.id} price={item.price} onPrice={(price) => editItem({ price })} />
                          </label>
                          <label className="block text-[0.8125rem] font-medium mb-5">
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
                        <label className="block text-[0.8125rem] font-medium mb-5">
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
                          <div className="grid grid-cols-2 gap-2.5">
                            {DIETARY_FLAGS.map((flag) => {
                              const flagLabel = flag === "gluten_free" ? t.dietaryGlutenFree
                                : flag === "vegetarian" ? t.dietaryVegetarian
                                  : flag === "vegan" ? t.dietaryVegan : t.dietarySpicy;
                              return (
                              <label key={flag} className="flex items-center gap-2.5 text-[0.8125rem]">
                                <input
                                  className="size-4 accent-admin-ink"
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
                        <label className="flex items-center gap-2.5 text-[0.8125rem] m-[6px_0_28px]">
                          <input
                            className="size-4 accent-admin-ink"
                            type="checkbox"
                            checked={item.available}
                            onChange={(e) =>
                              editItem({ available: e.target.checked })
                            }
                          />
                          <span>{t.availableToOrder}</span>
                        </label>
                        <section className="border-t border-admin-line pt-5.5">
                          <div className="flex items-center justify-between mb-2.5">
                            <h2 className="text-[1rem] font-medium m-0">{t.extrasTitle}</h2>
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
                          {item.options.length ? (
                            item.options.map((option, index) => (
                              <div
                                className="grid grid-cols-[minmax(0,1fr)_100px_25px] gap-3 items-center [@media(max-width:640px)]:grid-cols-[minmax(0,1fr)_92px_30px] [@media(max-width:640px)]:gap-2"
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
                                  className="border-0 bg-none w-6.25 h-10 grid place-items-center mt-2.5 [@media(max-width:640px)]:h-11 [@media(max-width:640px)]:w-7.5"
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
                        <div className="mt-6.5 pt-5.5 border-t border-admin-line flex items-center justify-between gap-4">
                          <Button variant="unstyled"
                            type="button"
                            className="inline-flex items-center gap-1.75 bg-none border-0 p-[8px_0] text-admin-error text-[0.8125rem]! hover:underline disabled:text-admin-muted"
                            disabled={catalog.items.length < 2}
                            onClick={deleteItem}
                          >
                            <Trash2 size={15} />
                            {t.deleteDish}
                          </Button>
                          <Button type="button" variant="outline" disabled={saving} onClick={onDiscard}>
                            {t.discardDishEdits}
                          </Button>
                          <Button variant="outline"
                            type="button"
                            onClick={onBack}
                          >
                            {t.doneEditing} <Check size={15} />
                          </Button>
                        </div>
                      </div>
                      <aside className="bg-admin-paper sticky top-7 rounded-[8px] overflow-hidden [@media(max-width:640px)]:static [@media(max-width:640px)]:grid [@media(max-width:640px)]:grid-cols-[110px_minmax(0,1fr)] [@media(max-width:640px)]:w-full [@media(max-width:640px)]:[&>img]:h-full [@media(max-width:640px)]:[&>img]:min-h-36.25 [@media(max-width:640px)]:[&>img]:aspect-auto">
                        <AdminDishPhoto
                          file={photo?.file}
                          src={item.image}
                          alt={label(item.name, language)}
                          className="w-full aspect-[1.25] object-cover block"
                        />
                        <div
                          className="p-6 [@media(max-width:640px)]:p-3.75"
                          dir={language === "ar" ? "rtl" : "ltr"}
                        >
                          <span className="text-[0.8125rem] text-admin-muted [@media(max-width:640px)]:text-[0.6875rem]">
                            {t.menuPreview}
                          </span>
                          {/* Shows exactly what customers see, fallbacks included. */}
                          <h2 className="font-serif font-normal text-[1.5rem] leading-[1.2] m-[14px_0_10px] [@media(max-width:640px)]:text-[1.25rem] [@media(max-width:640px)]:m-[7px_0]">
                            {label(item.name, language) || t.previewName}
                          </h2>
                          <p className="text-[0.8125rem] leading-[1.7] text-admin-muted m-0 mb-6 [@media(max-width:640px)]:hidden">
                            {label(item.description, language) ||
                              t.previewDescription}
                          </p>
                          <strong className="text-[0.9375rem] font-medium block tabular-nums [@media(max-width:640px)]:text-[0.8125rem]">
                            {formatTndPrice(item.price, language)}
                          </strong>
                          <span className="block text-[0.8125rem] text-admin-muted mt-2 [@media(max-width:640px)]:text-[0.6875rem]">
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

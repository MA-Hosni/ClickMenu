"use client";

import ConfirmButton from "../ConfirmButton";
import { Button } from "@/components/ui/button";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Input } from "../../ui/input";
import { pickText } from "../../../lib/text";
import type { Language, MenuCategory, MenuItem } from "../../../lib/types";
import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";

const languages: Language[] = ["en", "fr", "ar"];
export const MAX_CATEGORIES = 20;

export default function CategoriesPanel({
  categories,
  items,
  protectedCategory,
  editable,
  newId,
  onChange,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
  protectedCategory?: string;
  editable: boolean;
  newId: () => string;
  onChange: (categories: MenuCategory[]) => void;
}) {
  const { t, language: uiLanguage } = useAdminCopy();
  const nameOf = (entry: MenuCategory) => pickText(entry.name, uiLanguage);
  const used = (id: string) =>
    items.filter((item) => item.category === id).length;
  function update(index: number, language: Language, value: string) {
    onChange(
      categories.map((entry, i) =>
        i === index
          ? { ...entry, name: { ...entry.name, [language]: value } }
          : entry,
      ),
    );
  }
  function move(index: number, by: -1 | 1) {
    const next = [...categories];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  }

  return (
    <fieldset
      className="disabled:[&_input]:text-admin-readonly-ink disabled:[&_input]:bg-admin-readonly-bg disabled:[&_input]:opacity-100 disabled:[&_input]:[-webkit-text-fill-color:var(--admin-readonly-ink)]"
      disabled={!editable}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 py-3">
          <p className="text-[0.8125rem] text-admin-muted leading-[1.65] m-0 max-w-115">
            {t.sectionsNote}
          </p>
          <Button variant="unstyled"
            type="button"
            className="border border-admin-control rounded-[6px] min-h-9.5 inline-flex items-center justify-center gap-2 p-[8px_14px] text-[0.8125rem] font-medium whitespace-normal [transition:background-color_0.15s,color_0.15s] text-admin-ink bg-admin-surface hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink [@media(max-width:640px)]:min-h-11"
            disabled={categories.length >= MAX_CATEGORIES}
            onClick={() =>
              onChange([
                ...categories,
                {
                  id: newId(),
                  name: { en: "", fr: "", ar: "", [uiLanguage]: t.newSection },
                },
              ])
            }
          >
            <Plus size={16} />
            {t.addSection}
          </Button>
        </div>
        {!categories.length && <p role="status">{t.menuWorkspace.first}</p>}
        {categories.length >= MAX_CATEGORIES && <p role="status">{t.menuWorkspace.categoryLimit}</p>}
        {categories.map((entry, index) => {
          const count = used(entry.id);
          const held = !count && entry.id === protectedCategory;
          const reason = count ? t.sectionInUse : held ? t.menuWorkspace.held
            : categories.length === 1 ? t.menuWorkspace.minimum : undefined;
          return (
            <section
              className="grid min-w-0 gap-2 border-t border-admin-line py-3"
              key={entry.id}
              aria-label={nameOf(entry)}
            >
              <div className="grid min-w-0 gap-2 sm:grid-cols-3 sm:gap-4">
                {languages.map((language) => (
                  <label
                    className="block text-[0.8125rem] font-medium m-0"
                    key={language}
                  >
                    {t.translationLanguages[language]}
                    <Input
                      className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
                      dir={language === "ar" ? "rtl" : "ltr"}
                      maxLength={60}
                      value={entry.name[language]}
                      placeholder={pickText(entry.name, language)}
                      onChange={(e) => update(index, language, e.target.value)}
                    />
                  </label>
                ))}
              </div>
              <div className="order-first flex flex-wrap items-center gap-1 text-[0.8125rem] text-admin-muted">
                <strong className="me-2 text-base text-admin-ink"><bdi>{nameOf(entry)}</bdi></strong>
                <span className="me-auto min-w-16">{t.dishesInSection(count)}</span>
                <Button variant="unstyled"
                  type="button"
                  className="border-0 bg-none size-11 grid place-items-center rounded-md hover:bg-admin-paper disabled:opacity-35"
                  aria-label={t.moveUp(nameOf(entry))}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp size={16} />
                </Button>
                <Button variant="unstyled"
                  type="button"
                  className="border-0 bg-none size-11 grid place-items-center rounded-md hover:bg-admin-paper disabled:opacity-35"
                  aria-label={t.moveDown(nameOf(entry))}
                  disabled={index === categories.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={16} />
                </Button>
                <ConfirmButton variant="unstyled"
                  type="button"
                  className="border-0 bg-none size-11 grid place-items-center rounded-md hover:bg-admin-paper justify-center p-[8px_0] gap-1.75 text-[0.8125rem]! text-admin-error disabled:text-admin-muted disabled:opacity-35"
                  aria-label={t.deleteSection(nameOf(entry))}
                  title={reason}
                  aria-description={reason}
                  disabled={Boolean(reason)}
                  action={t.deleteSection(nameOf(entry))}
                  consequence={t.confirmDeleteSection(nameOf(entry))}
                  onConfirm={() => onChange(categories.filter(row => row.id !== entry.id))}
                >
                  <Trash2 size={16} />
                </ConfirmButton>
              </div>
              {held && <p className="order-first text-sm text-admin-attention-ink">{reason}</p>}
            </section>
          );
        })}
      </div>
    </fieldset>
  );
}

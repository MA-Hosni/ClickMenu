"use client";

import { Button } from "@/components/ui/button";

import { Minus, Plus, X } from "lucide-react";

import type { Language, MenuItem } from "../../../lib/types";
import { formatTndPrice } from "../../../lib/money";
import { pickText } from "../../../lib/text";
import { copy } from "../../../features/storefront/i18n/copy";
import Modal from "../shared/Modal";
import Photo from "../shared/Photo";

export default function MenuItemDetails({
  item,
  language,
  options,
  quantity,
  onClose,
  onOptionsChange,
  onQuantityChange,
  onAdd,
  orderingEnabled = true,
}: {
  item: MenuItem | null;
  language: Language;
  options: string[];
  quantity: number;
  onClose: () => void;
  onOptionsChange: (options: string[]) => void;
  onQuantityChange: (quantity: number) => void;
  onAdd: () => void;
  orderingEnabled?: boolean;
}) {
  const t = copy[language];

  const OptionRow = orderingEnabled ? "label" : "div";
  return (
    <Modal
      language={language}
      open={!!item}
      onClose={onClose}
      label={item ? pickText(item.name, language) : t.customize}
      closeLabel={t.close}
    >
      {item && (
        <div className="@container relative [overflow-wrap:anywhere]">
          <div className="absolute top-3 end-3 z-10">
            <Button
              variant="unstyled"
              className="grid place-items-center size-11 rounded-full bg-background text-foreground shadow-sm pointer-events-auto"
              aria-label={t.close}
              onClick={onClose}
            >
              <X size={20} />
            </Button>
          </div>
          <Photo
            src={item.image}
            alt={pickText(item.name, language)}
            eager
            className="w-full h-[clamp(7rem,26dvh,15rem)] object-cover [&>span]:hidden"
          />
          <div className="px-4 py-5 sm:px-6">
            <div className="flex items-baseline flex-wrap gap-x-3 justify-between">
              <h2 className="text-[1.875rem] leading-tight rtl:leading-relaxed">
                <bdi>{pickText(item.name, language)}</bdi>
              </h2>
              <strong className="money font-semibold">{formatTndPrice(item.price, language)}</strong>
            </div>
            <p className="mt-2 text-foreground-soft leading-relaxed">
              {pickText(item.description, language)}
            </p>
            {!item.available && <p className="mt-3">{t.sold}</p>}
            {item.options.length > 0 && (
              <fieldset className="min-w-0 mt-5">
                <legend className="mb-2 font-semibold">{t.extras}</legend>
                {item.options.map((option) => (
                  <OptionRow
                    key={option.id}
                    className="flex flex-wrap min-h-12 items-center gap-x-2 border-t border-border py-2 has-checked:bg-primary-tint has-[input]:cursor-pointer"
                  >
                    {orderingEnabled && (
                      <input
                        type="checkbox"
                        className="size-5 accent-primary scroll-mb-48"
                        checked={options.includes(option.id)}
                        onChange={(event) =>
                          onOptionsChange(
                            event.target.checked
                              ? [...options, option.id]
                              : options.filter((id) => id !== option.id),
                          )
                        }
                      />
                    )}
                    <span className="min-w-0 flex-[1_1_5rem]">
                      <bdi>{pickText(option.label, language)}</bdi>
                    </span>
                    <span className="ms-auto text-[0.9375rem] @max-[16rem]:text-[0.8rem]">
                      {option.price === 0 ? (
                        t.included
                      ) : (
                        <bdi className="money">+{formatTndPrice(option.price, language)}</bdi>
                      )}
                    </span>
                  </OptionRow>
                ))}
              </fieldset>
            )}
          </div>
          {orderingEnabled && (
            <div className="sticky bottom-0 flex flex-wrap items-center justify-center gap-3 p-3 border-t border-border bg-background [@media(max-height:520px)]:static @max-[16rem]:static">
              <div className="flex items-center rounded-full border border-border">
                <Button
                  variant="unstyled"
                  className="grid size-11 place-items-center disabled:opacity-50"
                  aria-label={t.dineDecrease}
                  disabled={quantity <= 1}
                  onClick={() => onQuantityChange(quantity - 1)}
                >
                  <Minus size={17} />
                </Button>
                <output className="font-medium text-center min-w-6 tabular-nums">{quantity}</output>
                <Button
                  variant="unstyled"
                  className="grid size-11 place-items-center disabled:opacity-50"
                  aria-label={t.dineIncrease}
                  disabled={quantity >= 99}
                  onClick={() => onQuantityChange(quantity + 1)}
                >
                  <Plus size={17} />
                </Button>
              </div>
              <Button
                variant="unstyled"
                className="flex flex-[1_1_12rem] flex-wrap items-center justify-center gap-x-3 min-h-12 px-4 py-2 rounded-full bg-primary hover:bg-primary-strong text-primary-foreground font-medium"
                onClick={onAdd}
              >
                {t.addOrder}
                <strong className="money @max-[16rem]:text-[0.8rem]" aria-live="polite">
                  {formatTndPrice(
                    (item.price +
                      item.options
                        .filter((option) => options.includes(option.id))
                        .reduce((sum, option) => sum + option.price, 0)) *
                      quantity,
                    language,
                  )}
                </strong>
              </Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

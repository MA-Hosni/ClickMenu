"use client";

import { Button } from "@/components/ui/button";

import { Minus, Plus, X } from "lucide-react";
import { cn } from "cn";
import type { Language, MenuItem } from "../../../lib/types";
import { formatTndPrice } from "../../../lib/money";
import { formatPrice } from "../../../lib/cart";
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

  return (
    <Modal language={language} open={!!item} onClose={onClose} label={t.customize} closeLabel={t.close}>
      {item && (
        <>
          <div className="relative h-58.75 [&>img]:w-full [&>img]:h-full [@media(max-width:760px)]:h-52.5">
            <Photo
              src={item.image}
              alt={pickText(item.name, language)}
              className="h-full w-full"
              eager
            />
            <Button variant="unstyled"
              className="absolute top-3 end-3 flex size-11 shrink-0 items-center justify-center rounded-full bg-background border-0 hover:bg-surface-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0"
              onClick={onClose}
              aria-label={t.close}
            >
              <X size={21} />
            </Button>
          </div>
          <div className="p-7 [@media(max-width:760px)]:p-5.5">
            <div className="flex items-center justify-between gap-5">
              <h2 className="text-[2.125rem] leading-none [@media(max-width:760px)]:text-[1.8125rem]">
                {pickText(item.name, language)}
              </h2>
              <strong className="text-[0.9375rem] font-medium money">
                {formatTndPrice(item.price, language)}
              </strong>
            </div>
            <p className="mt-3.75 text-[1rem] leading-[1.7] text-muted-foreground">
              {pickText(item.description, language)}
            </p>
            {!item.available && (
              <p className="mt-3 text-[0.875rem] text-muted-foreground">
                {t.sold}
              </p>
            )}
            {item.options.length > 0 && (
              <fieldset className="mt-7">
                <legend className="mb-3 text-[0.875rem] font-medium">
                  {t.extras}
                </legend>
                {orderingEnabled
                  ? item.options.map((option) => (
                      <label
                        key={option.id}
                        className="flex items-center gap-2.5 py-3 text-[1rem]"
                      >
                        <input
                          type="checkbox"
                          className="size-4.5 shrink-0 accent-primary"
                          checked={options.includes(option.id)}
                          onChange={(event) =>
                            onOptionsChange(
                              event.target.checked
                                ? [...options, option.id]
                                : options.filter((id) => id !== option.id),
                            )
                          }
                        />
                        <span className="min-w-0 [overflow-wrap:anywhere]">{pickText(option.label, language)}</span>
                        <strong className="ms-auto font-normal">
                          <bdi className="money">+{formatTndPrice(option.price, language)}</bdi>
                        </strong>
                      </label>
                    ))
                  : item.options.map((option) => (
                      <div
                        key={option.id}
                        className="flex items-center gap-2.5 py-3 text-[1rem]"
                      >
                        <span className="min-w-0 [overflow-wrap:anywhere]">{pickText(option.label, language)}</span>
                        <strong className="ms-auto font-normal">
                          <bdi className="money">+{formatTndPrice(option.price, language)}</bdi>
                        </strong>
                      </div>
                    ))}
              </fieldset>
            )}
            {orderingEnabled && <div className="mt-7 flex items-center gap-3.5 [@media(max-width:760px)]:gap-2.5">
              <div className="inline-flex h-10 shrink-0 items-center rounded-[30px] border border-border [@media(max-width:760px)]:h-11">
                <Button variant="unstyled"
                  aria-label={t.dineDecrease}
                  className="flex h-9.5 w-9 items-center justify-center bg-transparent border-0 [@media(max-width:760px)]:h-10.5 [@media(max-width:760px)]:w-8.75 [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0"
                  disabled={quantity <= 1}
                  onClick={() => onQuantityChange(quantity - 1)}
                >
                  <Minus size={16} />
                </Button>
                <output className="min-w-5.75 text-center text-[0.8125rem]">
                  {quantity}
                </output>
                <Button variant="unstyled"
                  aria-label={t.dineIncrease}
                  className="flex h-9.5 w-9 items-center justify-center bg-transparent border-0 [@media(max-width:760px)]:h-10.5 [@media(max-width:760px)]:w-8.75 [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0"
                  disabled={quantity >= 99}
                  onClick={() => onQuantityChange(quantity + 1)}
                >
                  <Plus size={16} />
                </Button>
              </div>
              <Button variant="unstyled"
                className={cn(
                  "inline-flex items-center justify-center gap-6 min-h-12.5 px-6 py-3.25 text-[0.9375rem] font-medium rounded-[30px] border border-transparent [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0",
                  "bg-primary text-primary-foreground hover:not-disabled:bg-primary-strong",
                  "flex-1 text-[0.8125rem] gap-3.75 px-3.75 py-3.25 [@media(max-width:760px)]:p-3 [@media(max-width:760px)]:text-[0.75rem] [@media(max-width:760px)]:gap-2",
                )}
                onClick={onAdd}
              >
                {t.addOrder}
                <span>
                  {formatPrice(
                    (item.price +
                      item.options
                        .filter((option) => options.includes(option.id))
                        .reduce((sum, option) => sum + option.price, 0)) *
                      quantity,
                    language,
                  )}
                </span>
              </Button>
            </div>}
          </div>
        </>
      )}
    </Modal>
  );
}

import { Button } from "@/components/ui/button";
import { Minus, Plus, X } from "lucide-react";
import type { CartLine } from "../../../lib/cart";
import type { Language } from "../../../lib/types";
import { formatTndPrice } from "../../../lib/money";
import { pickText } from "../../../lib/text";
import Photo from "../shared/Photo";

export default function CartItem({
  line,
  language,
  onQuantityChange,
}: {
  line: CartLine;
  language: Language;
  onQuantityChange: (key: string, quantity: number) => void;
}) {
  const name = pickText(line.item.name, language);

  return (
    <div
      className="flex gap-3.75 border-b border-border py-5.5 [&>*:first-child]:w-18.75 [&>*:first-child]:h-21.75 [&>*:first-child]:rounded-[3px] [&>*:first-child]:shrink-0"
      key={line.key}
    >
      <Photo src={line.item.image} alt={name} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3.75">
          <h3 className="text-[1rem] tabular-nums">{name}</h3>
          <strong className="text-[0.8125rem] font-medium whitespace-nowrap">
            {formatTndPrice(line.total, language)}
          </strong>
        </div>
        {line.options.length > 0 && (
          <p className="mt-1.25 text-[0.8125rem] text-muted-foreground">
            {line.options.map((option) => pickText(option.label, language)).join(", ")}
          </p>
        )}
        <div className="mt-2.5 flex items-center justify-between">
          <div className="inline-flex h-7.75 shrink-0 items-center rounded-[30px] border border-border [@media(max-width:760px)]:h-11">
            <Button variant="unstyled"
              type="button"
              className="flex h-7.5 w-7.5 items-center justify-center bg-transparent border-0 [@media(max-width:760px)]:h-10.5 [@media(max-width:760px)]:w-10 [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0"
              aria-label={`Remove one ${name}`}
              onClick={() => onQuantityChange(line.key, line.quantity - 1)}
            >
              <Minus size={14} />
            </Button>
            <output className="min-w-5.75 text-center text-[0.8125rem]">
              {line.quantity}
            </output>
            <Button variant="unstyled"
              type="button"
              className="flex h-7.5 w-7.5 items-center justify-center bg-transparent border-0 [@media(max-width:760px)]:h-10.5 [@media(max-width:760px)]:w-10 [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0"
              aria-label={`Add one ${name}`}
              disabled={line.quantity >= 99}
              onClick={() => onQuantityChange(line.key, line.quantity + 1)}
            >
              <Plus size={14} />
            </Button>
          </div>
          <Button variant="unstyled"
            className="flex h-7.5 w-7.5 items-center justify-center bg-transparent border-0 [@media(max-width:760px)]:h-11 [@media(max-width:760px)]:w-11"
            type="button"
            aria-label={`Remove ${name}`}
            onClick={() => onQuantityChange(line.key, 0)}
          >
            <X size={15} />
          </Button>
        </div>
      </div>
    </div>
  );
}

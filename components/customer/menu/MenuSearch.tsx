"use client";

import { Button } from "@/components/ui/button";

import { Check, Leaf, Search } from "lucide-react";
import { cn } from "cn";
import { Input } from "../../ui/input";

export default function MenuSearch({
  search,
  vegetarian,
  searchLabel,
  vegetarianLabel,
  onSearchChange,
  onVegetarianChange,
}: {
  search: string;
  vegetarian: boolean;
  searchLabel: string;
  vegetarianLabel: string;
  onSearchChange: (value: string) => void;
  onVegetarianChange: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 [@media(max-width:760px)]:gap-2.5">
      <label className="flex h-11.5 w-full max-w-97.5 items-center gap-2.5 rounded-lg bg-card px-3.75 text-muted-foreground focus-within:outline-2 focus-within:outline-solid focus-within:outline-primary focus-within:outline-offset-2 [@media(max-width:760px)]:h-11 [@media(max-width:760px)]:max-w-none [@media(max-width:760px)]:px-2.75">
        <Search size={18} />
        <span className="sr-only">{searchLabel}</span>
        <Input
          type="search"
          className="w-full min-w-0 border-0 bg-none outline-none outline-0 text-[1rem] text-foreground"
          placeholder={searchLabel}
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </label>
      <Button variant="unstyled"
        className={cn(
          "flex min-h-11 items-center gap-2 rounded-[30px] border border-border bg-transparent px-4 py-2.25 text-[0.8125rem] [@media(max-width:760px)]:gap-1.5 [@media(max-width:760px)]:px-3 [@media(max-width:760px)]:py-2 [@media(max-width:760px)]:whitespace-nowrap [@media(max-width:350px)]:p-2! [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0",
          vegetarian && "bg-card border-primary",
        )}
        aria-pressed={vegetarian}
        onClick={onVegetarianChange}
      >
        <Leaf size={16} />
        {vegetarianLabel}
        {vegetarian && <Check size={14} />}
      </Button>
    </div>
  );
}

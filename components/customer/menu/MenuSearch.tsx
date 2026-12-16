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
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex min-h-11 min-w-0 flex-[1_1_9rem] max-w-110 items-center gap-2 rounded-lg bg-card px-3 text-muted-foreground focus-within:outline-2 focus-within:outline-solid focus-within:outline-primary focus-within:outline-offset-2 [@media(max-width:760px)]:h-11 [@media(max-width:760px)]:max-w-none [@media(max-width:760px)]:px-2.75">
        <Search size={18} />
        <span className="sr-only">{searchLabel}</span>
        <Input
          type="search"
          className="w-full min-w-0 border-0 bg-none text-[1rem] text-foreground placeholder:text-muted-foreground focus-visible:outline-none! focus-visible:shadow-none!"
          placeholder={searchLabel}
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </label>
      <Button
        variant="unstyled"
        className={cn(
          "flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm",
          vegetarian && "bg-primary-tint border-primary",
        )}
        aria-pressed={vegetarian}
        onClick={onVegetarianChange}
      >
        {vegetarian ? <Check size={16} /> : <Leaf size={16} />}
        {vegetarianLabel}
      </Button>
    </div>
  );
}

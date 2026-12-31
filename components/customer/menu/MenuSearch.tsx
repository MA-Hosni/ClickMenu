"use client";

import { Button } from "@/components/ui/button";

import { useRef } from "react";
import { Check, Leaf, Search, X } from "lucide-react";
import { cn } from "cn";
import { Input } from "../../ui/input";

export default function MenuSearch({
  search,
  vegetarian,
  searchLabel,
  clearLabel,
  vegetarianLabel,
  onSearchChange,
  onVegetarianChange,
}: {
  search: string;
  vegetarian: boolean;
  searchLabel: string;
  clearLabel: string;
  vegetarianLabel: string;
  onSearchChange: (value: string) => void;
  onVegetarianChange: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex min-h-11 min-w-0 flex-[1_1_9rem] max-w-110 items-center gap-2 rounded-lg bg-card ps-3 text-muted-foreground focus-within:outline-2 focus-within:outline-primary focus-within:outline-offset-2 max-md:max-w-none">
        <Search size={18} aria-hidden className="shrink-0" />
        <Input
          ref={input}
          aria-label={searchLabel}
          type="search"
          className="min-h-11 min-w-0 flex-1 border-0 bg-transparent text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none! focus-visible:shadow-none! [&::-webkit-search-cancel-button]:hidden"
          placeholder={searchLabel}
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
        {search && (
          <Button
            variant="unstyled"
            type="button"
            aria-label={clearLabel}
            className="grid size-11 shrink-0 place-items-center rounded-lg hover:text-foreground focus-visible:-outline-offset-4!"
            onClick={() => {
              input.current?.focus({ preventScroll: true });
              onSearchChange("");
            }}
          >
            <X size={17} aria-hidden />
          </Button>
        )}
      </div>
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

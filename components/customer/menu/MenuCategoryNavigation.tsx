"use client";

import { Button } from "@/components/ui/button";

import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "cn";

export default function MenuCategoryNavigation({
  categories,
  firstCategoryRef,
  activeCategory,
  label,
  moreLabel,
  firstLabel,
  onSelect,
}: {
  firstCategoryRef: React.Ref<HTMLButtonElement>;
  categories: { id: string; label: string }[];
  activeCategory: string;
  label: string;
  moreLabel: string;
  firstLabel: string;
  onSelect: (category: string) => void;
}) {
  const tabsRef = useRef<HTMLDivElement>(null);
  const [tabsMore, setTabsMore] = useState({ overflow: false, end: false });

  function measureTabs() {
    const element = tabsRef.current;
    if (!element) return;
    const overflow = element.scrollWidth > element.parentElement!.clientWidth + 1;
    const end = Math.abs(element.scrollLeft) + element.clientWidth >= element.scrollWidth - 1;
    setTabsMore((prev) => (prev.overflow === overflow && prev.end === end ? prev : { overflow, end }));
  }

  useEffect(() => {
    const rail = tabsRef.current!;
    const observer = new ResizeObserver(() => {
      measureTabs();
      // Keep keyboard focus reachable after reflow without moving the page or
      // snapping the rail back to the selection during ordinary browsing.
      const focused = document.activeElement;
      if (focused?.parentElement !== rail) return;
      const bounds = rail.getBoundingClientRect();
      const button = focused.getBoundingClientRect();
      if (button.left < bounds.left) rail.scrollLeft += button.left - bounds.left;
      else if (button.right > bounds.right) rail.scrollLeft += button.right - bounds.right;
    });
    observer.observe(rail);
    for (const child of rail.children) observer.observe(child);
    return () => observer.disconnect();
  }, [categories]);

  function advance() {
    const rail = tabsRef.current!;
    if (tabsMore.end) rail.scrollLeft = 0;
    else
      rail.scrollBy({ left: (getComputedStyle(rail).direction === "rtl" ? -1 : 1) * rail.clientWidth * 0.8 });
  }

  return (
    <div className="flex min-w-0 items-center border-b border-border">
      <div
        role="group"
        aria-label={label}
        ref={tabsRef}
        onScroll={measureTabs}
        className="flex min-w-0 flex-1 overflow-x-auto scrollbar-none [&::-webkit-scrollbar]:hidden"
      >
        {categories.map((category, index) => (
          <Button
            key={category.id}
            ref={index === 0 ? firstCategoryRef : undefined}
            variant="unstyled"
            aria-pressed={activeCategory === category.id}
            onClick={() => onSelect(category.id)}
            onFocus={(e) => e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })}
            className={cn(
              "min-h-11 max-w-full shrink-0 px-3 py-2 font-medium text-[0.9375rem] [overflow-wrap:anywhere] border-b-2 focus-visible:-outline-offset-3!",
              activeCategory === category.id
                ? "border-primary text-primary-text bg-primary-tint"
                : "border-transparent hover:bg-card",
            )}
          >
            {category.label}
          </Button>
        ))}
      </div>
      {tabsMore.overflow && (
        <Button
          variant="unstyled"
          className="grid size-11 shrink-0 place-items-center border-s border-border"
          aria-label={tabsMore.end ? firstLabel : moreLabel}
          onClick={advance}
        >
          <ChevronRight size={19} className={tabsMore.end ? "ltr:rotate-180" : "rtl:rotate-180"} />
        </Button>
      )}
    </div>
  );
}

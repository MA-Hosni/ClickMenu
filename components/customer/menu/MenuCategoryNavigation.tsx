"use client";

import { Button } from "@/components/ui/button";

import { useEffect, useRef, useState } from "react";
import { cn } from "cn";

export default function MenuCategoryNavigation({
  categories,
  activeCategory,
  label,
  onSelect,
}: {
  categories: { id: string; label: string }[];
  activeCategory: string;
  label: string;
  onSelect: (category: string) => void;
}) {
  const tabsRef = useRef<HTMLDivElement>(null);
  const [tabsMore, setTabsMore] = useState({ start: false, end: false });

  function measureTabs() {
    const element = tabsRef.current;
    if (!element) return;
    const hidden = element.scrollWidth - element.clientWidth;
    const scrolled = Math.abs(element.scrollLeft);
    setTabsMore((current) => {
      const next = { start: scrolled > 24, end: scrolled < hidden - 24 };
      return current.start === next.start && current.end === next.end
        ? current
        : next;
    });
  }

  useEffect(() => {
    const frame = window.requestAnimationFrame(measureTabs);
    window.addEventListener("resize", measureTabs);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", measureTabs);
    };
  }, [categories]);

  return (
    <div
      className="flex gap-2 overflow-x-auto scroll-px-2 px-1 py-1.25 pb-4.5 scrollbar-none [&::-webkit-scrollbar]:hidden [@media(max-width:760px)]:gap-px [@media(max-width:760px)]:pb-4 max-w-full"
      role="group"
      aria-label={label}
      ref={tabsRef}
      data-more-start={tabsMore.start || undefined}
      data-more-end={tabsMore.end || undefined}
      onScroll={measureTabs}
    >
      {categories.map((category) => (
        <Button variant="unstyled"
          key={category.id}
          aria-pressed={activeCategory === category.id}
          onClick={(event) => {
            onSelect(category.id);
            event.currentTarget.scrollIntoView({
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
              block: "nearest",
              inline: "nearest",
            });
          }}
          className={cn(
            "shrink-0 rounded-[30px] border-0 bg-transparent px-5.25 py-2.75 min-h-11 text-[0.9375rem] [@media(max-width:760px)]:px-4 [@media(max-width:760px)]:py-2.5 [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0",
            activeCategory === category.id
              ? "bg-primary text-primary-foreground"
              : "hover:bg-card",
          )}
        >
          {category.label}
        </Button>
      ))}
    </div>
  );
}

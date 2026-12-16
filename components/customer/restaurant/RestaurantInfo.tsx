import { ArrowUpRight, Clock3, Leaf, MapPin } from "lucide-react";
import type { Catalog, Language } from "../../../lib/types";
import { copy } from "../../../features/storefront/i18n/copy";
import Photo from "../shared/Photo";
import OpeningHours from "./OpeningHours";

export default function RestaurantInfo({
  catalog,
  language,
}: {
  catalog: Catalog;
  language: Language;
}) {
  const t = copy[language];

  return (
    <>
      <section
        id="story"
        className="grid grid-cols-[56%_44%] items-center pt-25 pb-27.5 w-[min(1320px,88%)] mx-auto [@media(max-width:1100px)]:w-[90%] [@media(max-width:760px)]:grid-cols-1 [@media(max-width:760px)]:pt-17.5 [@media(max-width:760px)]:pb-16.25 [@media(max-width:760px)]:gap-0"
      >
        <div
          className="pe-12.5 [@media(max-width:1100px)]:pe-6.25 [@media(max-width:760px)]:pt-0 [@media(max-width:760px)]:pe-[12%] [@media(max-width:760px)]:pb-0 [@media(max-width:760px)]:ps-0"
          data-reveal
        >
          <Photo
            src="/images/cafe.jpg"
            alt={t.cafeAlt}
            className="h-107.5 w-full object-[center_65%] [@media(max-width:760px)]:h-70"
          />
        </div>
        <div
          className="bg-card py-11.25 px-11.5 -ms-1.25 [@media(max-width:1100px)]:p-8.5 [@media(max-width:760px)]:p-[min(7vw,1.875rem)] [@media(max-width:760px)]:mt-[-25px] [@media(max-width:760px)]:ms-[12%] [overflow-wrap:anywhere] [@media(max-width:760px)]:z-1"
          data-reveal
          style={{ "--reveal-i": 1 } as React.CSSProperties}
        >
          <Leaf size={30} strokeWidth={1.25} />
          <h2 className="text-[clamp(2.25rem,4vw,3.625rem)] mt-6 [@media(max-width:760px)]:text-[min(2.625rem,16vw)] [@media(max-width:760px)]:mt-5">
            {t.about.split("\n").map((line, index) => (
              <span key={index} className="block">
                {line}
              </span>
            ))}
          </h2>
          <p className="text-[1rem] leading-[1.8] mt-6 max-w-85 [@media(max-width:760px)]:mt-5">
            {catalog.settings.description}
          </p>
          <a
            className="inline-flex items-center gap-3.75 min-h-11 border-0 py-1.75 px-0 text-[0.9375rem] underline underline-offset-[5px] hover:text-link-hover mt-6 [@media(max-width:760px)]:mt-5"
            href="#visit"
          >
            {t.visit}
            <ArrowUpRight size={18} />
          </a>
        </div>
      </section>
      <section
        id="visit"
        className="grid grid-cols-[1.2fr_1fr_1fr] items-center gap-12.5 pb-25 w-[min(1320px,88%)] mx-auto [@media(max-width:1100px)]:gap-6.25 [@media(max-width:1100px)]:w-[90%] [@media(max-width:760px)]:grid-cols-1 [@media(max-width:760px)]:gap-7 [@media(max-width:760px)]:pb-16.25"
      >
        <h2
          className="[overflow-wrap:anywhere] text-[3rem] max-w-62.5 [@media(max-width:1100px)]:text-[2.5rem] [@media(max-width:760px)]:text-[2.8125rem] [@media(max-width:760px)]:max-w-none [@media(max-width:760px)]:mb-1.25"
          data-reveal
        >
          {t.visitTitle}
        </h2>
        <div
          className="flex items-start gap-3.75 [&>svg]:shrink-0 [&>svg]:mt-0.5"
          data-reveal
          style={{ "--reveal-i": 1 } as React.CSSProperties}
        >
          <MapPin size={21} />
          <div>
            <h3 className="text-[0.9375rem] mb-2.25">{t.find}</h3>
            <p className="text-[1rem] text-muted-foreground max-w-57.5 [@media(max-width:760px)]:max-w-none">
              {catalog.settings.address.split(/(\+[1-9](?:[ \u00a0-]?\d){6,14})(?![ \u00a0-]?\d)/u).map((part, index) =>
                index % 2 ? <bdi dir="ltr" className="inline-block max-w-full [overflow-wrap:anywhere]" key={index}>{part}</bdi> : part,
              )}
            </p>
          </div>
        </div>
        <div
          className="flex items-start gap-3.75 [&>svg]:shrink-0 [&>svg]:mt-0.5"
          data-reveal
          style={{ "--reveal-i": 2 } as React.CSSProperties}
        >
          <Clock3 size={21} />
          <div>
            <h3 className="text-[0.9375rem] mb-2.25">{t.hours}</h3>
            <p className="text-[1rem] text-muted-foreground max-w-57.5 [@media(max-width:760px)]:max-w-none">
              <OpeningHours hours={catalog.settings.hours} />
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

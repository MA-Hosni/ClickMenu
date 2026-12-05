import { ArrowDown, Leaf } from "lucide-react";
import type { Language } from "../../../lib/types";
import { copy } from "../../../features/storefront/i18n/copy";
import Photo from "../shared/Photo";

export default function RestaurantHero({
  language,
  tagline,
  restaurantName,
}: {
  language: Language;
  tagline: string;
  restaurantName: string;
}) {
  const t = copy[language];
  const heroText =
    tagline === "Good food. Slow mornings." ? t.hero : tagline;

  return (
    <section
      className="grid grid-cols-[43%_57%] min-h-165 pt-12.5 pb-20 w-[min(1320px,88%)] mx-auto [@media(max-width:1100px)]:grid-cols-[45%_55%] [@media(max-width:1100px)]:min-h-150 [@media(max-width:1100px)]:pt-7.5 [@media(max-width:1100px)]:w-[90%] [@media(max-width:760px)]:grid-cols-1 [@media(max-width:760px)]:pt-5 [@media(max-width:760px)]:pb-11.5 [@media(max-width:760px)]:min-h-auto [@media(max-width:760px)]:gap-7"
      aria-labelledby="hero-title"
    >
      <div className="pt-11.25 z-1 [@media(max-width:760px)]:pt-0">
        <h1
          id="hero-title"
          className="text-[clamp(3.875rem,6.7vw,6.375rem)] [@media(max-width:1100px)]:text-[min(4.5rem,6.6vw)] [@media(max-width:760px)]:text-[clamp(2.5rem,12vw,4.375rem)] [@media(max-width:760px)]:tracking-[-0.04em] arabic:tracking-[normal] french:text-[clamp(2.25rem,4.8vw,4.75rem)] french:[@media(max-width:760px)]:text-[clamp(1.875rem,9.5vw,3.875rem)]"
          data-reveal
        >
          {heroText.split("\n").map((line, index) => (
            <span
              key={index}
              className="block wrap-anywhere [@media(max-width:760px)]:whitespace-normal"
            >
              {line}
            </span>
          ))}
        </h1>
        <p
          className="max-w-77.5 mt-7.5 text-[1rem] leading-[1.75] [@media(max-width:760px)]:max-w-82.5 [@media(max-width:760px)]:mt-5 [@media(max-width:760px)]:leading-[1.7]"
          data-reveal
          style={{ "--reveal-i": 1 } as React.CSSProperties}
        >
          {t.intro}
        </p>
        <a
          href="#menu"
          className="inline-flex items-center justify-center gap-6 min-h-12.5 py-3.25 px-6 text-[0.9375rem] font-medium rounded-[30px] border border-transparent bg-primary text-primary-foreground mt-7 [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0 not-disabled:hover:bg-primary-strong [@media(max-width:760px)]:mt-5 [@media(max-width:760px)]:text-[0.8125rem] [@media(max-width:760px)]:min-h-11.5 [@media(max-width:760px)]:py-2.75 [@media(max-width:760px)]:px-5"
          data-reveal
          style={{ "--reveal-i": 2 } as React.CSSProperties}
        >
          {t.explore}
          <ArrowDown size={18} />
        </a>
        <div className="flex items-center gap-2.5 text-[0.8125rem] mt-11 [@media(max-width:760px)]:hidden">
          <Leaf size={18} />
          <span>
            {language === "fr"
              ? "De saison. Tout simplement."
              : language === "ar"
                ? "مكونات موسمية. ببساطة."
                : "Seasonal ingredients. Simple pleasures."}
          </span>
        </div>
      </div>
      <div
        className="relative ps-10 pb-12.5 [@media(max-width:1100px)]:ps-5 [@media(max-width:760px)]:pt-0 [@media(max-width:760px)]:pr-0 [@media(max-width:760px)]:pb-8 [@media(max-width:760px)]:pl-[16%] [@media(max-width:760px)]:mt-1.25"
        data-reveal
        style={{ "--reveal-i": 1 } as React.CSSProperties}
      >
        <div className="overflow-hidden leading-0">
          <Photo
            src="/images/toast.jpg"
            alt="Avocado toast with tomatoes on a ceramic plate"
            className="h-122.5 w-full object-[center_54%] animate-[hero-drift_22s_ease-in-out_infinite_alternate] origin-[60%_40%] [@media(max-width:1100px)]:h-107.5 [@media(max-width:760px)]:h-75 [@media(max-width:760px)]:object-[center_55%]"
            eager
          />
        </div>
        <div className="absolute bottom-0 w-46.25 -inset-s-16.25 bg-background pt-2.25 px-2.25 pb-0 [@media(max-width:1100px)]:w-37.5 [@media(max-width:1100px)]:-inset-s-5 [@media(max-width:760px)]:w-30 [@media(max-width:760px)]:inset-s-0 [@media(max-width:760px)]:bottom-2 [@media(max-width:760px)]:pt-1.5 [@media(max-width:760px)]:px-1.5 [@media(max-width:760px)]:pb-0">
          <Photo
            src="/images/coffee.jpg"
            alt="Freshly made coffee"
            className="h-45 w-full object-[center_60%] [@media(max-width:1100px)]:h-35 [@media(max-width:760px)]:h-30"
            eager
          />
          <span className="block font-serif text-[1.4375rem] py-2.5 px-1.25 leading-none [@media(max-width:760px)]:text-[1.25rem] [@media(max-width:760px)]:py-2 [@media(max-width:760px)]:px-0 arabic:tracking-[normal] arabic:leading-[1.35]">
            {language === "fr"
              ? "Encore un café ?"
              : language === "ar"
                ? "قهوة أخرى؟"
                : "One more coffee?"}
          </span>
        </div>
        <div className="flex justify-between text-[0.8125rem] pt-3 ps-27.5 [@media(max-width:1100px)]:ps-35 [@media(max-width:760px)]:ps-33 [@media(max-width:760px)]:gap-2.5">
          <span className="[@media(max-width:760px)]:whitespace-nowrap">
            {restaurantName}
          </span>
          <span className="[@media(max-width:760px)]:hidden [@media(max-width:760px)]:whitespace-nowrap">
            {language === "fr"
              ? "Prenez votre temps."
              : language === "ar"
                ? "خذ وقتك."
                : "Take your time."}
          </span>
        </div>
      </div>
    </section>
  );
}

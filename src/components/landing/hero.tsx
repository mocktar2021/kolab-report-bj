import { useTranslations } from "next-intl";
import { LaunchPanel } from "@/components/launch/launch-panel";
import { launchInitScript } from "@/components/launch/launch-script";
import { LaunchWatch } from "@/components/launch/launch-watch";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { EdgeLines } from "./edge-lines";
import { HeroCards } from "./hero-cards";

// The hero copy animates with CSS so it starts on first paint, before
// hydration. It starts at half opacity, not zero: Chrome skips a fully
// transparent element as largest contentful paint until a later frame,
// which comes after hydration on a phone (KRB-154). It is the only entrance
// on the page that runs without scrolling.
const enter =
  "motion-safe:animate-in motion-safe:fade-in-50 motion-safe:slide-in-from-bottom-4 motion-safe:fill-mode-both motion-safe:duration-1000 motion-safe:ease-out-expo";

/** `launchAt` is set while production waits for the launch: a countdown takes the place of the buttons (KRB-239). */
export function Hero({ launchAt }: { launchAt?: string }) {
  const t = useTranslations("Landing.hero");

  const actions = (className?: string) => (
    <div
      className={cn(
        enter,
        "mx-auto mt-9 flex max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center motion-safe:delay-200",
        className,
      )}
    >
      <Button asChild size="lg" shape="pill" className="h-12 px-7">
        <Link href="/inscription">{t("primaryCta")}</Link>
      </Button>
      <Button asChild variant="soft" size="lg" shape="pill" className="h-12 px-7">
        <a href="#fonctionnalites">{t("secondaryCta")}</a>
      </Button>
    </div>
  );

  return (
    <section aria-labelledby="hero-title" className="relative pt-14 sm:pt-20 lg:pt-24">
      <EdgeLines side="left" className="top-40 hidden lg:block" />
      <EdgeLines side="right" className="top-40 hidden lg:block" />

      <div className="relative mx-auto max-w-5xl px-4 text-center sm:px-6">
        {/* The kicker names the reports in the words buyers search with (KRB-261). */}
        <h1 id="hero-title" className={cn(enter, "text-display text-foreground")}>
          <span className="mb-5 block font-sans text-sm font-medium leading-normal tracking-normal text-muted-foreground">
            {t("kicker")}
          </span>
          {t.rich("title", {
            line: (chunks) => <span className="block">{chunks}</span>,
          })}
        </h1>
        <p
          className={cn(
            enter,
            "mx-auto mt-6 max-w-[36rem] text-lead text-muted-foreground motion-safe:delay-100",
          )}
        >
          {t("subtitle")}
        </p>
        {launchAt ? (
          <>
            {/*
              The page is static, so a build from before the launch holds both.
              The script picks one before first paint, LaunchWatch at the launch
              second, and the next build after the launch has no countdown.
            */}
            <script dangerouslySetInnerHTML={{ __html: launchInitScript(launchAt) }} />
            <LaunchWatch until={launchAt} />
            <LaunchPanel
              until={launchAt}
              className={cn(enter, "mt-9 motion-safe:delay-200 launched:hidden")}
            />
            {actions("prelaunch:hidden")}
          </>
        ) : (
          actions()
        )}
      </div>

      <HeroCards />
    </section>
  );
}

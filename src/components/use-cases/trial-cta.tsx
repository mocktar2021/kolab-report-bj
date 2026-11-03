import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { TRIAL } from "@/lib/billing/catalog";

/** The trial band at the end of a use-case page (KRB-262) and of a guide (KRB-277). */
export function TrialCta() {
  const t = useTranslations("UseCases.cta");

  return (
    <section
      aria-labelledby="essai-title"
      className="surface-feature relative mt-24 overflow-hidden rounded-[28px] border px-6 py-14 text-center sm:mt-28 sm:px-10"
    >
      <h2 id="essai-title" className="text-h2 text-foreground">
        {t("title")}
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-muted-foreground">{t("subtitle", { days: TRIAL.days })}</p>
      <Button asChild size="lg" shape="pill" className="mt-8 h-12 px-7">
        <Link href="/inscription">{t("trial")}</Link>
      </Button>
    </section>
  );
}

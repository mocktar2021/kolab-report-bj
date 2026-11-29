"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { AlertCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { confirmTotpSetup, startTotpSetup, type TotpConfirm, type TotpSetup } from "./two-factor-actions";

const STATUS_ID = "two-factor-status";

/** Authenticator app for the operator page (KRB-287). Shown to operators only. */
export function TwoFactor({ enrolled }: { enrolled: boolean }) {
  const t = useTranslations("Account.twoFactor");
  const [setup, setSetup] = useState<TotpSetup>({ status: enrolled ? "enrolled" : "idle" });
  const [starting, startTransition] = useTransition();
  const [confirm, confirmAction, confirming] = useActionState<TotpConfirm, FormData>(confirmTotpSetup, {
    status: "idle",
  });

  if (setup.status === "enrolled" || confirm.status === "enrolled") {
    return (
      <div className="mt-4 space-y-3 text-sm">
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-highlight" aria-hidden="true" />
          {t("active")}
        </p>
        <Link
          href="/operateur"
          className="inline-block rounded font-medium text-foreground underline underline-offset-4 hover:text-highlight"
        >
          {t("openOperatorPage")}
        </Link>
      </div>
    );
  }

  if (setup.status === "pending") {
    const failed = confirm.status === "error";
    return (
      <div className="mt-4 space-y-4 text-sm">
        <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>{t("stepScan")}</li>
          <li>{t("stepCode")}</li>
        </ol>
        {/* eslint-disable-next-line @next/next/no-img-element -- an SVG data URL from Supabase Auth, not a static asset */}
        <img
          src={setup.qrCode}
          alt={t("qrAlt")}
          width={176}
          height={176}
          className="rounded-lg border bg-white p-2"
        />
        <div>
          <p className="text-muted-foreground">{t("secretLabel")}</p>
          <code className="mt-1 block break-all rounded-md bg-muted px-3 py-2 font-mono text-xs">
            {setup.secret}
          </code>
        </div>
        <form action={confirmAction} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="factorId" value={setup.factorId} />
          <div className="space-y-2">
            <Label htmlFor="two-factor-code">{t("codeLabel")}</Label>
            <Input
              id="two-factor-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              className="w-40 font-mono tracking-widest"
              aria-invalid={failed}
              aria-describedby={STATUS_ID}
            />
          </div>
          <Button type="submit" shape="pill" className="h-10" disabled={confirming}>
            {t("confirm")}
          </Button>
        </form>
        <p id={STATUS_ID} role="status" aria-live="polite">
          {failed ? (
            <span className="flex items-start gap-2 text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t(`errors.${confirm.error}`)}
            </span>
          ) : (
            <span className="text-muted-foreground">{t("otherSessions")}</span>
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3 text-sm">
      <Button
        type="button"
        variant="outline"
        shape="pill"
        disabled={starting}
        onClick={() => startTransition(async () => setSetup(await startTotpSetup()))}
      >
        {t("start")}
      </Button>
      {setup.status === "error" ? (
        <p role="alert" className="flex items-start gap-2 text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t(`errors.${setup.error}`)}
        </p>
      ) : null}
    </div>
  );
}

"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { verifyOperatorCode, type OperatorCodeState } from "./actions";

const STATUS_ID = "operator-code-status";

/** Asks for the code of the authenticator app before the page shows anything. */
export function CodeForm() {
  const t = useTranslations("Operator.code");
  const [state, formAction, pending] = useActionState<OperatorCodeState, FormData>(verifyOperatorCode, {
    status: "idle",
  });
  const failed = state.status === "error";

  return (
    <form action={formAction} noValidate className="mt-6 space-y-3">
      <div className="space-y-2">
        <Label htmlFor="operator-code">{t("label")}</Label>
        <Input
          id="operator-code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
          className="w-40 font-mono tracking-widest"
          aria-invalid={failed}
          aria-describedby={STATUS_ID}
        />
      </div>
      <Button type="submit" shape="pill" disabled={pending}>
        {t("submit")}
      </Button>
      <p id={STATUS_ID} role="status" aria-live="polite" className="text-sm">
        {failed ? (
          <span className="flex items-start gap-2 text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t(`errors.${state.error}`)}
          </span>
        ) : (
          <span className="text-muted-foreground">{t("hint")}</span>
        )}
      </p>
    </form>
  );
}

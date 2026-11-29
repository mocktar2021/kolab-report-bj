"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { log } from "@/lib/log";
import { isOperator, verifiedTotpFactorId } from "@/lib/operator/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/user";

// The code step of /fr/operateur (KRB-287): a code from the authenticator
// app raises the session to aal2, which the operator_* functions require.

export type OperatorCodeState = { status: "idle" } | { status: "error"; error: "invalidCode" | "generic" };

const codeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/);

export async function verifyOperatorCode(
  _prev: OperatorCodeState,
  formData: FormData,
): Promise<OperatorCodeState> {
  const user = await getCurrentUser();
  // Same answer as a wrong code for anyone else: nothing says the page exists.
  if (!user || !(await isOperator())) return { status: "error", error: "invalidCode" };
  const code = codeSchema.safeParse(formData.get("code"));
  if (!code.success) return { status: "error", error: "invalidCode" };

  // The factor comes from the session, never from the form.
  const factorId = await verifiedTotpFactorId();
  if (!factorId) return { status: "error", error: "generic" };

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.data });
  if (error) {
    log.warn("operator: MFA code refused", { userId: user.id, error: error.message });
    return { status: "error", error: "invalidCode" };
  }

  const locale = await getLocale();
  return redirect({ href: "/operateur", locale });
}

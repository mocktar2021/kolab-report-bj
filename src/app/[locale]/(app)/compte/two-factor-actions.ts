"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { log } from "@/lib/log";
import { isOperator } from "@/lib/operator/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { uuidSchema } from "@/lib/workspaces/schemas";

// Authenticator app of /fr/compte, for operators only (KRB-287). The
// operator page needs a session that passed MFA. Every action checks the
// operator list again: a server action can be called without the page.

const FRIENDLY_NAME = "KolabReport";

export type TotpSetup =
  | { status: "idle" }
  | { status: "pending"; factorId: string; qrCode: string; secret: string }
  | { status: "enrolled" }
  | { status: "error"; error: "notAllowed" | "generic" };

/**
 * Starts the set-up: a new TOTP factor with its QR code and secret. An
 * earlier set-up never confirmed is removed first, so a second try works.
 */
export async function startTotpSetup(): Promise<TotpSetup> {
  const user = await getCurrentUser();
  if (!user || !(await isOperator())) return { status: "error", error: "notAllowed" };

  const supabase = await createClient();
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) {
    log.error("account: could not list the MFA factors", { userId: user.id, error: listError.message });
    return { status: "error", error: "generic" };
  }
  // `totp` lists the verified factors only.
  if (factors.totp.length > 0) return { status: "enrolled" };

  for (const factor of factors.all) {
    if (factor.factor_type !== "totp" || factor.status === "verified") continue;
    const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
    if (error) {
      log.error("account: could not remove an unfinished MFA set-up", {
        userId: user.id,
        error: error.message,
      });
      return { status: "error", error: "generic" };
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: FRIENDLY_NAME,
    issuer: FRIENDLY_NAME,
  });
  if (error || !data) {
    log.error("account: could not start the MFA set-up", { userId: user.id, error: error?.message });
    return { status: "error", error: "generic" };
  }
  return { status: "pending", factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export type TotpConfirm =
  | { status: "idle" }
  | { status: "enrolled" }
  | { status: "error"; error: "invalidCode" | "notAllowed" | "generic" };

const confirmSchema = z.object({
  factorId: uuidSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
});

/** Checks the first code from the app. On success the factor is active and the session is at aal2. */
export async function confirmTotpSetup(_prev: TotpConfirm, formData: FormData): Promise<TotpConfirm> {
  const user = await getCurrentUser();
  if (!user || !(await isOperator())) return { status: "error", error: "notAllowed" };
  const parsed = confirmSchema.safeParse({ factorId: formData.get("factorId"), code: formData.get("code") });
  if (!parsed.success) return { status: "error", error: "invalidCode" };

  // Supabase Auth only accepts a factor of the signed-in user.
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify(parsed.data);
  if (error) {
    log.warn("account: MFA set-up code refused", { userId: user.id, error: error.message });
    return { status: "error", error: "invalidCode" };
  }

  revalidatePath("/", "layout");
  return { status: "enrolled" };
}

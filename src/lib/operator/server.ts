import "server-only";
import { cache } from "react";
import { log } from "@/lib/log";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

// The operator page (KRB-287). Everything goes through the operator_*
// functions as the signed-in user: the database decides who is an operator
// and refuses any session that has not passed MFA (aal2). Nothing here uses
// the service role.

type Rows<Name extends keyof Database["public"]["Functions"]> =
  Database["public"]["Functions"][Name]["Returns"];

// The generated types call every column non-null. These can be null: an
// organization without a plan or a report, a purchase not paid yet.
type WithNull<Row, Key extends keyof Row> = Omit<Row, Key> & { [K in Key]: Row[K] | null };

export type OperatorSummary = Rows<"operator_summary">[number];
export type OperatorSignupDay = Rows<"operator_signups">[number];
export type OperatorOrganization = WithNull<
  Rows<"operator_organizations">[number],
  "owner_name" | "owner_email" | "state" | "plan" | "source" | "ends_at" | "last_activity"
>;
export type OperatorPayment = WithNull<Rows<"operator_payments">[number], "organization_name" | "paid_at">;
export type OperatorAiDay = Rows<"operator_ai_by_day">[number];
export type OperatorAiOrganization = Rows<"operator_ai_top_organizations">[number];

export type OperatorData = {
  summary: OperatorSummary;
  signups: OperatorSignupDay[];
  organizations: OperatorOrganization[];
  payments: OperatorPayment[];
  aiByDay: OperatorAiDay[];
  aiTop: OperatorAiOrganization[];
};

export const OPERATOR_DAYS = 30;
export const OPERATOR_PAYMENT_DAYS = 90;
export const OPERATOR_AI_TOP = 5;

/** Postgres "insufficient_privilege": raised by private.operator_check(). */
const NOT_ALLOWED = "42501";

export type OperatorView =
  /** Not an operator: the page answers 404. */
  | { kind: "none" }
  /** An operator without a verified authenticator app: set it up on /fr/compte. */
  | { kind: "enrol" }
  /** An operator whose session has not passed MFA yet: ask for the code. */
  | { kind: "code" }
  | { kind: "ready"; data: OperatorData }
  | { kind: "error" };

/** True when the signed-in user is listed in private.operators. One call per request. */
export const isOperator = cache(async (): Promise<boolean> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("is_operator");
  if (error) {
    log.error("operator: could not check the operator list", { error: error.message });
    return false;
  }
  return data === true;
});

/** The verified authenticator app of the signed-in user, if any. */
export async function verifiedTotpFactorId(): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) {
    log.error("operator: could not list the MFA factors", { error: error.message });
    return null;
  }
  // listFactors puts only verified factors in `totp`.
  return data.totp[0]?.id ?? null;
}

/**
 * What /fr/operateur shows to the signed-in user. The summary call comes
 * first: it refuses a session without MFA, and when it answers it records
 * the view in private.audit_events.
 */
export async function getOperatorView(): Promise<OperatorView> {
  if (!(await isOperator())) return { kind: "none" };
  if (!(await verifiedTotpFactorId())) return { kind: "enrol" };

  const supabase = await createClient();
  const summary = await supabase.rpc("operator_summary");
  if (summary.error?.code === NOT_ALLOWED) return { kind: "code" };
  if (summary.error || !summary.data?.[0]) {
    log.error("operator: could not read the summary", { error: summary.error?.message });
    return { kind: "error" };
  }

  const [signups, organizations, payments, aiByDay, aiTop] = await Promise.all([
    supabase.rpc("operator_signups", { p_days: OPERATOR_DAYS }),
    supabase.rpc("operator_organizations"),
    supabase.rpc("operator_payments", { p_days: OPERATOR_PAYMENT_DAYS }),
    supabase.rpc("operator_ai_by_day", { p_days: OPERATOR_DAYS }),
    supabase.rpc("operator_ai_top_organizations", { p_limit: OPERATOR_AI_TOP }),
  ]);
  const failed = [signups, organizations, payments, aiByDay, aiTop].find((result) => result.error);
  if (failed?.error) {
    log.error("operator: could not read the page data", { error: failed.error.message });
    return { kind: "error" };
  }

  return {
    kind: "ready",
    data: {
      summary: summary.data[0],
      signups: signups.data ?? [],
      organizations: organizations.data ?? [],
      payments: payments.data ?? [],
      aiByDay: aiByDay.data ?? [],
      aiTop: aiTop.data ?? [],
    },
  };
}

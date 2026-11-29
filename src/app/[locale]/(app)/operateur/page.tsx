import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AlertCircle, AlertTriangle, ShieldCheck } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { formatBillingDate, formatBillingDay, formatXof } from "@/lib/billing/format";
import {
  getOperatorView,
  isOperator,
  OPERATOR_AI_TOP,
  OPERATOR_DAYS,
  OPERATOR_PAYMENT_DAYS,
  type OperatorData,
  type OperatorOrganization,
} from "@/lib/operator/server";
import { cn } from "@/lib/utils";
import { CodeForm } from "./code-form";

// Read-only operator page (KRB-287). Not linked anywhere but from the
// operator's own account page. Anyone else gets the normal 404 page, with
// the default title, so nothing tells that it exists.
export const dynamic = "force-dynamic";

/** Runbook of stuck purchases, in the public repository. */
const STUCK_PURCHASES_RUNBOOK =
  "https://github.com/mocktar2021/kolab-report-bj/blob/master/docs/operations/billing.md#stuck-purchases-and-refunds";

const FILTERS = ["toutes", "essai", "payantes", "lecture-seule"] as const;
type Filter = (typeof FILTERS)[number];

/** ?filtre=essai, payantes or lecture-seule. Anything else shows every organization. */
function filterOf(value: string | string[] | undefined): Filter {
  return FILTERS.find((filter) => filter === value) ?? "toutes";
}

function matches(organization: OperatorOrganization, filter: Filter): boolean {
  const readOnly = organization.state === "read_only";
  switch (filter) {
    case "toutes":
      return true;
    case "essai":
      return organization.plan === "trial" && !readOnly;
    case "payantes":
      return organization.source === "purchase" && !readOnly;
    case "lecture-seule":
      return readOnly;
  }
}

// Values the database returns, each with its label in messages/fr.json.
const PLANS = ["trial", "independant", "cabinet", "institution", "mission"] as const;
const STATUSES = ["pending", "paid", "expired", "refunded", "review"] as const;
const METHODS = ["fedapay", "bank_transfer", "manual"] as const;

function oneOf<T extends string>(values: readonly T[], value: string | null): value is T {
  return values.includes(value as T);
}

const COUNT = new Intl.NumberFormat("fr-FR");
const USD = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export async function generateMetadata(): Promise<Metadata> {
  if (!(await isOperator())) return {};
  const t = await getTranslations("Operator");
  return { title: t("metaTitle") };
}

export default async function OperatorPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: "fr" }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const view = await getOperatorView();
  if (view.kind === "none") notFound();
  const t = await getTranslations("Operator");
  const filter = filterOf((await searchParams).filtre);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12 motion-safe:animate-in motion-safe:fade-in-50 motion-safe:duration-500">
      <header>
        <h1 className="text-h2 text-foreground">{t("title")}</h1>
        <p className="mt-1 text-small text-muted-foreground">{t("subtitle")}</p>
      </header>

      {view.kind === "enrol" ? (
        <section className="surface-card mt-8 max-w-xl rounded-2xl border p-5 shadow-sm sm:p-6">
          <h2 className="flex items-center gap-2 font-medium">
            <ShieldCheck className="size-4 text-highlight" aria-hidden="true" />
            {t("enrol.title")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("enrol.description")}</p>
          <Link
            href="/compte#double-authentification"
            className="mt-4 inline-block rounded text-sm font-medium text-foreground underline underline-offset-4 hover:text-highlight"
          >
            {t("enrol.link")}
          </Link>
        </section>
      ) : view.kind === "code" ? (
        <section className="surface-card mt-8 max-w-xl rounded-2xl border p-5 shadow-sm sm:p-6">
          <h2 className="flex items-center gap-2 font-medium">
            <ShieldCheck className="size-4 text-highlight" aria-hidden="true" />
            {t("code.title")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("code.description")}</p>
          <CodeForm />
        </section>
      ) : view.kind === "error" ? (
        <p role="alert" className="mt-8 flex items-start gap-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t("error")}
        </p>
      ) : (
        <Dashboard data={view.data} filter={filter} />
      )}
    </div>
  );
}

async function Dashboard({ data, filter }: { data: OperatorData; filter: Filter }) {
  const t = await getTranslations("Operator");
  const { summary } = data;
  const signups30 = data.signups.reduce((sum, day) => sum + day.accounts, 0);
  const aiCost30 = data.aiByDay.reduce((sum, day) => sum + Number(day.cost_usd), 0);
  const blocked = summary.stuck_purchases + summary.review_purchases;

  return (
    <>
      <section aria-labelledby="summary-title" className="mt-8">
        <h2 id="summary-title" className="sr-only">
          {t("summary.title")}
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
          <Tile
            label={t("summary.accounts")}
            value={COUNT.format(summary.total_accounts)}
            hint={t("summary.accountsHint", { count: summary.unconfirmed_accounts })}
          />
          <Tile label={t("summary.signups", { days: OPERATOR_DAYS })} value={COUNT.format(signups30)} />
          <Tile label={t("summary.organizations")} value={COUNT.format(summary.organizations)} />
          <Tile
            label={t("summary.paid")}
            value={`${formatXof(summary.paid_this_month_xof)} FCFA`}
            hint={t("summary.paidHint")}
          />
          <Tile
            label={t("summary.blocked")}
            value={COUNT.format(blocked)}
            hint={t("summary.blockedHint", {
              stuck: summary.stuck_purchases,
              review: summary.review_purchases,
            })}
            warn={blocked > 0}
          />
          <Tile
            label={t("summary.aiCost", { days: OPERATOR_DAYS })}
            value={USD.format(aiCost30)}
            hint={t("summary.aiCostHint")}
          />
        </ul>
        {blocked > 0 ? (
          <p
            role="status"
            className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              {t("summary.blockedNotice")}{" "}
              <a
                href={STUCK_PURCHASES_RUNBOOK}
                target="_blank"
                rel="noreferrer"
                className="font-medium underline underline-offset-4"
              >
                {t("summary.runbook")}
              </a>
            </span>
          </p>
        ) : null}
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <SignupDays data={data} />
        <AiDays data={data} />
      </div>

      <Organizations data={data} filter={filter} />
      <Payments data={data} />
      <AiTop data={data} />
    </>
  );
}

function Tile({ label, value, hint, warn }: { label: string; value: string; hint?: string; warn?: boolean }) {
  return (
    <li className={cn("surface-card rounded-2xl border p-4 shadow-sm", warn && "border-amber-500/40")}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </li>
  );
}

function Card({
  id,
  title,
  description,
  children,
  className,
}: {
  id: string;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className={cn("surface-card overflow-hidden rounded-2xl border shadow-sm", className)}
    >
      <div className="border-b px-5 py-4">
        <h2 id={`${id}-title`} className="font-medium">
          {title}
        </h2>
        {description ? <p className="mt-1 text-xs text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** A table that scrolls sideways inside its card on narrow screens. */
function Table({
  labelledBy,
  caption,
  children,
}: {
  labelledBy: string;
  caption: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="region"
      aria-labelledby={labelledBy}
      tabIndex={0}
      className="overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

const th = "px-4 py-2.5 text-left font-medium whitespace-nowrap";
const thNum = "px-4 py-2.5 text-right font-medium whitespace-nowrap";
const td = "px-4 py-2.5 align-top";
const tdNum = "px-4 py-2.5 text-right align-top tabular-nums whitespace-nowrap";

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-6 text-sm text-muted-foreground">{children}</p>;
}

async function SignupDays({ data }: { data: OperatorData }) {
  const t = await getTranslations("Operator.signups");
  const days = data.signups.filter((day) => day.accounts > 0).reverse();

  return (
    <Card id="signups" title={t("title", { days: OPERATOR_DAYS })} description={t("description")}>
      {days.length === 0 ? (
        <Empty>{t("empty")}</Empty>
      ) : (
        <Table labelledBy="signups-title" caption={t("title", { days: OPERATOR_DAYS })}>
          <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className={th}>
                {t("day")}
              </th>
              <th scope="col" className={thNum}>
                {t("accounts")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {days.map((day) => (
              <tr key={day.day}>
                <td className={td}>{formatBillingDay(day.day)}</td>
                <td className={tdNum}>{COUNT.format(day.accounts)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

async function AiDays({ data }: { data: OperatorData }) {
  const t = await getTranslations("Operator.ai");
  const days = data.aiByDay.filter((day) => day.drafts > 0 || Number(day.cost_usd) > 0).reverse();

  return (
    <Card id="ai-days" title={t("daysTitle", { days: OPERATOR_DAYS })} description={t("daysDescription")}>
      {days.length === 0 ? (
        <Empty>{t("daysEmpty")}</Empty>
      ) : (
        <Table labelledBy="ai-days-title" caption={t("daysTitle", { days: OPERATOR_DAYS })}>
          <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className={th}>
                {t("day")}
              </th>
              <th scope="col" className={thNum}>
                {t("drafts")}
              </th>
              <th scope="col" className={thNum}>
                {t("cost")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {days.map((day) => (
              <tr key={day.day}>
                <td className={td}>{formatBillingDay(day.day)}</td>
                <td className={tdNum}>{COUNT.format(day.drafts)}</td>
                <td className={tdNum}>{USD.format(Number(day.cost_usd))}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

async function Organizations({ data, filter }: { data: OperatorData; filter: Filter }) {
  const t = await getTranslations("Operator.organizations");
  const rows = data.organizations.filter((organization) => matches(organization, filter));

  const planLabel = (organization: OperatorOrganization) => {
    if (organization.state === "read_only") return t("plan.readOnly");
    if (organization.source === "launch") return t("plan.launch");
    const plan = organization.plan;
    const label = oneOf(PLANS, plan) ? t(`plan.${plan}`) : t("plan.none");
    return organization.source === "manual" ? t("plan.granted", { plan: label }) : label;
  };

  return (
    <Card id="organizations" title={t("title")} description={t("description")} className="mt-6">
      <nav aria-label={t("filterLabel")} className="flex flex-wrap gap-2 border-b px-5 py-3">
        {FILTERS.map((value) => (
          <Link
            key={value}
            href={value === "toutes" ? "/operateur" : `/operateur?filtre=${value}`}
            aria-current={value === filter ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              value === filter ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
            )}
          >
            {t(`filters.${value}`)}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <Empty>{t("empty")}</Empty>
      ) : (
        <Table labelledBy="organizations-title" caption={t("title")}>
          <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className={th}>
                {t("name")}
              </th>
              <th scope="col" className={th}>
                {t("owner")}
              </th>
              <th scope="col" className={thNum}>
                {t("members")}
              </th>
              <th scope="col" className={thNum}>
                {t("reports")}
              </th>
              <th scope="col" className={th}>
                {t("plan.title")}
              </th>
              <th scope="col" className={th}>
                {t("lastActivity")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((organization) => (
              <tr key={organization.organization_id}>
                <td className={td}>
                  <span className="block font-medium">{organization.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t("createdOn", { date: formatBillingDate(organization.created_at) })}
                  </span>
                </td>
                <td className={td}>
                  <span className="block">
                    {organization.owner_name || organization.owner_email || t("noOwner")}
                  </span>
                  {organization.owner_name && organization.owner_email ? (
                    <span className="block text-xs text-muted-foreground">{organization.owner_email}</span>
                  ) : null}
                </td>
                <td className={tdNum}>{COUNT.format(organization.members)}</td>
                <td className={tdNum}>{COUNT.format(organization.reports)}</td>
                <td className={td}>
                  <span className="block whitespace-nowrap">{planLabel(organization)}</span>
                  {organization.ends_at && organization.state !== "read_only" ? (
                    <span className="block text-xs text-muted-foreground">
                      {t(organization.state === "grace" ? "plan.graceUntil" : "plan.until", {
                        date: formatBillingDate(organization.ends_at),
                      })}
                    </span>
                  ) : null}
                </td>
                <td className={cn(td, "whitespace-nowrap")}>
                  {organization.last_activity
                    ? formatBillingDate(organization.last_activity)
                    : t("noActivity")}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

async function Payments({ data }: { data: OperatorData }) {
  const t = await getTranslations("Operator.payments");

  return (
    <Card
      id="payments"
      title={t("title", { days: OPERATOR_PAYMENT_DAYS })}
      description={t("description")}
      className="mt-6"
    >
      {data.payments.length === 0 ? (
        <Empty>{t("empty")}</Empty>
      ) : (
        <Table labelledBy="payments-title" caption={t("title", { days: OPERATOR_PAYMENT_DAYS })}>
          <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className={th}>
                {t("date")}
              </th>
              <th scope="col" className={th}>
                {t("organization")}
              </th>
              <th scope="col" className={th}>
                {t("offer")}
              </th>
              <th scope="col" className={thNum}>
                {t("amount")}
              </th>
              <th scope="col" className={th}>
                {t("method.title")}
              </th>
              <th scope="col" className={th}>
                {t("status.title")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.payments.map((payment) => (
              <tr key={payment.purchase_id}>
                <td className={cn(td, "whitespace-nowrap")}>{formatBillingDate(payment.created_at)}</td>
                <td className={td}>{payment.organization_name ?? t("deletedOrganization")}</td>
                <td className={td}>{payment.offer_label}</td>
                <td className={tdNum}>{`${formatXof(payment.amount_xof)} FCFA`}</td>
                <td className={cn(td, "whitespace-nowrap")}>
                  {oneOf(METHODS, payment.method) ? t(`method.${payment.method}`) : payment.method}
                </td>
                <td className={cn(td, "whitespace-nowrap")}>
                  <span className="block">
                    {oneOf(STATUSES, payment.status) ? t(`status.${payment.status}`) : payment.status}
                  </span>
                  {payment.paid_at ? (
                    <span className="block text-xs text-muted-foreground">
                      {t("paidOn", { date: formatBillingDate(payment.paid_at) })}
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

async function AiTop({ data }: { data: OperatorData }) {
  const t = await getTranslations("Operator.ai");

  return (
    <Card
      id="ai-top"
      title={t("topTitle", { count: OPERATOR_AI_TOP })}
      description={t("topDescription")}
      className="mt-6"
    >
      {data.aiTop.length === 0 ? (
        <Empty>{t("topEmpty")}</Empty>
      ) : (
        <Table labelledBy="ai-top-title" caption={t("topTitle", { count: OPERATOR_AI_TOP })}>
          <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className={th}>
                {t("organization")}
              </th>
              <th scope="col" className={thNum}>
                {t("drafts")}
              </th>
              <th scope="col" className={thNum}>
                {t("cost")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.aiTop.map((row) => (
              <tr key={row.organization_id}>
                <td className={td}>{row.name}</td>
                <td className={tdNum}>{COUNT.format(row.drafts)}</td>
                <td className={tdNum}>{USD.format(Number(row.cost_usd))}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

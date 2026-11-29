import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./a11y";
import { adminClient, createTestUser, createWorkspaceFor, signedInClient, type TestUser } from "./supabase";
import { nextTotpStep, totpCode, totpStep } from "./totp";

// KRB-287: the read-only operator page. Customers get the 404 page and no
// data from the operator_* functions. The operator of the seed sets up an
// authenticator app on /fr/compte, then reaches /fr/operateur with a code.
test.describe.configure({ mode: "serial" });

// supabase/seed.sql: Odile Opératrice, listed in private.operators.
const OPERATOR: TestUser = {
  id: "5eed0000-0000-4000-8000-000000000006",
  name: "Odile Opératrice",
  email: "operateur@kolabreport.test",
  password: "Kolab-demo-2026",
};

async function signIn(page: Page, user: TestUser) {
  await page.goto("/fr/connexion");
  await page.getByLabel("Adresse e-mail").fill(user.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => !url.pathname.endsWith("/connexion"));
}

/** Starts every run without an authenticator app, as on a fresh database. */
async function removeOperatorFactors() {
  const admin = adminClient();
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: OPERATOR.id });
  if (error) throw error;
  for (const factor of data.factors) {
    const { error: deleteError } = await admin.auth.admin.mfa.deleteFactor({
      id: factor.id,
      userId: OPERATOR.id,
    });
    if (deleteError) throw deleteError;
  }
}

test("a customer gets the 404 page and no operator data", async ({ page }) => {
  const owner = await createTestUser("Clarisse Cliente");
  await createWorkspaceFor(owner, "Cliente Abomey");

  const api = await signedInClient(owner);
  const { data: isOperator } = await api.rpc("is_operator");
  expect(isOperator).toBe(false);
  for (const call of [
    api.rpc("operator_summary"),
    api.rpc("operator_organizations"),
    api.rpc("operator_payments", { p_days: 90 }),
  ]) {
    const { data, error } = await call;
    expect(error?.code).toBe("42501");
    expect(data).toBeNull();
  }

  await signIn(page, owner);
  const answer = await page.goto("/fr/operateur");
  expect(answer?.status()).toBe(404);
  await expect(page).not.toHaveTitle(/opérateur/i);

  await page.goto("/fr/compte");
  await expect(page.getByRole("heading", { level: 1, name: "Mon compte" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Double authentification" })).toHaveCount(0);
});

test("the operator sets up the app, then needs a code for the page", async ({ page, browser }) => {
  test.setTimeout(150_000);
  await removeOperatorFactors();
  // A new organization, so it is among the 500 newest the page lists.
  await createWorkspaceFor(await createTestUser("Ophélie Organisation"), "Opérateur Ouidah");

  await signIn(page, OPERATOR);
  await page.goto("/fr/operateur");
  await expect(page.getByRole("heading", { level: 1, name: "Page opérateur" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Double authentification requise" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Organisations", exact: true })).toHaveCount(0);

  // Set-up on the account page.
  await page.getByRole("link", { name: "Configurer la double authentification" }).click();
  await page.waitForURL(/\/fr\/compte/);
  await page.getByRole("button", { name: "Configurer l'application" }).click();
  await expect(
    page.getByRole("img", { name: "QR code à scanner avec votre application d'authentification" }),
  ).toBeVisible();
  const secret = (await page.locator("#double-authentification code").textContent())?.trim() ?? "";
  expect(secret).toMatch(/^[A-Z2-7]+=*$/);

  await page.getByLabel("Code à 6 chiffres").fill("000000");
  await page.getByRole("button", { name: "Activer", exact: true }).click();
  await expect(page.getByText("Ce code ne correspond pas.")).toBeVisible();

  let step = totpStep();
  await page.getByLabel("Code à 6 chiffres").fill(totpCode(secret, step));
  await page.getByRole("button", { name: "Activer", exact: true }).click();
  await expect(page.getByText("La double authentification est active.")).toBeVisible();

  // The set-up raised this session to aal2: the page opens at once.
  await page.getByRole("link", { name: "Ouvrir la page opérateur" }).click();
  await page.waitForURL(/\/fr\/operateur$/);
  await expect(page.getByRole("heading", { name: "Organisations", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: /Cabinet Opérateur Ouidah/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Paiements sur 90 jours" })).toBeVisible();

  // A new sign-in starts at aal1: the code comes first.
  const context = await browser.newContext();
  const other = await context.newPage();
  await signIn(other, OPERATOR);
  await other.goto("/fr/operateur");
  await expect(other.getByRole("heading", { name: "Code de vérification" })).toBeVisible();
  await expect(other.getByRole("heading", { name: "Organisations", exact: true })).toHaveCount(0);

  await other.getByLabel("Code", { exact: true }).fill("000000");
  await other.getByRole("button", { name: "Vérifier", exact: true }).click();
  await expect(other.getByText("Ce code ne correspond pas.")).toBeVisible();

  step = await nextTotpStep(step);
  await other.getByLabel("Code", { exact: true }).fill(totpCode(secret, step));
  await other.getByRole("button", { name: "Vérifier", exact: true }).click();
  await expect(other.getByRole("heading", { name: "Organisations", exact: true })).toBeVisible();
  await expect(other.getByRole("link", { name: "En essai" })).toBeVisible();
  await expectNoAxeViolations(other, "operator page");

  await other.getByRole("link", { name: "Payantes" }).click();
  await other.waitForURL(/filtre=payantes/);
  await expect(other.getByRole("link", { name: "Payantes" })).toHaveAttribute("aria-current", "page");
  await context.close();

  await removeOperatorFactors();
});

import { appendFileSync } from "node:fs";
import { errors, expect, test as setup, type Page } from "@playwright/test";
import { CAPTCHA_FIELD } from "../../src/lib/auth/captcha";
import { SESSION_FILE, captchaOn, escapeRegExp, fillSecret, hasAccount, smoke } from "./support";

// Signs in with the smoke account through the sign-in form, makes the smoke
// workspace the current one and saves the session for signed-in.spec.ts.
// The project runs without a trace (playwright.smoke.config.ts) and the
// fields are filled with fillSecret, so the password is in no report.

setup.skip(!hasAccount, "Set SMOKE_EMAIL and SMOKE_PASSWORD to run the signed-in checks");

/** Cookie the workspace switcher sets (src/lib/workspaces/server.ts). */
const CURRENT_WORKSPACE_COOKIE = "kr-espace";

/** How long the Turnstile widget gets to let the browser through. */
const CAPTCHA_TOKEN_WAIT = 30_000;

/** Why the signed-in checks are skipped when Turnstile gives no token. */
const NO_CAPTCHA_TOKEN =
  "Turnstile gave the headless browser no token, so the smoke account cannot sign in here. " +
  "The signed-in checks run on staging, where the captcha is off (KRB-234)";

/**
 * With the captcha on (production), Supabase refuses a sign-in without the
 * token the Turnstile widget puts in the form. In Managed mode the widget may
 * let the runner through on its own, or show a challenge that no test can
 * solve. False in that second case.
 */
async function captchaTokenReady(page: Page): Promise<boolean> {
  if (!(await captchaOn(page))) return true;
  try {
    await page.waitForFunction(
      (name) => Boolean(document.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value),
      CAPTCHA_FIELD,
      { timeout: CAPTCHA_TOKEN_WAIT, polling: 250 },
    );
    return true;
  } catch (error) {
    if (error instanceof errors.TimeoutError) return false;
    throw error;
  }
}

/**
 * A skipped test shows its reason in the HTML report only. On GitHub the
 * reason also goes in a warning on the run and in the run summary, under the
 * "Signed-in checks: on" line that smoke.yml writes before the tests.
 */
function reportSkipOnGitHub(reason: string) {
  if (!process.env.GITHUB_ACTIONS) return;
  console.log(`::warning title=Smoke tests::Signed-in checks skipped. ${reason}.`);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) appendFileSync(summary, `- Signed-in checks: skipped. ${reason}.\n`);
}

async function signIn(page: Page) {
  await page.goto("/fr/connexion");
  await fillSecret(page.getByLabel("Adresse e-mail"), smoke.email ?? "");
  await fillSecret(page.getByLabel("Mot de passe", { exact: true }), smoke.password ?? "");
  if (!(await captchaTokenReady(page))) {
    reportSkipOnGitHub(NO_CAPTCHA_TOKEN);
    // The projects that depend on this one still run: signed-in.spec.ts skips
    // its tests when there is no session file.
    setup.skip(true, NO_CAPTCHA_TOKEN);
  }
  await page.getByRole("button", { name: "Se connecter" }).click();

  // Either the dashboard opens or the form says why not.
  const alert = page.getByRole("main").getByRole("alert");
  await expect(page.getByRole("heading", { name: "Tableau de bord", level: 1 }).or(alert)).toBeVisible();
  if (page.url().includes("/fr/connexion")) {
    throw new Error(`The smoke account could not sign in: "${await alert.innerText()}"`);
  }
  await expect(page).toHaveURL(/\/fr\/tableau-de-bord$/);
}

async function selectSmokeWorkspace(page: Page, baseURL: string) {
  const main = page.getByRole("main");
  if (await main.getByRole("heading", { name: "Créez votre premier espace de travail" }).isVisible()) {
    throw new Error("The smoke account has no workspace yet. Create it once: docs/operations/smoke-tests.md");
  }

  if (smoke.workspaceId) {
    await page.context().addCookies([
      {
        name: CURRENT_WORKSPACE_COOKIE,
        value: smoke.workspaceId,
        url: baseURL,
        httpOnly: true,
        sameSite: "Lax",
        secure: baseURL.startsWith("https://"),
      },
    ]);
    await page.reload();
    // Only an owner or admin of SMOKE_WORKSPACE_ID gets this link to it.
    await expect(
      main.getByRole("link", { name: "Gérer les membres" }),
      "SMOKE_WORKSPACE_ID is not a workspace the smoke account manages",
    ).toHaveAttribute("href", `/fr/espaces/${smoke.workspaceId}/membres`);
    return;
  }

  const name = smoke.workspaceName;
  const switcher = page.getByRole("button", { name: /^Espace de travail actuel : / });
  // The switcher's name is "Espace de travail actuel : <name>" (KRB-222).
  const current = page.getByRole("button", { name: `Espace de travail actuel : ${name}`, exact: true });
  if ((await current.count()) === 0) {
    await switcher.click();
    // The item's name is the workspace name followed by the role.
    const item = page.getByRole("menuitemradio", { name: new RegExp(`^${escapeRegExp(name)}(\\s|$)`) });
    await expect(item, `the smoke account has no workspace named "${name}"`).toHaveCount(1);
    await item.click();
  }
  await expect(main.getByText(`Avancement des sections de l'espace ${name}.`)).toBeVisible();
  await expect(main.getByRole("link", { name: "Gérer les membres" })).toBeVisible();
}

setup("sign in with the smoke account", { tag: ["@signed-in", "@ai"] }, async ({ page, baseURL }) => {
  await signIn(page);
  await selectSmokeWorkspace(page, baseURL ?? "");
  await page.context().storageState({ path: SESSION_FILE });
});

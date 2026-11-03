import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./a11y";
import { adminClient, createTestUser, createWorkspaceFor, signedInClient, type TestUser } from "./supabase";

// KRB-247: the history of a section's text. Each save adds a version, the
// "Historique" panel compares a version with the current text, and
// "Restaurer cette version" saves it as a new version without deleting any.
// Viewers read the history only, and a final report keeps it read only.
test.describe.configure({ mode: "serial" });

type Setup = {
  owner: TestUser;
  expert: TestUser;
  viewer: TestUser;
  workspaceId: string;
  reportId: string;
  sectionId: string;
};

let setup: Setup;

const FIRST_TEXT = "## Constats\n\nLa chaufferie consomme 412 MWh par an.";
const SECOND_TEXT = "## Constats\n\nLa chaufferie consomme 380 MWh par an depuis 2025.";
const EDITOR_LABEL = "Texte de la section (Markdown)";

test.beforeAll(async () => {
  const [owner, expert, viewer] = await Promise.all([
    createTestUser("Olivia Owner"),
    createTestUser("Emile Expert"),
    createTestUser("Valentin Lecteur"),
  ]);
  const {
    api,
    workspace_id: workspaceId,
    report_id: reportId,
  } = await createWorkspaceFor(owner, "Historique");
  const { error: membersError } = await adminClient()
    .from("workspace_members")
    .insert([
      { workspace_id: workspaceId, user_id: expert.id, role: "expert" },
      { workspace_id: workspaceId, user_id: viewer.id, role: "viewer" },
    ]);
  if (membersError) throw membersError;
  const { data: section, error } = await api
    .from("report_sections")
    .insert({
      workspace_id: workspaceId,
      report_id: reportId,
      title: "Bilan énergétique",
      assigned_to: expert.id,
    })
    .select("id")
    .single();
  if (error || !section) throw error ?? new Error("Could not create the section");
  setup = { owner, expert, viewer, workspaceId, reportId, sectionId: section.id };
});

async function signIn(page: Page, user: TestUser) {
  await page.goto("/fr/connexion");
  await page.getByLabel("Adresse e-mail").fill(user.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => !url.pathname.endsWith("/connexion"));
}

function sectionUrl() {
  return `/fr/espaces/${setup.workspaceId}/sections/${setup.sectionId}`;
}

async function storedVersions() {
  const { data, error } = await adminClient()
    .from("report_section_versions")
    .select("content, saved_by, source, saved_at")
    .eq("section_id", setup.sectionId)
    .order("saved_at");
  if (error) throw error;
  return data;
}

async function sectionContent() {
  const { data, error } = await adminClient()
    .from("report_sections")
    .select("content")
    .eq("id", setup.sectionId)
    .single();
  if (error) throw error;
  return data.content;
}

/** The first saved version and the section's text version, to call restore_section_version directly. */
async function restoreArgs() {
  const admin = adminClient();
  const [{ data: first, error: versionError }, { data: section, error: sectionError }] = await Promise.all([
    admin
      .from("report_section_versions")
      .select("id")
      .eq("section_id", setup.sectionId)
      .order("saved_at")
      .limit(1)
      .single(),
    admin.from("report_sections").select("content_updated_at").eq("id", setup.sectionId).single(),
  ]);
  if (versionError || sectionError) throw versionError ?? sectionError;
  return { p_version_id: first.id, p_expected_version: section.content_updated_at };
}

/** Writes the text in the Markdown tab and saves it. */
async function saveText(page: Page, text: string) {
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Modifier le texte" }).click();
  await main.getByRole("tab", { name: "Markdown" }).click();
  await main.getByLabel(EDITOR_LABEL).fill(text);
  await main.getByRole("button", { name: "Enregistrer" }).click();
  await expect(main.getByText("Texte enregistré.")).toBeVisible();
  await expect(main.getByLabel(EDITOR_LABEL)).toHaveCount(0);
}

function history(page: Page) {
  return page.getByRole("main").getByRole("region", { name: "Historique" });
}

function versionList(page: Page) {
  return history(page).getByRole("list", {
    name: "Versions du texte, de la plus récente à la plus ancienne",
  });
}

async function openHistory(page: Page) {
  await history(page).getByRole("button", { name: "Afficher l'historique du texte" }).click();
  await expect(versionList(page)).toBeVisible();
}

test("the expert saves twice, compares the first version and restores it", async ({ page }) => {
  await signIn(page, setup.expert);
  await page.goto(sectionUrl());
  await expect(history(page).getByText("Aucune version", { exact: true })).toBeVisible();

  await saveText(page, FIRST_TEXT);
  await saveText(page, SECOND_TEXT);
  await expect(history(page).getByText("2 versions", { exact: true })).toBeVisible();

  await openHistory(page);
  const items = versionList(page).getByRole("listitem");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText("Enregistrement");
  await expect(items.nth(0)).toContainText("Texte actuel");
  await expect(items.nth(0)).toContainText("Emile Expert, le");
  await expect(items.nth(1)).toContainText("Emile Expert, le");
  // The current text has nothing to compare: one button, on the first version.
  await expect(history(page).getByRole("button", { name: /^Comparer la version du/ })).toHaveCount(1);

  await history(page)
    .getByRole("button", { name: /^Comparer la version du/ })
    .click();
  const diff = history(page).getByRole("group", { name: /^Différences entre la version du/ });
  await expect(diff).toBeVisible();
  await expect(diff.locator("ins")).toContainText("La chaufferie consomme 412 MWh par an.");
  await expect(diff.locator("del")).toContainText("La chaufferie consomme 380 MWh par an depuis 2025.");
  await expectNoAxeViolations(page, "section history comparison");

  await history(page).getByRole("button", { name: "Restaurer cette version" }).click();
  const dialog = page.getByRole("dialog", { name: /^Restaurer la version du/ });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("n'en supprime aucune");
  await dialog.getByRole("button", { name: "Restaurer", exact: true }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(history(page).getByRole("status").filter({ hasText: "restaurée" })).toBeVisible();
  await expect(history(page).getByRole("heading", { name: "Historique" })).toBeFocused();
  await expect(history(page).getByText("3 versions", { exact: true })).toBeVisible();
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText("Restauration");
  await expect(items.nth(0)).toContainText("Texte actuel");
  expect(await sectionContent()).toBe(FIRST_TEXT);

  // Every version stays: the two saves, then the restore.
  const versions = await storedVersions();
  expect(versions.map((version) => [version.source, version.content, version.saved_by])).toEqual([
    ["save", FIRST_TEXT, setup.expert.id],
    ["save", SECOND_TEXT, setup.expert.id],
    ["restore", FIRST_TEXT, setup.expert.id],
  ]);

  // The section shows the restored text.
  await page.reload();
  await page.getByRole("main").getByRole("button", { name: "Aperçu du contenu de la section" }).click();
  await expect(page.getByRole("main").getByText("La chaufferie consomme 412 MWh par an.")).toBeVisible();
});

test("a viewer reads and compares the history without restoring it", async ({ page }) => {
  await signIn(page, setup.viewer);
  await page.goto(sectionUrl());
  await openHistory(page);
  await expect(versionList(page).getByRole("listitem")).toHaveCount(3);
  await history(page)
    .getByRole("button", { name: /^Comparer la version du/ })
    .first()
    .click();
  await expect(history(page).getByRole("group", { name: /^Différences entre la version du/ })).toBeVisible();
  await expect(history(page).getByRole("button", { name: "Restaurer cette version" })).toHaveCount(0);

  // The database refuses it too.
  const api = await signedInClient(setup.viewer);
  const { error } = await api.rpc("restore_section_version", await restoreArgs());
  expect(error?.code).toBe("42501");
  expect(await storedVersions()).toHaveLength(3);
});

test("a final report keeps its history read only", async ({ page }) => {
  const { error: finalError } = await adminClient()
    .from("reports")
    .update({ status: "final" })
    .eq("id", setup.reportId);
  if (finalError) throw finalError;

  await signIn(page, setup.expert);
  await page.goto(sectionUrl());
  await openHistory(page);
  await expect(
    history(page).getByText(/^Ce rapport est final : vous pouvez consulter l'historique/),
  ).toBeVisible();
  await history(page)
    .getByRole("button", { name: /^Comparer la version du/ })
    .first()
    .click();
  await expect(history(page).getByRole("group", { name: /^Différences entre la version du/ })).toBeVisible();
  await expect(history(page).getByRole("button", { name: "Restaurer cette version" })).toHaveCount(0);

  const api = await signedInClient(setup.expert);
  const { error } = await api.rpc("restore_section_version", await restoreArgs());
  expect(error?.code).toBe("KR020");
  expect(await storedVersions()).toHaveLength(3);
});

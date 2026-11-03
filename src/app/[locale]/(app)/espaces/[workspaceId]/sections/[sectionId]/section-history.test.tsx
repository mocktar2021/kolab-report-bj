import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../../../../../../messages/fr.json";
import type { SectionVersionItem } from "@/lib/section-versions";
import { loadSectionVersion, restoreSectionVersion } from "./history-actions";
import { SectionHistory } from "./section-history";

const refresh = vi.fn();
vi.mock("./history-actions", () => ({ loadSectionVersion: vi.fn(), restoreSectionVersion: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const SECTION_ID = "6f1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b";
// saved_at strings as Supabase returns them, microseconds included.
const V1 = "2026-11-02T09:00:00.123456+00:00";
const V2 = "2026-11-03T10:30:00.654321+00:00";

const VERSIONS: SectionVersionItem[] = [
  { id: "a2", savedAt: V2, source: "ai_accept", author: "Emile Expert", current: true },
  { id: "a1", savedAt: V1, source: "save", author: "Awa Dossou", current: false },
];

type Props = Partial<Parameters<typeof SectionHistory>[0]>;

function renderHistory(props: Props = {}) {
  const user = userEvent.setup();
  render(
    <NextIntlClientProvider locale="fr" messages={messages} timeZone="Africa/Porto-Novo">
      <SectionHistory
        sectionId={SECTION_ID}
        versions={VERSIONS}
        total={VERSIONS.length}
        currentContent={"## Constats\n\nTexte actuel de la section."}
        currentVersion={V2}
        canRestore
        frozen={false}
        {...props}
      />
    </NextIntlClientProvider>,
  );
  return user;
}

const OLD_COMPARE = /Comparer la version du 2 novembre 2026/;

describe("SectionHistory", () => {
  it("lists the versions with their source, author and date once opened", async () => {
    const user = renderHistory();
    expect(screen.getByRole("heading", { level: 2, name: "Historique" })).toBeVisible();
    expect(screen.getByText("2 versions")).toBeVisible();
    expect(screen.queryByRole("list")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Afficher l'historique du texte" }));
    const list = screen.getByRole("list", {
      name: "Versions du texte, de la plus récente à la plus ancienne",
    });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Brouillon IA accepté");
    expect(items[0]).toHaveTextContent("Texte actuel");
    expect(items[0]).toHaveTextContent("Emile Expert, le 3 novembre 2026");
    expect(items[0]?.querySelector("time")).toHaveAttribute("datetime", V2);
    // The current text has nothing to compare.
    expect(within(items[0] as HTMLElement).queryByRole("button")).toBeNull();
    expect(items[1]).toHaveTextContent("Enregistrement");
    expect(items[1]).toHaveTextContent("Awa Dossou, le 2 novembre 2026");
  });

  it("compares a version with the current text and restores it after a confirmation", async () => {
    vi.mocked(loadSectionVersion).mockResolvedValue({
      ok: true,
      content: "## Constats\n\nPremier texte de la section.",
    });
    vi.mocked(restoreSectionVersion).mockResolvedValue({
      ok: true,
      version: "2026-11-03T11:00:00.000001+00:00",
    });
    const user = renderHistory();
    await user.click(screen.getByRole("button", { name: "Afficher l'historique du texte" }));

    const compare = screen.getByRole("button", { name: OLD_COMPARE });
    expect(compare).toHaveAttribute("aria-expanded", "false");
    await user.click(compare);
    expect(loadSectionVersion).toHaveBeenCalledWith({ sectionId: SECTION_ID, versionId: "a1" });
    const diff = await screen.findByRole("group", {
      name: /Différences entre la version du 2 novembre 2026/,
    });
    expect(within(diff).getByText("Premier texte de la section.").closest("ins")).not.toBeNull();
    expect(within(diff).getByText("Texte actuel de la section.").closest("del")).not.toBeNull();
    expect(screen.getByRole("button", { name: /Fermer la comparaison/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    // Nothing happens before the confirmation.
    await user.click(screen.getByRole("button", { name: "Restaurer cette version" }));
    const dialog = screen.getByRole("dialog", { name: /Restaurer la version du 2 novembre 2026/ });
    expect(dialog).toHaveTextContent("n'en supprime aucune");
    await user.click(within(dialog).getByRole("button", { name: "Annuler" }));
    expect(restoreSectionVersion).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Restaurer cette version" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Restaurer" }));
    expect(restoreSectionVersion).toHaveBeenCalledWith({ versionId: "a1", expectedVersion: V2 });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText(/Version du 2 novembre 2026 .* restaurée/)).toHaveAttribute("role", "status");
    await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: "Historique" })).toHaveFocus());
    expect(screen.queryByRole("button", { name: "Restaurer cette version" })).toBeNull();
  });

  it("shows the history read only when the report is final", async () => {
    vi.mocked(loadSectionVersion).mockResolvedValue({ ok: true, content: "Premier texte." });
    const user = renderHistory({ canRestore: false, frozen: true });
    await user.click(screen.getByRole("button", { name: "Afficher l'historique du texte" }));
    expect(screen.getByText(/Ce rapport est final : vous pouvez consulter l'historique/)).toBeVisible();

    await user.click(screen.getByRole("button", { name: OLD_COMPARE }));
    expect(await screen.findByRole("group", { name: /Différences entre la version/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Restaurer cette version" })).toBeNull();
  });

  it("offers no restore for a version with the same text as now", async () => {
    vi.mocked(loadSectionVersion).mockResolvedValue({
      ok: true,
      content: "## Constats\n\nTexte actuel de la section.\n",
    });
    const user = renderHistory();
    await user.click(screen.getByRole("button", { name: "Afficher l'historique du texte" }));
    await user.click(screen.getByRole("button", { name: OLD_COMPARE }));
    expect(await screen.findByText("Cette version a le même texte que le texte actuel.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Restaurer cette version" })).toBeNull();
  });

  it("reads the newest text again when someone saved meanwhile", async () => {
    vi.mocked(loadSectionVersion).mockResolvedValue({ ok: true, content: "Premier texte." });
    vi.mocked(restoreSectionVersion).mockResolvedValue({ ok: false, error: "conflict" });
    const user = renderHistory();
    await user.click(screen.getByRole("button", { name: "Afficher l'historique du texte" }));
    await user.click(screen.getByRole("button", { name: OLD_COMPARE }));
    await user.click(await screen.findByRole("button", { name: "Restaurer cette version" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Restaurer" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Le texte a changé depuis l'ouverture de la page.",
    );
    expect(refresh).toHaveBeenCalled();
    // The comparison stays open, on the newest text once the page reads it.
    expect(screen.getByRole("group", { name: /Différences entre la version/ })).toBeVisible();
  });

  it("says when a version could not load, and tries again", async () => {
    vi.mocked(loadSectionVersion)
      .mockResolvedValueOnce({ ok: false, error: "generic" })
      .mockResolvedValueOnce({ ok: true, content: "Premier texte." });
    const user = renderHistory();
    await user.click(screen.getByRole("button", { name: "Afficher l'historique du texte" }));
    await user.click(screen.getByRole("button", { name: OLD_COMPARE }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Cette version n'a pas pu être chargée.");
    await user.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(await screen.findByRole("group", { name: /Différences entre la version/ })).toBeVisible();
  });

  it("says when the section has no version yet", async () => {
    const user = renderHistory({ versions: [], total: 0, currentContent: null });
    expect(screen.getByText("Aucune version")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Afficher l'historique du texte" }));
    expect(screen.getByText(/Aucune version pour l'instant/)).toBeVisible();
  });
});

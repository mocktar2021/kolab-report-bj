import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../../../../messages/fr.json";
import { loadPreview, retryParse } from "./actions";
import { DeliverableList, type DeliverableRow } from "./deliverable-list";
import { DeliverablePreview } from "./deliverable-preview";

// KRB-282: a file read in part, for one under the limits before KRB-253,
// says so in the list and in its preview, and "Relancer l'analyse" reads it
// again for the people who can edit the section.

vi.mock("./actions", () => ({ deleteDeliverable: vi.fn(), retryParse: vi.fn(), loadPreview: vi.fn() }));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const FILE_ID = "5d0c3f7a-2b1e-4c6d-9a8b-7e6f5d4c3b2a";
const NAME = "Rapport provisoire.docx";

const ROW: DeliverableRow = {
  id: FILE_ID,
  name: NAME,
  mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  size: 4_200_000,
  uploadedAt: "2026-10-20T09:00:00Z",
  uploaderName: "Edgar Expert",
  parseState: "parsed",
  parseError: null,
  skipReason: null,
  keptUnread: false,
  readInPart: true,
  notStarted: false,
  canDelete: false,
  canRetry: true,
};

function wrap(children: ReactNode) {
  return (
    <NextIntlClientProvider locale="fr" messages={messages} timeZone="Africa/Porto-Novo">
      {children}
    </NextIntlClientProvider>
  );
}

beforeEach(() => {
  refresh.mockReset();
  vi.mocked(retryParse).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(loadPreview).mockReset();
});

describe("a file read in part", () => {
  it("says so in the list and reads it again with Relancer l'analyse", async () => {
    const user = userEvent.setup();
    render(wrap(<DeliverableList files={[ROW]} canEdit />));
    expect(screen.getByText("Analysé")).toBeInTheDocument();
    const hint = screen.getByText("Ce fichier n'a été lu qu'en partie : il ne sert pas au brouillon.");
    expect(hint).toHaveClass("text-muted-foreground");

    await user.click(screen.getByRole("button", { name: `Relancer l'analyse de ${NAME}` }));
    expect(retryParse).toHaveBeenCalledWith(FILE_ID);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("gives no button to people who can't edit the section", () => {
    render(wrap(<DeliverableList files={[{ ...ROW, canRetry: false }]} canEdit={false} />));
    expect(screen.getByText(/n'a été lu qu'en partie/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Relancer/ })).not.toBeInTheDocument();
  });

  it("gets no hint once read whole", () => {
    render(wrap(<DeliverableList files={[{ ...ROW, readInPart: false, canRetry: false }]} canEdit />));
    expect(screen.queryByText(/n'a été lu qu'en partie/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Relancer/ })).not.toBeInTheDocument();
  });

  it("points to Relancer l'analyse in its preview before removing or splitting it", async () => {
    vi.mocked(loadPreview).mockResolvedValue({
      markdown: "# Rapport provisoire",
      meta: {
        version: 1,
        kind: "document",
        words: 40_000,
        characters: 350_000,
        tokenEstimate: 87_500,
        truncated: true,
      },
    });
    render(wrap(<DeliverablePreview id={FILE_ID} name={NAME} isImage={false} />));
    expect(
      await screen.findByText(
        "Le fichier n'a été lu qu'en partie : il dépassait les limites de texte ou de tableaux le jour de son analyse.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "L'IA ne rédige qu'à partir de livrables lus en entier. Cliquez d'abord sur « Relancer l'analyse » : une nouvelle analyse peut le lire en entier. Sinon, retirez ce fichier de la section, ou découpez-le en plusieurs fichiers.",
      ),
    ).toBeInTheDocument();
  });
});

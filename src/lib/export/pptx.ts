import PptxGenJS from "pptxgenjs";
import { EXPORT_TEXT, formatExportDate, SLIDES_TEXT } from "./labels";
import { cleanLine } from "./markdown";
import { chunk, sectionNotes, sectionPoints, shorten, SLIDE_LIMITS } from "./slides";
import { type ExportDocument, numberedSections } from "./types";

// The slide deck of a report (KRB-249): a cover, the "Sommaire", then one
// slide per section and subsection with up to five points taken from its
// text, the whole text in the speaker notes. Text only, no AI: the experts
// finish the deck in PowerPoint, Google Slides or LibreOffice.

// The app's colours (src/app/globals.css): ink, muted text, borders and the coral accent.
const INK = "09090B";
const MUTED = "71717A";
const BORDER = "E4E4E7";
const ACCENT = "B93A26";
const FONT = "Arial";
const LANG = "fr-FR";

// LAYOUT_WIDE, 16:9, in inches.
const WIDTH = 13.333;
const HEIGHT = 7.5;
const MARGIN = 0.6;
const CONTENT_WIDTH = WIDTH - 2 * MARGIN;

const MASTER = "KOLABREPORT_CONTENT";

const text = { fontFace: FONT, lang: LANG } as const;

/** A content slide with its title and the coral line under it. */
function contentSlide(pptx: PptxGenJS, title: string) {
  const slide = pptx.addSlide({ masterName: MASTER });
  slide.addText(shorten(cleanLine(title), SLIDE_LIMITS.titleChars), {
    ...text,
    x: MARGIN,
    y: 0.45,
    w: CONTENT_WIDTH,
    h: 1.0,
    fontSize: 26,
    bold: true,
    color: INK,
    valign: "bottom",
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: MARGIN,
    y: 1.55,
    w: 0.9,
    h: 0.06,
    fill: { color: ACCENT },
    line: { color: ACCENT, width: 0 },
  });
  return slide;
}

const BODY = { x: MARGIN, y: 1.85, w: CONTENT_WIDTH, h: HEIGHT - 1.85 - 0.85 } as const;

/** The report as a .pptx file. */
export async function buildReportPptx(doc: ExportDocument): Promise<Buffer> {
  const title = cleanLine(doc.title);
  const workspace = cleanLine(doc.workspaceName);
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = title;
  // Not pptx.company: pptxgenjs writes it without escaping, and a "&" in the
  // name breaks the file. The author is escaped.
  pptx.author = workspace;
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };

  pptx.defineSlideMaster({
    title: MASTER,
    background: { color: "FFFFFF" },
    objects: [
      { line: { x: MARGIN, y: HEIGHT - 0.6, w: CONTENT_WIDTH, h: 0, line: { color: BORDER, width: 1 } } },
      {
        text: {
          text: shorten(title, 90),
          options: {
            ...text,
            x: MARGIN,
            y: HEIGHT - 0.55,
            w: CONTENT_WIDTH - 1,
            h: 0.35,
            fontSize: 10,
            color: MUTED,
          },
        },
      },
    ],
    slideNumber: {
      ...text,
      x: WIDTH - MARGIN - 0.8,
      y: HEIGHT - 0.55,
      w: 0.8,
      h: 0.35,
      fontSize: 10,
      color: MUTED,
      align: "right",
    },
  });

  // Cover: the title, the workspace and the date on the app's ink.
  const cover = pptx.addSlide();
  cover.background = { color: INK };
  cover.addShape(pptx.ShapeType.rect, {
    x: MARGIN,
    y: 2.3,
    w: 1.2,
    h: 0.08,
    fill: { color: ACCENT },
    line: { color: ACCENT, width: 0 },
  });
  cover.addText(shorten(title, 160), {
    ...text,
    x: MARGIN,
    y: 2.55,
    w: CONTENT_WIDTH,
    h: 2.0,
    fontSize: 36,
    bold: true,
    color: "FFFFFF",
    valign: "top",
  });
  cover.addText(
    [
      { text: workspace, options: { fontSize: 20, color: "E4E4E7", breakLine: true } },
      { text: formatExportDate(doc.generatedAt), options: { fontSize: 16, color: "A1A1AA" } },
    ],
    { ...text, x: MARGIN, y: 4.75, w: CONTENT_WIDTH, h: 1.2, valign: "top" },
  );

  const sections = numberedSections(doc.sections);

  // "Sommaire": every section and subsection, ten lines a slide.
  const lines = sections.map((section) => ({
    level: section.level,
    line: `${section.label} ${cleanLine(section.title)}`,
  }));
  chunk(lines, SLIDE_LIMITS.contentsLines).forEach((page, index) => {
    const slide = contentSlide(pptx, index === 0 ? EXPORT_TEXT.contents : SLIDES_TEXT.contentsMore);
    if (page.length === 0) {
      slide.addText(EXPORT_TEXT.noSections, {
        ...text,
        ...BODY,
        fontSize: 18,
        color: MUTED,
        italic: true,
        valign: "top",
      });
      return;
    }
    slide.addText(
      page.map(({ level, line }) => ({
        text: shorten(line, SLIDE_LIMITS.titleChars),
        options: {
          indentLevel: level === 2 ? 1 : 0,
          fontSize: level === 2 ? 16 : 18,
          paraSpaceAfter: 6,
          breakLine: true,
        },
      })),
      { ...text, ...BODY, color: INK, valign: "top" },
    );
  });

  // One slide per section: its points, and its whole text in the notes.
  for (const section of sections) {
    const slide = contentSlide(pptx, `${section.label} ${section.title}`);
    const points = sectionPoints(section.markdown);
    if (points.length === 0) {
      slide.addText(EXPORT_TEXT.emptySection, {
        ...text,
        ...BODY,
        fontSize: 18,
        color: MUTED,
        italic: true,
        valign: "top",
      });
    } else {
      slide.addText(
        points.map((point) => ({
          text: point,
          options: { bullet: true, paraSpaceAfter: 10, breakLine: true },
        })),
        { ...text, ...BODY, fontSize: 18, color: INK, valign: "top" },
      );
    }
    const notes = sectionNotes(section.markdown, SLIDES_TEXT.notesCut);
    if (notes) slide.addNotes(notes);
  }

  const file = await pptx.write({ outputType: "nodebuffer" });
  return Buffer.isBuffer(file) ? file : Buffer.from(file as ArrayBuffer);
}

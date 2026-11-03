"use client";

import { useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { GitCompare, RotateCcw, X } from "lucide-react";
import { PreviewToggle } from "@/components/preview-toggle";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { diffTemplates, foldUnchanged, type DiffLine } from "@/lib/prompts/diff";
import type { SectionVersionItem } from "@/lib/section-versions";
import { cn } from "@/lib/utils";
import {
  loadSectionVersion,
  restoreSectionVersion,
  type RestoreSectionVersionResult,
} from "./history-actions";

// "Historique" of a section's text (KRB-247). Every member who reads the
// section reads its history and compares a version with the current text,
// line by line (the diff of KRB-15). People who can edit the section restore
// a version, after a confirmation: the database saves it as a new version and
// deletes none. A final report shows its history without the restore button.

const DATE_FORMAT = {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
} as const;

type RestoreError = Extract<RestoreSectionVersionResult, { ok: false }>["error"];

/** The text of the version being compared, once loaded. */
type Loaded = { state: "loading" } | { state: "error" } | { state: "ready"; content: string | null };

type SectionHistoryProps = {
  sectionId: string;
  versions: SectionVersionItem[];
  /** Every version of the section, beyond the ones listed. */
  total: number;
  /** The section's saved text, as the page loaded it. */
  currentContent: string | null;
  /** content_updated_at exactly as Supabase returned it, sent back as is on restore. */
  currentVersion: string;
  /** The person can edit the section now: open report, workspace not read-only. */
  canRestore: boolean;
  /** The report is final: the history is read only until an owner reopens it. */
  frozen: boolean;
};

export function SectionHistory({
  sectionId,
  versions,
  total,
  currentContent,
  currentVersion,
  canRestore,
  frozen,
}: SectionHistoryProps) {
  const t = useTranslations("SectionEditor.history");
  const format = useFormatter();
  const router = useRouter();
  const bodyId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [open, setOpen] = useState(false);
  const [comparing, setComparing] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  // The version the dialog asks about. It stays set once the dialog closes,
  // so the dialog can end its closing animation and hand the focus back.
  const [target, setTarget] = useState<SectionVersionItem | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<RestoreError | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  // Set once the restore went through: the dialog then sends the focus to
  // the title, since the button that opened it goes away.
  const restored = useRef(false);
  // The version whose text is being loaded, so a late answer for another one is dropped.
  const loading = useRef<string | null>(null);

  const dateOf = (version: SectionVersionItem) => format.dateTime(new Date(version.savedAt), DATE_FORMAT);

  function load(version: SectionVersionItem) {
    loading.current = version.id;
    setLoaded({ state: "loading" });
    loadSectionVersion({ sectionId, versionId: version.id })
      .then((result) => {
        if (loading.current !== version.id) return;
        setLoaded(result.ok ? { state: "ready", content: result.content } : { state: "error" });
      })
      .catch(() => {
        // The action did not answer, for example after a network error.
        if (loading.current === version.id) setLoaded({ state: "error" });
      });
  }

  function toggleCompare(version: SectionVersionItem) {
    setError(null);
    if (comparing === version.id) {
      setComparing(null);
      loading.current = null;
      return;
    }
    setComparing(version.id);
    load(version);
  }

  function restore(version: SectionVersionItem) {
    if (pending) return;
    setError(null);
    setNotice("");
    startTransition(async () => {
      let result: RestoreSectionVersionResult;
      try {
        result = await restoreSectionVersion({ versionId: version.id, expectedVersion: currentVersion });
      } catch {
        result = { ok: false, error: "generic" };
      }
      if (result.ok) {
        restored.current = true;
        setComparing(null);
        loading.current = null;
        setNotice(t("restored", { date: dateOf(version) }));
      } else {
        // The page is out of date: it reads the newest text, which the
        // comparison then shows, or the report or workspace that no longer
        // allows a restore, which hides the button.
        if (result.error === "conflict" || result.error === "reportFinal" || result.error === "readOnly") {
          router.refresh();
        }
        setError(result.error);
      }
      setConfirming(false);
    });
  }

  return (
    <section
      aria-labelledby="section-history-title"
      className="surface-card mt-4 overflow-hidden rounded-2xl border shadow-sm"
    >
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 py-4",
          open && "border-b",
        )}
      >
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h2
            id="section-history-title"
            ref={titleRef}
            tabIndex={-1}
            className="rounded-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("title")}
          </h2>
          <span className="text-sm text-muted-foreground">{t("count", { count: total })}</span>
        </div>
        <PreviewToggle
          open={open}
          onOpenChange={setOpen}
          controls={bodyId}
          labels={{ show: t("show"), hide: t("hide"), showName: t("showLabel"), hideName: t("hideLabel") }}
        />
      </div>
      <p role="status" className={notice ? "border-b px-5 py-3 text-sm text-muted-foreground" : "sr-only"}>
        {notice}
      </p>

      <div id={bodyId} hidden={!open}>
        {open ? (
          <>
            <p className="px-5 pt-4 text-xs text-muted-foreground">{t("intro")}</p>
            {frozen ? <p className="px-5 pt-2 text-xs text-muted-foreground">{t("frozen")}</p> : null}
            {versions.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">{t("empty")}</p>
            ) : (
              <>
                {total > versions.length ? (
                  <p className="px-5 pt-2 text-xs text-muted-foreground">
                    {t("limited", { count: versions.length })}
                  </p>
                ) : null}
                <ol aria-label={t("listLabel")} className="mt-3 divide-y border-t">
                  {versions.map((version) => (
                    <VersionItem
                      key={version.id}
                      version={version}
                      date={dateOf(version)}
                      comparing={comparing === version.id}
                      onToggleCompare={() => toggleCompare(version)}
                    >
                      {comparing === version.id ? (
                        <VersionCompare
                          loaded={loaded}
                          current={currentContent ?? ""}
                          date={dateOf(version)}
                          onRetry={() => load(version)}
                          canRestore={canRestore}
                          pending={pending}
                          onRestore={() => {
                            setError(null);
                            restored.current = false;
                            setTarget(version);
                            setConfirming(true);
                          }}
                          error={error}
                        />
                      ) : null}
                    </VersionItem>
                  ))}
                </ol>
              </>
            )}
          </>
        ) : null}
      </div>

      {target && canRestore ? (
        <Dialog
          open={confirming}
          onOpenChange={(next) => {
            // The dialog stays open while the restore runs.
            if (!pending) setConfirming(next);
          }}
        >
          <DialogContent
            className="p-6"
            onCloseAutoFocus={(event) => {
              if (!restored.current) return;
              event.preventDefault();
              titleRef.current?.focus();
            }}
          >
            <DialogTitle className="break-words">{t("restoreTitle", { date: dateOf(target) })}</DialogTitle>
            <DialogDescription className="mt-2">{t("restoreDescription")}</DialogDescription>
            <div className="mt-6 flex justify-end gap-2">
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={pending}>
                  {t("cancel")}
                </Button>
              </DialogClose>
              <Button type="button" disabled={pending} onClick={() => restore(target)}>
                {pending ? t("restoring") : t("restoreConfirm")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </section>
  );
}

function VersionItem({
  version,
  date,
  comparing,
  onToggleCompare,
  children,
}: {
  version: SectionVersionItem;
  date: string;
  comparing: boolean;
  onToggleCompare: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations("SectionEditor.history");
  const panelId = `version-compare-${version.id}`;

  return (
    <li className={cn("px-5 py-3.5", version.current && "bg-highlight/[0.06]")}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {t(`sources.${version.source}`)}
            {version.current ? (
              <span className="rounded-full bg-highlight/10 px-2 py-0.5 text-[11px] font-medium text-highlight">
                {t("current")}
              </span>
            ) : null}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t.rich("byOn", {
              name: version.author,
              date,
              time: (chunks) => <time dateTime={version.savedAt}>{chunks}</time>,
            })}
          </p>
        </div>
        {version.current ? null : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            shape="pill"
            className="self-start sm:self-auto"
            aria-expanded={comparing}
            aria-controls={comparing ? panelId : undefined}
            aria-label={comparing ? t("hideCompareLabel", { date }) : t("compareLabel", { date })}
            onClick={onToggleCompare}
          >
            {comparing ? <X aria-hidden="true" /> : <GitCompare aria-hidden="true" />}
            {comparing ? t("hideCompare") : t("compare")}
          </Button>
        )}
      </div>
      {comparing ? (
        <div id={panelId} className="mt-3">
          {children}
        </div>
      ) : null}
    </li>
  );
}

function VersionCompare({
  loaded,
  current,
  date,
  onRetry,
  canRestore,
  pending,
  onRestore,
  error,
}: {
  loaded: Loaded;
  current: string;
  date: string;
  onRetry: () => void;
  canRestore: boolean;
  pending: boolean;
  onRestore: () => void;
  error: RestoreError | null;
}) {
  const t = useTranslations("SectionEditor.history");

  if (loaded.state === "loading") {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t("loading")}
      </p>
    );
  }
  if (loaded.state === "error") {
    return (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <p role="alert" className="text-destructive">
          {t("loadError")}
        </p>
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          {t("retry")}
        </Button>
      </div>
    );
  }

  const text = loaded.content ?? "";
  const same = text.trim() === current.trim();

  return (
    <div className="space-y-3">
      <VersionDiff current={current} version={text} date={date} />
      {text.trim() === "" && !same ? (
        <p className="text-xs text-muted-foreground">{t("versionEmpty")}</p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {t(`errors.${error}`)}
        </p>
      ) : null}
      {canRestore && !same ? (
        <Button
          type="button"
          size="sm"
          shape="pill"
          aria-disabled={pending || undefined}
          className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          onClick={() => {
            if (!pending) onRestore();
          }}
        >
          <RotateCcw aria-hidden="true" />
          {t("restore")}
        </Button>
      ) : null}
    </div>
  );
}

/** Line by line changes from the current text to the version, as Markdown source. */
function VersionDiff({ current, version, date }: { current: string; version: string; date: string }) {
  const t = useTranslations("SectionEditor.history");
  const lines = useMemo(() => diffTemplates(current, version), [current, version]);
  const blocks = useMemo(() => (lines ? foldUnchanged(lines) : null), [lines]);

  if (!lines || !blocks) {
    return <p className="text-sm text-muted-foreground">{t("diffTooLarge")}</p>;
  }
  if (!lines.some((line) => line.kind !== "same")) {
    return <p className="text-sm text-muted-foreground">{t("diffSame")}</p>;
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <p className="border-b px-4 py-2 text-xs text-muted-foreground">{t("diffLegend")}</p>
      <div
        role="group"
        aria-label={t("diffLabel", { date })}
        // Scrolls on its own, so it takes the keyboard focus too.
        tabIndex={0}
        className="max-h-96 overflow-auto py-2 font-mono text-[13px] leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {blocks.map((block) =>
          block.kind === "skip" ? (
            <p
              key={`skip-${block.index}`}
              className="my-1 bg-muted/50 px-4 py-1 font-sans text-xs text-muted-foreground"
            >
              {t("diffSkipped", { count: block.count })}
            </p>
          ) : (
            <DiffRow key={block.index} line={block.line} />
          ),
        )}
      </div>
    </div>
  );
}

/** One line. The sign and a hidden word say where it is, so color is never the only cue. */
function DiffRow({ line }: { line: DiffLine }) {
  const t = useTranslations("SectionEditor.history");
  const text = line.text === "" ? " " : line.text;

  if (line.kind === "same") {
    return (
      <div className="flex gap-3 px-4 text-muted-foreground">
        <span aria-hidden="true" className="w-3 shrink-0 select-none" />
        <span className="min-w-0 whitespace-pre-wrap break-words">{text}</span>
      </div>
    );
  }

  const added = line.kind === "added";
  const Tag = added ? "ins" : "del";
  return (
    <Tag
      className={cn(
        "flex gap-3 px-4 no-underline",
        added
          ? "bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
          : "bg-red-500/10 text-red-900 dark:text-red-200",
      )}
    >
      <span aria-hidden="true" className="w-3 shrink-0 select-none font-semibold">
        {added ? "+" : "-"}
      </span>
      <span className="sr-only">{added ? t("diffAdded") : t("diffRemoved")} </span>
      <span className="min-w-0 whitespace-pre-wrap break-words">{text}</span>
    </Tag>
  );
}

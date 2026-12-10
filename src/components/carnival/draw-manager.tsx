"use client";

import * as Popover from "@radix-ui/react-popover";
import { AlertTriangle, Check, Ellipsis } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { carnivalAction, CarnivalError, errorMessage } from "@/lib/carnival/api";
import type { DrawMatch } from "@/lib/carnival/draws";
import type { JsonRecord } from "@/lib/carnival/types";
import { fromIst, istParts } from "@/lib/carnival/ist";
import { useMatchLabels, type BracketEdit } from "./draw-bracket";
import { bracketShape, timetableSpan } from "./draw-state";
import { useEventsT } from "./i18n";
import { Field } from "./shared";

/* ---------- One action: a description, then a short inline confirmation ---------- */

function Step({
  title,
  description,
  label,
  destructive,
  reason = "none",
  disabledNote,
  extra,
  canConfirm = true,
  flat = false,
  bare = false,
  startOpen = false,
  onClose,
  onConfirm,
}: {
  title: string;
  description: string;
  label: string;
  destructive?: boolean;
  /** none: no reason asked. optional: asked, may be empty. required: must be filled in. */
  reason?: "none" | "optional" | "required";
  disabledNote?: string;
  extra?: ReactNode;
  canConfirm?: boolean;
  /** No border or padding, for use inside a box that already has one. */
  flat?: boolean;
  /** Just the button, to sit in a toolbar. Its options open on a full-width line below. */
  bare?: boolean;
  /** Open straight away, for a page that already switched to this action. */
  startOpen?: boolean;
  /** Called when the action is finished or cancelled. */
  onClose?: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const { t } = useEventsT();
  const [open, setOpen] = useState(startOpen);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => {
    setOpen(false);
    setWhy("");
    setError("");
    onClose?.();
  };
  const ready = canConfirm && (reason !== "required" || why.trim().length > 0);
  const confirmRow = (
    <div className="flex gap-2">
      <Button
        variant={destructive ? "destructive" : "default"}
        disabled={busy || !ready}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await onConfirm(why.trim());
            close();
          } catch (err) {
            setError(errorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? t("common.saving") : label}
      </Button>
      <Button variant="outline" disabled={busy} onClick={close}>
        {t("common.cancel")}
      </Button>
    </div>
  );
  if (bare)
    return (
      <>
        <Button className="ml-auto" variant={destructive ? "outline" : "default"} disabled={Boolean(disabledNote) || open} title={disabledNote} onClick={() => setOpen(true)}>
          {label}
        </Button>
        {open && (
          <div className="basis-full space-y-3 rounded-lg border p-4">
            <p className="text-sm text-muted-foreground">{description}</p>
            {extra}
            {reason !== "none" && (
              <Field label={reason === "required" ? t("draws.changeWhy") : t("draws.changeWhyOptional")} required={reason === "required"}>
                <Input value={why} maxLength={500} onChange={(event) => setWhy(event.target.value)} />
              </Field>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {confirmRow}
          </div>
        )}
      </>
    );
  const compact = flat && startOpen;
  if (compact)
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="min-w-0 flex-1 basis-72 text-sm">
            <span className="font-semibold">{title}</span>
            <span className="text-muted-foreground"> · {description}</span>
          </p>
          {extra}
          {reason !== "none" && (
            <Input
              className="h-9 min-w-48 flex-1 basis-56"
              aria-label={t("draws.changeWhy")}
              placeholder={reason === "required" ? t("draws.changeWhy") : t("draws.changeWhyOptional")}
              value={why}
              maxLength={500}
              onChange={(event) => setWhy(event.target.value)}
            />
          )}
          {confirmRow}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  return (
    <div className={cn("space-y-3", !flat && "rounded-lg border p-4")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-medium">{title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        {!open && (
          <Button variant={destructive ? "outline" : "default"} disabled={Boolean(disabledNote)} onClick={() => setOpen(true)}>
            {label}
          </Button>
        )}
      </div>
      {disabledNote && <p className="text-sm text-muted-foreground">{disabledNote}</p>}
      {open && (
        <div className="space-y-3 border-t pt-3">
          {extra}
          {reason !== "none" && (
            <Field label={reason === "required" ? t("draws.changeWhy") : t("draws.changeWhyOptional")} required={reason === "required"}>
              <Input value={why} maxLength={500} onChange={(event) => setWhy(event.target.value)} />
            </Field>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              variant={destructive ? "destructive" : "default"}
              disabled={busy || !ready}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await onConfirm(why.trim());
                  close();
                } catch (err) {
                  setError(errorMessage(err));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? t("common.saving") : label}
            </Button>
            <Button variant="outline" disabled={busy} onClick={close}>
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- One match: its date, time and area ---------- */

export function MatchRow({
  title,
  match,
  total,
  number,
  event,
  reason,
  refresh,
  minDate,
  maxDate,
}: {
  /** The category, when the list mixes several. */
  title?: string;
  match: DrawMatch;
  total: number;
  /** Which real match of its round this is, when the round has several. */
  number?: number;
  event: string;
  reason: string;
  refresh: () => Promise<void>;
  minDate: string;
  maxDate: string;
}) {
  const { t } = useEventsT();
  const labels = useMatchLabels();
  const initial = istParts(match.scheduledAt);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [court, setCourt] = useState(match.court);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmNeeded, setConfirmNeeded] = useState(false);
  const played = Boolean(match.winner);
  const dirty = date !== initial.date || time !== initial.time || court !== match.court;
  const iso = fromIst(date, time);
  const names = [match.a, match.b].map((entry) => (entry.id ? entry.name : t("draws.tbd")));

  const save = async (acknowledge: boolean) => {
    setBusy(true);
    setMessage("");
    try {
      await carnivalAction("matchTime", {
        event,
        round: match.round,
        match: match.match,
        time: iso,
        court,
        ...(acknowledge ? { acknowledge: true } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      await refresh();
      toast.success(t("dm.saved"));
      setConfirmNeeded(false);
    } catch (err) {
      setMessage(errorMessage(err));
      setConfirmNeeded(err instanceof CarnivalError && err.status === 409);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setDate(initial.date);
    setTime(initial.time);
    setCourt(match.court);
    setMessage("");
    setConfirmNeeded(false);
  };
  // One flat row per match: who plays on the left, date, time and court on the right. No boxes inside boxes.
  return (
    <li className="space-y-1.5 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-44">
          <p className="truncate text-sm font-medium">{names.join(" · ")}</p>
          <p className="truncate text-xs text-muted-foreground">
            {title ? `${title} · ` : ""}
            {labels.round(match.round, total)}
            {number ? ` · ${number}` : ""}
          </p>
        </div>
        {played ? (
          <p className="text-sm text-muted-foreground">
            {t("dm.played")} · {labels.when(match)}
            {match.score ? ` · ${match.score}` : ""}
          </p>
        ) : (
          <div className="flex items-center gap-1.5">
            <Input aria-label={t("dm.date")} className="h-8 w-36 px-2 text-sm" type="date" value={date} min={minDate} max={maxDate} onChange={(event) => setDate(event.target.value)} />
            <Input aria-label={t("dm.time")} className="h-8 w-28 px-2 text-sm" type="time" step={300} value={time} onChange={(event) => setTime(event.target.value)} />
            <Input aria-label={t("dm.area")} title={t("dm.area")} className="h-8 w-14 px-2 text-sm" type="number" min={1} max={16} value={court} onChange={(event) => setCourt(event.target.value)} />
          </div>
        )}
      </div>
      {!played && (dirty || message) && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {message && (
            <p role="alert" className="mr-auto text-sm text-destructive">
              {message}
            </p>
          )}
          {confirmNeeded ? (
            <Button size="sm" variant="destructive" disabled={busy || !iso} onClick={() => void save(true)}>
              {t("dm.saveAnyway")}
            </Button>
          ) : (
            <Button size="sm" disabled={busy || !dirty || !iso || !court} onClick={() => void save(false)}>
              {busy ? t("common.saving") : t("dm.save")}
            </Button>
          )}
          <Button size="sm" variant="ghost" disabled={busy} onClick={reset}>
            {t("common.cancel")}
          </Button>
        </div>
      )}
    </li>
  );
}

function Section({ title, hint, danger, children }: { title?: string; hint?: string; danger?: boolean; children: ReactNode }) {
  return (
    <section className={cn("space-y-3", danger && "rounded-xl border border-destructive/30 p-4")}>
      {(title || hint) && (
        <div>
          {title && <h3 className={cn("text-sm font-semibold", danger ? "text-destructive" : "text-foreground")}>{title}</h3>}
          {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
        </div>
      )}
      {children}
    </section>
  );
}

/* ---------- The panel ---------- */

export function DrawManager({
  event,
  bracket,
  matches,
  entrants,
  hints,
  blocked,
  manual,
  published,
  timed,
  played,
  areas,
  dayStart,
  dayEnd,
  minDate,
  maxDate,
  registrationOpen,
  closesOn,
  status,
  extraAction,
  children,
  refresh,
}: {
  event: string;
  bracket?: JsonRecord;
  matches: DrawMatch[];
  entrants: { id: string; name: string }[];
  /** Why a draw cannot be made yet, or that it can. */
  hints: string[];
  blocked: boolean;
  manual: boolean;
  published: boolean;
  timed: boolean;
  played: number;
  areas: number;
  dayStart: string;
  dayEnd: string;
  minDate: string;
  maxDate: string;
  /** Entries are still coming in, so a draw made now misses late joiners. */
  registrationOpen: boolean;
  closesOn: string;
  /** The tag and progress line, shown at the left of the toolbar. */
  status: ReactNode;
  /** A link or button shown beside the main action. */
  extraAction?: ReactNode;
  /** The bracket, given the edit settings while the organizer is editing matches. It is replaced by an action form while one is open. */
  children?: (edit?: BracketEdit) => ReactNode;
  refresh: () => Promise<void>;
}) {
  const { t, locale } = useEventsT();
  const [clearText, setClearText] = useState("");
  const [courts, setCourts] = useState(String(areas));
  const [alsoTimes, setAlsoTimes] = useState(true);
  const [picked, setPicked] = useState("");
  const [swap, setSwap] = useState<{ a: string; b: string } | null>(null);
  const [swapWhy, setSwapWhy] = useState("");
  const [swapBusy, setSwapBusy] = useState(false);
  const [swapError, setSwapError] = useState("");
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState(false);
  type Mode = "generate" | "auto" | "publish" | "hide" | "redraw" | "clear";
  const [mode, setMode] = useState<Mode | null>(null);
  const back = () => setMode(null);
  const hasDraw = Boolean(bracket);
  const risky = published || played > 0;
  const inRoundOne = matches
    .filter((match) => match.round === 0)
    .flatMap((match) => [match.a, match.b])
    .filter((entry) => entry.id);
  const shape = bracketShape(entrants.length);
  const span = timetableSpan(matches);
  const clock = (ms: number) =>
    new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(ms);
  const courtsOk = Number.isInteger(Number(courts)) && Number(courts) >= 1 && Number(courts) <= 16;
  const run = async (action: string, body: JsonRecord, reason: string, done: string) => {
    await carnivalAction(action, { event, ...body, ...(reason ? { reason } : {}) });
    await refresh();
    toast.success(t(done));
  };
  const shapeChanged = hasDraw && entrants.length !== inRoundOne.length;

  const auto = () => (
    <Step
      flat
      startOpen
      onClose={back}
      title={timed ? t("dm.autoAgain") : t("dm.auto")}
      description={t(timed ? "dm.autoDescAgain" : "dm.autoDesc", { start: dayStart, end: dayEnd })}
      label={timed ? t("fl.rebuild") : t("dm.autoButton")}
      reason={published ? "required" : "none"}
      canConfirm={courtsOk}
      extra={
        <Field label={t("draws.courts")}>
          <Input className="w-24" type="number" min={1} max={16} value={courts} onChange={(event) => setCourts(event.target.value)} />
        </Field>
      }
      onConfirm={(reason) => run("schedule", { courts: Number(courts), ...(risky ? { acknowledge: true } : {}) }, reason, "draws.done.schedule")}
    />
  );
  const panels: Record<Mode, ReactNode> = {
    generate: (
      <Step
        flat
        startOpen
        onClose={back}
        title={t("draws.generate")}
        description={t("dm.generateDesc")}
        label={t("draws.generate")}
        disabledNote={blocked ? hints[0] : undefined}
        canConfirm={!alsoTimes || courtsOk}
      extra={
        <div className="space-y-3 rounded-lg bg-muted/40 p-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="size-4" checked={alsoTimes} onChange={(event) => setAlsoTimes(event.target.checked)} />
            {t("dm.alsoTimes")}
          </label>
          {alsoTimes && (
            <Field label={t("draws.courts")} hint={t("dm.alsoTimesHint", { start: dayStart, end: dayEnd })}>
              <Input className="w-28" type="number" min={1} max={16} value={courts} onChange={(event) => setCourts(event.target.value)} />
            </Field>
          )}
        </div>
      }
      onConfirm={async (reason) => {
        await run("draw", {}, reason, "draws.done.draw");
        if (!alsoTimes) return;
        try {
          await run("schedule", { courts: Number(courts) }, "", "draws.done.schedule");
        } catch (err) {
          throw new Error(`${t("dm.drawMadeNoTimes")} ${errorMessage(err)}`);
        }
      }}
      />
    ),
    auto: auto(),
    publish: (
      <Step
        flat
        startOpen
        onClose={back}
        title={t("draws.publish")}
        description={t("dm.publishDesc")}
        label={registrationOpen ? t("fl.draw.publishAnyway") : t("draws.publish")}
        extra={
          <div className="space-y-2">
            {registrationOpen && <p className="text-sm text-muted-foreground">{t("fl.draw.openNote", { date: closesOn })}</p>}
            {span && <p className="text-sm">{t("draws.publishSpan", { count: span.count, from: clock(span.from), to: clock(span.to) })}</p>}
          </div>
        }
        onConfirm={(reason) => run("publish", { published: true }, reason, "draws.done.publish")}
      />
    ),
    hide: (
      <Step
        flat
        startOpen
        onClose={back}
        title={t("draws.hide")}
        description={t("dm.hideDesc")}
        label={t("draws.hide")}
        onConfirm={(reason) => run("publish", { published: false }, reason, "draws.done.hide")}
      />
    ),
    redraw: (
                <Step
 flat
 startOpen
 onClose={back}
                  title={t("draws.redraw")}
                  description={t("draws.redrawDesc")}
                  label={t("draws.redraw")}
                  reason={published ? "required" : "optional"}
                  disabledNote={played > 0 ? t("draws.lockedPlayed") : undefined}
                  extra={
                    <div className="space-y-2 text-sm">
                      {published && <p className="text-muted-foreground">{t("draws.warnPublished")}</p>}
                      {shapeChanged && <p className="text-muted-foreground">{t("draws.warnRedrawShape")}</p>}
                    </div>
                  }
                  onConfirm={(reason) => run("redraw", published ? { acknowledge: true } : {}, reason, "draws.done.redraw")}
                />
    ),
    clear: (
                <Step
 flat
 startOpen
 onClose={back}
                  title={t("draws.clear")}
                  description={t("draws.clearDesc")}
                  label={t("draws.clear")}
                  destructive
                  reason={risky ? "required" : "optional"}
                  extra={
          <div className="space-y-2">
            {risky && (
              <p className="text-sm text-muted-foreground">
                {published ? `${t("draws.warnPublished")} ` : ""}
                {played > 0 ? t("draws.warnPlayedLost", { count: played }) : ""}
              </p>
            )}
            {played > 0 && (
              <Field label={t("fl.clearType")}>
                <Input className="w-40" value={clearText} onChange={(event) => setClearText(event.target.value)} />
              </Field>
            )}
          </div>
        }
        canConfirm={played === 0 || clearText.trim().toUpperCase() === "CLEAR"}
        onConfirm={async (reason) => {
                    await run("clearDraw", risky ? { acknowledge: true } : {}, reason, "draws.done.clearDraw");
                  }}
                />
    ),
  };

  const secondary: { mode: Mode; label: string; disabled?: string }[] = hasDraw
    ? [
        { mode: "redraw", label: t("draws.redraw"), disabled: played > 0 ? t("draws.lockedPlayed") : undefined },
        ...(timed && published ? [{ mode: "hide" as Mode, label: t("draws.hide") }] : []),
        { mode: "clear", label: t("draws.clear") },
      ]
    : [];
  const primary: { mode: Mode; label: string; disabled?: string } | null = !hasDraw
    ? manual ? null : { mode: "generate", label: t("draws.generate"), disabled: blocked ? hints[0] : undefined }
    : !timed
      ? { mode: "auto", label: t("dm.autoButton") }
      : !published
        ? { mode: "publish", label: registrationOpen ? t("fl.draw.publishAnyway") : t("draws.publish") }
        : null;

  const nameOfId = (id: string) => inRoundOne.find((entry) => entry.id === id)?.name ?? id;
  const onPick = (id: string) => {
    if (swap) return;
    if (!picked) setPicked(id);
    else if (picked === id) setPicked("");
    else {
      setSwap({ a: picked, b: id });
      setPicked("");
    }
  };
  const stopEditing = () => {
    setEditing(false);
    setPicked("");
    setSwap(null);
    setSwapWhy("");
    setSwapError("");
  };
  const confirmSwap = async () => {
    if (!swap) return;
    setSwapBusy(true);
    setSwapError("");
    try {
      await run("swapEntrants", { a: swap.a, b: swap.b, ...(published ? { acknowledge: true } : {}) }, swapWhy.trim(), "draws.done.swap");
      setSwap(null);
      setSwapWhy("");
    } catch (err) {
      setSwapError(errorMessage(err));
    } finally {
      setSwapBusy(false);
    }
  };
  const editConfig: BracketEdit | undefined = editing
    ? { event, requireReason: published, minDate, maxDate, refresh, canSwap: played === 0, picked, onPick }
    : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {status}
        {(
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {extraAction}
            {hasDraw && (
              <Button variant="outline" aria-pressed={editing} className={cn(editing && "border-primary text-primary")} onClick={() => (editing ? stopEditing() : setEditing(true))}>
                {editing && <Check className="size-4" />}
                {editing ? t("fl.done") : t("fl.editMatches")}
              </Button>
            )}
            {secondary.filter((item) => item.mode === "redraw").map((item) => (
              <Button key={item.mode} variant="outline" disabled={Boolean(item.disabled)} title={item.disabled} onClick={() => setMode(item.mode)}>
                {item.label}
              </Button>
            ))}
            {hasDraw && (
              // The rarer and riskier actions stay out of the row of everyday buttons.
              <Popover.Root open={menu} onOpenChange={setMenu}>
                <Popover.Trigger asChild>
                  <Button variant="outline" size="icon" aria-label={t("rv.more")} title={t("rv.more")}>
                    <Ellipsis className="size-4" />
                  </Button>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content align="end" sideOffset={4} className="z-50 flex min-w-52 flex-col rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg">
                    {[
                      ...(timed ? [{ mode: "auto" as Mode, label: t("dm.autoAgain") }] : []),
                      ...secondary.filter((item) => item.mode !== "redraw"),
                    ].map((item) => (
                      <Button key={item.mode} variant="ghost" size="sm" className={cn("justify-start", item.mode === "clear" && "text-destructive hover:text-destructive")} onClick={() => { setMenu(false); setMode(item.mode); }}>
                        {item.label}
                      </Button>
                    ))}
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
            )}
            {primary && (
              <Button disabled={Boolean(primary.disabled)} title={primary.disabled} onClick={() => setMode(primary.mode)}>
                {primary.label}
              </Button>
            )}
          </div>
        )}
      </div>
      <>
      {!hasDraw && (
        <Section>
          {(blocked ? hints : hints.slice(1)).length > 0 && (
            <div className="space-y-1 text-sm text-muted-foreground">
              {(blocked ? hints : hints.slice(1)).map((hint) => (
                <p key={hint}>{hint}</p>
              ))}
            </div>
          )}
          {!manual && entrants.length > 0 && (
            <div className="space-y-1 text-sm">
              <p className="font-medium">{t("draws.generatePreview", { count: entrants.length })}</p>
              <p className="max-h-32 overflow-y-auto text-muted-foreground">{entrants.map((entry) => entry.name).join(", ")}</p>
              {entrants.length === 2 ? (
                <p>{t("draws.shapeTwo", { a: entrants[0].name, b: entrants[1].name })}</p>
              ) : (
                <p>
                  {t("draws.shapeMatches", { count: shape.matches })}
                  {shape.byes > 0 ? ` ${t("draws.shapeByes", { count: shape.byes })}` : ""}
                </p>
              )}
            </div>
          )}
        </Section>
      )}
      {hasDraw && timed && !published && registrationOpen && (
        <p className="flex items-start gap-2 rounded-lg border border-status-warn/30 bg-status-warn/10 px-3 py-2 text-sm text-status-warn">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t("fl.draw.openNote", { date: closesOn })}
        </p>
      )}
      {editing && played === 0 && matches.filter((match) => match.round === 0).length > 1 && (
        <p className="text-sm text-muted-foreground">{t("fl.edit.hint")}</p>
      )}
      {editing && !mode && (picked || swap) && (
        // Floats at the bottom so picking a player never pushes the bracket around.
        <div role="status" className="fixed inset-x-0 bottom-0 z-50 border-t bg-background px-4 py-2.5 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] md:left-[var(--sidebar-width)] md:px-6">
          {swap ? (
            <div className="space-y-2 text-sm">
              <p className="font-medium">{t("fl.edit.confirmSwap", { a: nameOfId(swap.a), b: nameOfId(swap.b) })}</p>
              {published && <p className="text-muted-foreground">{t("draws.warnPublished")}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  className="min-w-48 flex-1"
                  aria-label={published ? t("draws.changeWhy") : t("draws.changeWhyOptional")}
                  placeholder={published ? t("draws.changeWhy") : t("draws.changeWhyOptional")}
                  value={swapWhy}
                  maxLength={500}
                  onChange={(event) => setSwapWhy(event.target.value)}
                />
                <Button disabled={swapBusy || (published && !swapWhy.trim())} onClick={() => void confirmSwap()}>
                  {swapBusy ? t("common.saving") : t("dm.swapButton")}
                </Button>
                <Button variant="outline" disabled={swapBusy} onClick={() => { setSwap(null); setSwapWhy(""); setSwapError(""); }}>
                  {t("common.cancel")}
                </Button>
              </div>
              {swapError && <p role="alert" className="text-destructive">{swapError}</p>}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p className="font-medium">{t("fl.edit.pickSecond", { name: nameOfId(picked) })}</p>
              <Button variant="outline" size="sm" onClick={() => setPicked("")}>{t("common.cancel")}</Button>
            </div>
          )}
        </div>
      )}
      {children?.(editConfig)}
      </>
      {mode && (
        // The action opens as a bar over the page, so the bracket stays in view and nothing is replaced.
        <div role="dialog" aria-label={mode} className="fixed inset-x-0 bottom-0 z-50 border-t bg-background px-4 py-2.5 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] md:left-[var(--sidebar-width)] md:px-6 max-h-[60vh] overflow-y-auto">
          {panels[mode]}
        </div>
      )}
    </div>
  );
}


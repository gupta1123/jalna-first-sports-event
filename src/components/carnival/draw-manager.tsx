"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { carnivalAction, CarnivalError, errorMessage } from "@/lib/carnival/api";
import type { DrawMatch } from "@/lib/carnival/draws";
import type { JsonRecord } from "@/lib/carnival/types";
import { useMatchLabels } from "./draw-bracket";
import { bracketShape, timetableSpan } from "./draw-state";
import { useEventsT } from "./i18n";
import { Field, NativeSelect } from "./shared";

/* ---------- Dates are kept in UTC and shown and typed in IST ---------- */

const IST_PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** An ISO timestamp as the date and time a person in Jalna would read off a clock. */
export function istParts(iso: string): { date: string; time: string } {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return { date: "", time: "" };
  const parts = Object.fromEntries(IST_PARTS.formatToParts(at).map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** The ISO timestamp for a date and time typed in IST, or "" when either is missing. */
export function fromIst(date: string, time: string): string {
  if (!date || !time) return "";
  const at = Date.parse(`${date}T${time}:00+05:30`);
  return Number.isNaN(at) ? "" : new Date(at).toISOString();
}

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
  onConfirm: (reason: string) => Promise<void>;
}) {
  const { t } = useEventsT();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => {
    setOpen(false);
    setWhy("");
    setError("");
  };
  const ready = canConfirm && (reason !== "required" || why.trim().length > 0);
  return (
    <div className="space-y-3 rounded-lg border p-4">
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

function MatchRow({
  match,
  total,
  number,
  event,
  reason,
  refresh,
  minDate,
  maxDate,
}: {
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

  return (
    <li className="space-y-2 rounded-lg border p-3">
      <div>
        <p className="text-xs text-muted-foreground">
          {labels.round(match.round, total)}
          {number ? ` · ${number}` : ""}
        </p>
        <p className="text-sm font-medium">{names.join(" · ")}</p>
        {!played && match.scheduledAt && <p className="text-xs text-muted-foreground">{labels.when(match)}</p>}
      </div>
      {played ? (
        <p className="text-sm text-muted-foreground">
          {t("dm.played")} · {labels.when(match)}
          {match.score ? ` · ${match.score}` : ""}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-[1fr_auto_4.5rem] items-end gap-2">
            <label className="grid gap-1 text-xs text-muted-foreground">
              {t("dm.date")}
              <Input
                type="date"
                value={date}
                min={minDate}
                max={maxDate}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs text-muted-foreground">
              {t("dm.time")}
              <Input type="time" step={300} value={time} onChange={(event) => setTime(event.target.value)} />
            </label>
            <label className="grid gap-1 text-xs text-muted-foreground">
              {t("dm.area")}
              <Input type="number" min={1} max={16} value={court} onChange={(event) => setCourt(event.target.value)} />
            </label>
          </div>
          {(dirty || message) && (
            <div className="space-y-2">
              {message && (
                <p role="alert" className="text-sm text-destructive">
                  {message}
                </p>
              )}
              <div className="flex gap-2">
                {confirmNeeded ? (
                  <Button size="sm" variant="destructive" disabled={busy || !iso} onClick={() => void save(true)}>
                    {t("dm.saveAnyway")}
                  </Button>
                ) : (
                  <Button size="sm" disabled={busy || !dirty || !iso || !court} onClick={() => void save(false)}>
                    {busy ? t("common.saving") : t("dm.save")}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setDate(initial.date);
                    setTime(initial.time);
                    setCourt(match.court);
                    setMessage("");
                    setConfirmNeeded(false);
                  }}
                >
                  {t("common.cancel")}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </li>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

/* ---------- The panel ---------- */

export function DrawManager({
  event,
  label,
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
  header,
  refresh,
  onClose,
}: {
  event: string;
  label: string;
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
  header: ReactNode;
  refresh: () => Promise<void>;
  onClose: () => void;
}) {
  const { t, locale } = useEventsT();
  const [timesReason, setTimesReason] = useState("");
  const [courts, setCourts] = useState(String(areas));
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const hasDraw = Boolean(bracket);
  const risky = published || played > 0;
  const rounds = matches.length ? Math.max(...matches.map((match) => match.round)) + 1 : 0;
  const playable = matches.filter((match) => !match.bye);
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
  const state = !hasDraw ? t("dm.stateNone") : published ? t("dm.statePublished") : t("dm.stateDrawn");

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-xl">
        <SheetHeader className="space-y-2 border-b pr-12">
          <SheetTitle>{label}</SheetTitle>
          <SheetDescription>{state}</SheetDescription>
          {header}
        </SheetHeader>

        <div className="space-y-8 p-4">
          {!hasDraw && (
            <Section title={t("dm.entries")}>
              <div className="space-y-1 rounded-lg border p-4 text-sm">
                {hints.map((hint) => (
                  <p key={hint}>{hint}</p>
                ))}
              </div>
              {!manual && entrants.length > 0 && (
                <div className="space-y-2 rounded-lg border p-4 text-sm">
                  <p className="font-medium">{t("draws.generatePreview", { count: entrants.length })}</p>
                  <p className="max-h-32 overflow-y-auto text-muted-foreground">{entrants.map((entry) => entry.name).join(", ")}</p>
                  <p>{t("draws.generateShape", { matches: shape.matches, byes: shape.byes })}</p>
                </div>
              )}
              {!manual && (
                <Step
                  title={t("draws.generate")}
                  description={t("dm.generateDesc")}
                  label={t("draws.generate")}
                  disabledNote={blocked ? hints[0] : undefined}
                  onConfirm={(reason) => run("draw", {}, reason, "draws.done.draw")}
                />
              )}
            </Section>
          )}

          {hasDraw && (
            <>
              <Section title={t("dm.times")}>
                <p className="text-sm text-muted-foreground">{t("dm.timesHint", { start: dayStart, end: dayEnd })}</p>
                {published && (
                  <Field label={t("dm.timesReason")} required>
                    <Input value={timesReason} maxLength={500} onChange={(event) => setTimesReason(event.target.value)} />
                  </Field>
                )}
                {playable.length ? (
                  <ol className="space-y-2">
                    {playable.map((match) => (
                      <MatchRow
                        key={`${match.round}-${match.match}-${match.scheduledAt}-${match.court}-${match.winner}`}
                        match={match}
                        total={rounds}
                        number={playable.filter((other) => other.round === match.round).length > 1 ? playable.filter((other) => other.round === match.round).indexOf(match) + 1 : undefined}
                        event={event}
                        reason={timesReason}
                        refresh={refresh}
                        minDate={minDate}
                        maxDate={maxDate}
                      />
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("dm.noTimes")}</p>
                )}
                <Step
                  title={t("dm.auto")}
                  description={t("dm.autoDesc", { start: dayStart, end: dayEnd })}
                  label={t("dm.autoButton")}
                  reason={published ? "required" : "none"}
                  canConfirm={courtsOk}
                  extra={
                    <Field label={t("draws.courts")} hint={t("draws.courtsHint")}>
                      <Input type="number" min={1} max={16} value={courts} onChange={(event) => setCourts(event.target.value)} />
                    </Field>
                  }
                  onConfirm={(reason) => run("schedule", { courts: Number(courts), ...(risky ? { acknowledge: true } : {}) }, reason, "draws.done.schedule")}
                />
              </Section>

              <Section title={t("dm.visibility")}>
                {published ? (
                  <Step
                    title={t("draws.hide")}
                    description={t("dm.hideDesc")}
                    label={t("draws.hide")}
                    onConfirm={(reason) => run("publish", { published: false }, reason, "draws.done.hide")}
                  />
                ) : (
                  <Step
                    title={t("draws.publish")}
                    description={t("dm.publishDesc")}
                    label={t("draws.publish")}
                    disabledNote={timed ? undefined : t("dm.needsTimes")}
                    extra={span ? <p className="text-sm">{t("draws.publishSpan", { count: span.count, from: clock(span.from), to: clock(span.to) })}</p> : undefined}
                    onConfirm={(reason) => run("publish", { published: true }, reason, "draws.done.publish")}
                  />
                )}
              </Section>

              <Section title={t("dm.players")}>
                <Step
                  title={t("draws.swap")}
                  description={t("dm.playersDesc")}
                  label={t("dm.swapButton")}
                  reason={published ? "required" : "optional"}
                  disabledNote={played > 0 ? t("draws.lockedPlayed") : undefined}
                  canConfirm={Boolean(first && second && first !== second)}
                  extra={
                    <div className="space-y-3">
                      {[
                        { label: t("dm.first"), value: first, set: setFirst },
                        { label: t("dm.second"), value: second, set: setSecond },
                      ].map((field) => (
                        <Field key={field.label} label={field.label}>
                          <NativeSelect label={field.label} value={field.value} onChange={field.set}>
                            <option value="">{t("dm.choose")}</option>
                            {inRoundOne.map((entry) => (
                              <option key={entry.id} value={entry.id}>
                                {entry.name}
                              </option>
                            ))}
                          </NativeSelect>
                        </Field>
                      ))}
                      {first && first === second && <p className="text-sm text-destructive">{t("dm.swapSame")}</p>}
                      {published && <p className="text-sm text-muted-foreground">{t("draws.warnPublished")}</p>}
                    </div>
                  }
                  onConfirm={async (reason) => {
                    await run("swapEntrants", { a: first, b: second, ...(published ? { acknowledge: true } : {}) }, reason, "draws.done.swap");
                    setFirst("");
                    setSecond("");
                  }}
                />
              </Section>

              <Section title={t("dm.startOver")}>
                <Step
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
                <Step
                  title={t("draws.clear")}
                  description={t("draws.clearDesc")}
                  label={t("draws.clear")}
                  destructive
                  reason={risky ? "required" : "optional"}
                  extra={
                    risky ? (
                      <p className="text-sm text-muted-foreground">
                        {published ? `${t("draws.warnPublished")} ` : ""}
                        {played > 0 ? t("draws.warnPlayedLost", { count: played }) : ""}
                      </p>
                    ) : undefined
                  }
                  onConfirm={async (reason) => {
                    await run("clearDraw", risky ? { acknowledge: true } : {}, reason, "draws.done.clearDraw");
                    onClose();
                  }}
                />
              </Section>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

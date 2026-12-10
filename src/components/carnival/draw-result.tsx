"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Minus, Plus, Trophy } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { carnivalAction, errorMessage } from "@/lib/carnival/api";
import type { DrawMatch } from "@/lib/carnival/draws";
import { bestOfChoices, checkScore, formFrom, scoreWarning, withBestOf, type ScoreForm } from "@/lib/carnival/scoring";
import type { Scoring } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { useCarnivalAdmin } from "./admin-context";
import { useMatchLabels } from "./draw-bracket";
import { laterResultsRemoved } from "./draw-state";
import { SportArt } from "./home-art";
import { useEventsT } from "./i18n";
import { Field } from "./shared";
import styles from "./draw-result.module.css";

const digits = (value: string) => value.replace(/\D/g, "");

/** Enter, correct or remove one match result. Says what else a correction will remove before it happens. */
export function ResultPanel({
  event,
  scoring: sportScoring,
  bestOf: drawBestOf,
  matches,
  match,
  onClose,
  refresh,
}: {
  event: string;
  /** How the sport is usually scored. */
  scoring: Scoring;
  /** The match length this draw plays, when it is not the sport's usual one. */
  bestOf?: number;
  matches: DrawMatch[];
  match: DrawMatch;
  onClose: () => void;
  refresh: () => Promise<void>;
}) {
  const { t, content } = useEventsT();
  const { publicData, workspace } = useCarnivalAdmin();
  const labels = useMatchLabels();
  const usual = sportScoring.type === "sets" ? sportScoring.bestOf : 0;
  // A recorded result with more sets than the draw's length (an older result) keeps its own length.
  const [length, setLength] = useState(() => Math.max(drawBestOf ?? usual, Math.ceil(((match.scoreData?.sets?.length ?? 0) + 1) / 2) * 2 - 1));
  const scoring = withBestOf(sportScoring, length);
  const side = (id: string) => (id === match.a.id ? "a" : id === match.b.id ? "b" : null);
  const [form, setForm] = useState<ScoreForm>(() => formFrom(scoring, match.scoreData));
  // Only used when the score cannot decide it: a result-only sport, a walkover, a level score.
  const [chosen, setChosen] = useState<"a" | "b" | null>(side(match.winner));
  /** The organizer asked to remove the recorded result and is giving the reason. */
  const [removing, setRemoving] = useState(false);
  const [touched, setTouched] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const recorded = Boolean(match.winner);
  const check = checkScore(scoring, form, chosen);
  const winner = check.ok ? (check.winner === "a" ? match.a.id : match.b.id) : "";
  const changingWinner = recorded && Boolean(winner) && winner !== match.winner;
  const removed = removing
    ? laterResultsRemoved(matches, match.round, match.match, "")
    : changingWinner ? laterResultsRemoved(matches, match.round, match.match, winner) : 0;
  const before = checkScore(scoring, formFrom(scoring, match.scoreData), side(match.winner));
  const unchanged = winner === match.winner && JSON.stringify(check.ok ? check.data : null) === JSON.stringify(before.ok ? before.data : null);
  const bestOf = scoring.type === "sets" ? scoring.bestOf : 0;
  const sport = event.split("|")[0];
  const cricket = sport === "Cricket";
  const level = scoring.type === "points" && !form.walkover && form.points[0].trim() !== "" && form.points[0].trim() === form.points[1].trim();
  const settled = form.tiebreak[0].trim() !== "" || form.tiebreak[1].trim() !== "";
  // A level score is settled by a tiebreak score, or, when there is none to enter, by picking the winner and adding a note.
  const needsPick = scoring.type === "result" || form.walkover || (level && !settled);
  const pointsLabel = cricket ? t("dr.runs") : sport === "Football" ? t("dr.goals") : sport === "Archery" ? t("dr.total") : t("dr.points");
  const tiebreakLabel = sport === "Football" ? t("dr.tb.football") : sport === "Archery" ? t("dr.tb.archery") : cricket ? t("dr.tb.cricket") : t("dr.tb.default");
  const typed = form.sets.some(([x, y]) => x || y) || form.points.some(Boolean) || form.walkover;
  const patch = (next: Partial<ScoreForm>) => {
    setForm((cur) => ({ ...cur, ...next }));
    setTouched(true);
    // New points decide the winner afresh, so an earlier pick must not hold the old one.
    if (scoring.type === "points" && (next.points || next.walkover === false)) setChosen(null);
  };
  /** Every set of the match gets a box; the ones left empty are ignored. */
  const sets = Array.from({ length: Math.max(bestOf, form.sets.length) }, (_, i): [string, string] => form.sets[i] ?? ["", ""]);
  const setCell = (index: number, cell: 0 | 1, value: string) => patch({ sets: sets.map((row, i): [string, string] => (i === index ? (cell === 0 ? [value, row[1]] : [row[0], value]) : row)) });
  const pair = (current: [string, string], i: number, value: string): [string, string] => (i === 0 ? [value, current[1]] : [current[0], value]);
  const chess = sport === "Chess";
  const icon = workspace.catalog?.find((item) => item.name === sport)?.icon || publicData.sports.find((item) => item.name === sport)?.icon;
  const scored = !form.walkover && scoring.type !== "result";
  /** Sports whose score is one number each, which sits beside the name. */
  const single = scored && scoring.type === "points" && !cricket;
  const stepper = sport === "Football";
  const total = new Set(matches.map((m) => m.round)).size;
  const warning = scoreWarning(sport, scoring, form);

  async function send(nextWinner: string) {
    setBusy(true);
    setError("");
    const wiped = recorded && nextWinner !== match.winner ? laterResultsRemoved(matches, match.round, match.match, nextWinner) : 0;
    try {
      await carnivalAction("result", {
        event,
        round: match.round,
        match: match.match,
        winner: nextWinner,
        ...(nextWinner && check.ok ? { scoreData: check.data } : {}),
        ...(nextWinner && scoring.type === "sets" ? { bestOf: scoring.bestOf } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
        ...(wiped ? { acknowledge: true } : {}),
      });
      await refresh();
      toast.success(nextWinner ? t("draws.recorded") : t("draws.resultRemoved"));
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  const scoreInput = (label: string, value: string, name: string, max: number, onChange: (value: string) => void, decimal = false) => (
    <Input
      className={styles.score}
      inputMode={decimal ? "decimal" : "numeric"}
      maxLength={max}
      disabled={busy}
      value={value}
      aria-label={`${label} · ${name}`}
      onChange={(e) => onChange(decimal ? e.target.value.replace(/[^\d.]/g, "") : digits(e.target.value))}
    />
  );

  const sideCard = (key: "a" | "b", i: 0 | 1) => {
    const entry = match[key];
    const won = needsPick ? chosen === key : check.ok && check.winner === key;
    const who = (
      <>
        <span className={styles.dot} aria-hidden="true">{won && <Trophy className="size-3.5" />}</span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{entry.name}</span>
          {won && <span className="block text-xs text-muted-foreground">{t("dr.won")}</span>}
        </span>
      </>
    );
    const setPoints = (value: string) => patch({ points: pair(form.points, i, value) });
    const step = (by: number) => setPoints(String(Math.min(999, Math.max(0, Number(form.points[i] || 0) + by))));
    return (
      <div key={entry.id} className={styles.side} data-won={won}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {needsPick ? (
            <button type="button" role="radio" aria-checked={chosen === key} disabled={busy} className={styles.who} onClick={() => { setChosen(key); setTouched(true); }}>
              {who}
            </button>
          ) : (
            <div className={styles.who}>{who}</div>
          )}
          {single && (
            <div className="flex items-center gap-1.5">
              {stepper && (
                <Button type="button" variant="outline" size="icon" disabled={busy || !Number(form.points[i])} aria-label={t("dr.less", { name: entry.name })} onClick={() => step(-1)}>
                  <Minus className="size-4" />
                </Button>
              )}
              <div className="w-20">{scoreInput(pointsLabel, form.points[i], entry.name, 3, setPoints)}</div>
              {stepper && (
                <Button type="button" variant="outline" size="icon" disabled={busy} aria-label={t("dr.more", { name: entry.name })} onClick={() => step(1)}>
                  <Plus className="size-4" />
                </Button>
              )}
            </div>
          )}
        </div>
        {scored && cricket && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            <label className={styles.cell}>{t("dr.runs")}{scoreInput(t("dr.runs"), form.points[i], entry.name, 3, setPoints)}</label>
            <label className={styles.cell}>{t("dr.wickets")}{scoreInput(t("dr.wickets"), form.wickets[i], entry.name, 2, (value) => patch({ wickets: pair(form.wickets, i, value) }))}</label>
            <label className={styles.cell}>{t("dr.overs")}{scoreInput(t("dr.overs"), form.overs[i], entry.name, 4, (value) => patch({ overs: pair(form.overs, i, value) }), true)}</label>
          </div>
        )}
        {scored && scoring.type === "sets" && (
          <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(sets.length, 5)}, minmax(0, 1fr))` }}>
            {sets.map((row, set) => (
              <label key={set} className={styles.cell}>
                {set + 1}
                {scoreInput(t("dr.set", { n: set + 1 }), row[i], entry.name, 2, (value) => setCell(set, i, value))}
              </label>
            ))}
          </div>
        )}
        {level && (
          <label className="mt-3 flex items-center justify-between gap-3 border-t border-dashed pt-3 text-xs text-muted-foreground">
            {tiebreakLabel}
            <span className="w-20">{scoreInput(tiebreakLabel, form.tiebreak[i], entry.name, 2, (value) => patch({ tiebreak: pair(form.tiebreak, i, value) }))}</span>
          </label>
        )}
      </div>
    );
  };

  const chips = scoring.type === "result" && chess
    ? [t("dr.how.checkmate"), t("dr.how.resigned"), t("dr.how.time"), t("dr.chip.tiebreak")]
    : needsPick ? [scoring.type === "result" ? t("dr.chip.tiebreak") : tiebreakLabel] : [];
  const note = chess ? t("dr.noteChess") : scoring.type === "sets" ? t("dr.noteSets") : sport === "Football" ? t("dr.noteTie") : t("dr.noteGeneral");
  const canSave = check.ok && Boolean(winner) && !unchanged && (!changingWinner || Boolean(reason.trim()));
  // The reason is asked for only once there is something to explain.
  const askReason = recorded && (removing || !unchanged);

  return (
    <Sheet open onOpenChange={(open) => !open && !busy && onClose()}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="flex-row items-center gap-3 border-b px-5 py-4 pr-12">
          <span className={styles.mark}><SportArt icon={icon} /></span>
          <div className="min-w-0">
            <SheetTitle>{content(sport)} · {content(event.split("|")[1] ?? "")}</SheetTitle>
            <SheetDescription>{labels.round(match.round, total)} · {labels.when(match)}</SheetDescription>
          </div>
        </SheetHeader>
        <form
          className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (removing) {
              if (reason.trim()) void send("");
            } else if (canSave) void send(winner);
          }}
        >
          {scoring.type === "sets" && !form.walkover && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">{t("dr.length")}</p>
              <div role="radiogroup" aria-label={t("dr.length")} className="flex gap-1">
                {bestOfChoices(sportScoring, length).map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={length === n}
                    disabled={busy || recorded}
                    onClick={() => { setLength(n); setForm((cur) => ({ ...cur, sets: cur.sets.slice(0, n) })); setTouched(true); }}
                    className={cn("rounded-md border px-2.5 py-1 text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60", length === n ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted/60")}
                  >
                    {n === 1 ? t("dr.lengthOne") : t("dr.lengthN", { n })}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-2">
            {needsPick && <p id="winner" className="text-sm font-medium">{scoring.type === "points" && !form.walkover ? t("dr.tiePick") : t("draws.selectWinner")}</p>}
            <div role={needsPick ? "radiogroup" : undefined} aria-labelledby={needsPick ? "winner" : undefined} className="grid gap-2">
              {sideCard("a", 0)}
              {sideCard("b", 1)}
            </div>
            {level && !settled && <p className="text-xs text-muted-foreground">{t("dr.levelOr")}</p>}
          </div>
          <label className="flex w-fit items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" className="size-3.5 accent-primary" checked={form.walkover} disabled={busy} onChange={(e) => patch({ walkover: e.target.checked })} />
            {t("dr.walkover")}
          </label>
          {chips.length > 0 && !form.walkover && (
            <div className="space-y-1.5">
              {chess && <p className="text-sm font-medium">{t("dr.how")}</p>}
              <div className="flex flex-wrap gap-1.5">
                {chips.map((label) => (
                  <button key={label} type="button" disabled={busy} aria-pressed={form.note === label} className={styles.chip} onClick={() => patch({ note: form.note === label ? "" : label })}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Field label={t("dr.note")}>
            <Input value={form.note} maxLength={100} disabled={busy} placeholder={note} onChange={(e) => patch({ note: e.target.value })} />
          </Field>
          {warning && <p role="status" className="text-sm text-muted-foreground">{t("dr.warn.game", { score: warning })}</p>}
          {!check.ok && (touched || typed) && <p role="status" className="text-sm text-status-warn">{t(`dr.err.${check.error}`, { n: bestOf, need: Math.ceil(bestOf / 2) })}</p>}
          {removed > 0 && (
            <p role="alert" className="rounded-md border border-status-warn/40 bg-status-warn/10 p-3 text-sm">
              {t("draws.willRemove", { count: removed })}
            </p>
          )}
          {askReason && (
            <Field label={t("draws.changeReason")} required={removing || changingWinner}>
              <Input value={reason} maxLength={500} disabled={busy} autoFocus={removing} onChange={(e) => setReason(e.target.value)} />
            </Field>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {removing ? (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="destructive" disabled={busy || !reason.trim()}>
                {busy ? t("common.saving") : t("draws.removeResult")}
              </Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => { setRemoving(false); setReason(""); }}>
                {t("dr.keep")}
              </Button>
            </div>
          ) : (
            <>
              {(!recorded || !unchanged) && (
                <Button type="submit" className="w-full" disabled={busy || !canSave}>
                  {busy ? t("common.saving") : t("draws.record")}
                </Button>
              )}
              {recorded && (
                <button type="button" disabled={busy} className="text-xs text-muted-foreground underline underline-offset-4 hover:text-destructive" onClick={() => { setRemoving(true); setReason(""); }}>
                  {t("dr.removeAsk")}
                </button>
              )}
            </>
          )}
        </form>
      </SheetContent>
    </Sheet>
  );
}

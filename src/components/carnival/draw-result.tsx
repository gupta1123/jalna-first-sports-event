"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, X } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { carnivalAction, errorMessage } from "@/lib/carnival/api";
import type { DrawMatch } from "@/lib/carnival/draws";
import { checkScore, formFrom, type ScoreForm } from "@/lib/carnival/scoring";
import type { Scoring } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { useMatchLabels } from "./draw-bracket";
import { laterResultsRemoved } from "./draw-state";
import { useEventsT } from "./i18n";
import { Field } from "./shared";

/** Enter, correct or remove one match result. Says what else a correction will remove before it happens. */
export function ResultPanel({
  event,
  scoring,
  matches,
  match,
  onClose,
  refresh,
}: {
  event: string;
  scoring: Scoring;
  matches: DrawMatch[];
  match: DrawMatch;
  onClose: () => void;
  refresh: () => Promise<void>;
}) {
  const { t } = useEventsT();
  const labels = useMatchLabels();
  const side = (id: string) => (id === match.a.id ? "a" : id === match.b.id ? "b" : null);
  const [form, setForm] = useState<ScoreForm>(() => formFrom(scoring, match.scoreData));
  // Only used when the score cannot decide it: a result-only sport, a walkover, a level score.
  const [chosen, setChosen] = useState<"a" | "b" | null>(side(match.winner));
  const [touched, setTouched] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const recorded = Boolean(match.winner);
  const check = checkScore(scoring, form, chosen);
  const winner = check.ok ? (check.winner === "a" ? match.a.id : match.b.id) : "";
  const changingWinner = recorded && Boolean(winner) && winner !== match.winner;
  const removed = changingWinner ? laterResultsRemoved(matches, match.round, match.match, winner) : 0;
  const unchanged = JSON.stringify(check.ok ? check.data : null) === JSON.stringify(match.scoreData ?? {}) && winner === match.winner;
  const bestOf = scoring.type === "sets" ? scoring.bestOf : 0;
  const needsPick = scoring.type === "result" || form.walkover || (scoring.type === "points" && form.points[0].trim() !== "" && form.points[0].trim() === form.points[1].trim());
  const typed = form.sets.some(([x, y]) => x || y) || form.points.some(Boolean) || form.walkover;
  const patch = (next: Partial<ScoreForm>) => { setForm((cur) => ({ ...cur, ...next })); setTouched(true); };
  const setCell = (index: number, cell: 0 | 1, value: string) => patch({ sets: form.sets.map((row, i) => (i === index ? (cell === 0 ? [value, row[1]] : [row[0], value]) : row)) as [string, string][] });
  const total = new Set(matches.map((m) => m.round)).size;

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

  return (
    <Sheet open onOpenChange={(open) => !open && !busy && onClose()}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle>{recorded ? t("draws.editResult") : t("draws.enterResult")}</SheetTitle>
          <SheetDescription>
            {labels.round(match.round, total)} · {labels.when(match)}
          </SheetDescription>
        </SheetHeader>
        <form
          className="flex-1 space-y-5 overflow-y-auto px-5 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (check.ok && winner && !unchanged && (!changingWinner || reason.trim())) void send(winner);
          }}
        >
          {scoring.type === "sets" && !form.walkover && (
            <div className="space-y-2">
              <p className="text-sm font-medium">{t("dr.sets", { n: bestOf })}</p>
              <div className="grid grid-cols-[4rem_1fr_1fr_2rem] items-center gap-2 text-xs text-muted-foreground">
                <span />
                <span className="truncate">{match.a.name}</span>
                <span className="truncate">{match.b.name}</span>
                <span />
              </div>
              {form.sets.map((row, i) => (
                <div key={i} className="grid grid-cols-[4rem_1fr_1fr_2rem] items-center gap-2">
                  <span className="text-sm text-muted-foreground">{t("dr.set", { n: i + 1 })}</span>
                  {[0, 1].map((cell) => (
                    <Input key={cell} inputMode="numeric" maxLength={2} disabled={busy} value={row[cell]} aria-label={`${t("dr.set", { n: i + 1 })} · ${cell === 0 ? match.a.name : match.b.name}`} onChange={(e) => setCell(i, cell as 0 | 1, e.target.value.replace(/\D/g, ""))} />
                  ))}
                  {form.sets.length > 1 ? (
                    <Button type="button" variant="ghost" size="icon" className="size-8" disabled={busy} aria-label={t("dr.removeSet")} onClick={() => patch({ sets: form.sets.filter((_, j) => j !== i) })}>
                      <X className="size-4" />
                    </Button>
                  ) : <span />}
                </div>
              ))}
              {form.sets.length < bestOf && (
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => patch({ sets: [...form.sets, ["", ""]] })}>
                  <Plus className="size-4" />
                  {t("dr.addSet")}
                </Button>
              )}
            </div>
          )}
          {scoring.type === "points" && !form.walkover && (
            <div className="space-y-2">
              <p className="text-sm font-medium">{t("dr.points")}</p>
              {[match.a, match.b].map((entry, i) => (
                <div key={entry.id} className="grid grid-cols-[1fr_5rem] items-center gap-3">
                  <span className="truncate text-sm">{entry.name}</span>
                  <Input inputMode="numeric" maxLength={3} disabled={busy} value={form.points[i]} aria-label={entry.name} onChange={(e) => patch({ points: (i === 0 ? [e.target.value.replace(/\D/g, ""), form.points[1]] : [form.points[0], e.target.value.replace(/\D/g, "")]) as [string, string] })} />
                </div>
              ))}
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4" checked={form.walkover} disabled={busy} onChange={(e) => patch({ walkover: e.target.checked })} />
            {t("dr.walkover")}
          </label>
          {needsPick ? (
            <div className="space-y-2">
              <p id="winner" className="text-sm font-medium">{scoring.type === "points" && !form.walkover ? t("dr.tiePick") : t("draws.selectWinner")}</p>
              <div role="radiogroup" aria-labelledby="winner" className="grid gap-2">
                {([["a", match.a], ["b", match.b]] as const).map(([key, entry]) => (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={chosen === key}
                    disabled={busy}
                    onClick={() => { setChosen(key); setTouched(true); }}
                    className={cn(
                      "rounded-lg border px-4 py-3 text-left text-sm outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      chosen === key ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted/60",
                    )}
                  >
                    {entry.name}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            check.ok && <p className="rounded-md bg-muted/60 px-3 py-2 text-sm">{t("dr.winnerIs", { name: check.winner === "a" ? match.a.name : match.b.name })}</p>
          )}
          {scoring.type !== "result" && (
            <Field label={t("dr.note")}>
              <Input value={form.note} maxLength={100} disabled={busy} placeholder={scoring.type === "sets" ? t("dr.noteSets") : t("dr.noteTie")} onChange={(e) => patch({ note: e.target.value })} />
            </Field>
          )}
          {!check.ok && (touched || typed) && <p role="status" className="text-sm text-status-warn">{t(`dr.err.${check.error}`, { n: bestOf, need: Math.ceil(bestOf / 2) })}</p>}
          {removed > 0 && (
            <p role="alert" className="rounded-md border border-status-warn/40 bg-status-warn/10 p-3 text-sm">
              {t("draws.willRemove", { count: removed })}
            </p>
          )}
          {recorded && (
            <Field label={t("draws.changeReason")} required={changingWinner}>
              <Input value={reason} maxLength={500} disabled={busy} onChange={(e) => setReason(e.target.value)} />
            </Field>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy || !check.ok || !winner || unchanged || (changingWinner && !reason.trim())}>
              {busy ? t("common.saving") : t("draws.record")}
            </Button>
            {recorded && (
              <Button type="button" variant="ghost" disabled={busy || !reason.trim()} onClick={() => void send("")}>
                {t("draws.removeResult")}
              </Button>
            )}
          </div>
          {recorded && !reason.trim() && <p className="text-xs text-muted-foreground">{t("draws.changeNeedsReason")}</p>}
        </form>
      </SheetContent>
    </Sheet>
  );
}

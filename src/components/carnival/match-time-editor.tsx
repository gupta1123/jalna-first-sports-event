"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { carnivalAction, CarnivalError, errorMessage } from "@/lib/carnival/api";
import type { DrawMatch } from "@/lib/carnival/draws";
import { fromIst, istParts } from "@/lib/carnival/ist";
import { useEventsT } from "./i18n";

/** Date, time and court of one match, edited in place on its card. Save shows up only after a change. */
export function TimeEditor({
  match,
  event,
  requireReason,
  minDate,
  maxDate,
  refresh,
}: {
  match: DrawMatch;
  event: string;
  /** The draw is public, so a change needs a reason. Asked for only once a time has been changed. */
  requireReason: boolean;
  minDate: string;
  maxDate: string;
  refresh: () => Promise<void>;
}) {
  const { t } = useEventsT();
  const initial = istParts(match.scheduledAt);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [court, setCourt] = useState(match.court);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmNeeded, setConfirmNeeded] = useState(false);
  const dirty = date !== initial.date || time !== initial.time || court !== match.court;
  const iso = fromIst(date, time);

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
        ...(why.trim() ? { reason: why.trim() } : {}),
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
    <div className="space-y-1.5 border-b px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
      <div className="grid grid-cols-[1fr_auto_2.75rem] gap-1">
        <Input aria-label={t("dm.date")} className="h-7 px-1.5 text-xs" type="date" value={date} min={minDate} max={maxDate} onChange={(e) => setDate(e.target.value)} />
        <Input aria-label={t("dm.time")} className="h-7 w-[5.5rem] px-1.5 text-xs" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} />
        <Input aria-label={t("dm.area")} title={t("dm.area")} className="h-7 px-1.5 text-xs" type="number" min={1} max={16} value={court} onChange={(e) => setCourt(e.target.value)} />
      </div>
      {dirty && requireReason && (
        <Input aria-label={t("draws.changeWhy")} placeholder={t("draws.changeWhy")} className="h-7 px-1.5 text-xs" value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} />
      )}
      {(dirty || message) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {message && (
            <p role="alert" className="w-full text-xs text-destructive">
              {message}
            </p>
          )}
          {confirmNeeded ? (
            <Button size="sm" variant="destructive" className="h-7 px-2 text-xs" disabled={busy || !iso} onClick={() => void save(true)}>
              {t("dm.saveAnyway")}
            </Button>
          ) : (
            <Button size="sm" className="h-7 px-2 text-xs" disabled={busy || !dirty || !iso || !court || (requireReason && !why.trim())} onClick={() => void save(false)}>
              {busy ? t("common.saving") : t("dm.save")}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={busy}
            onClick={() => {
              setDate(initial.date);
              setTime(initial.time);
              setCourt(match.court);
              setWhy("");
              setMessage("");
              setConfirmNeeded(false);
            }}
          >
            {t("common.cancel")}
          </Button>
        </div>
      )}
    </div>
  );
}

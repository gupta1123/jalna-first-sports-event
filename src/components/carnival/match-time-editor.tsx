"use client";

import Link from "next/link";
import { useState, type ReactElement } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Clock, Minus, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { carnivalAction, CarnivalError, errorMessage } from "@/lib/carnival/api";
import type { DrawMatch } from "@/lib/carnival/draws";
import { fromIst, istParts } from "@/lib/carnival/ist";
import { cn } from "@/lib/utils";
import { DatePicker, TimeSelect } from "./date-picker";
import { useEventsT } from "./i18n";

const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));
const FIVES = Array.from({ length: 12 }, (_, i) => pad(i * 5));

/** The event's days, when there are few enough to offer as buttons. */
function eventDays(from: string, to: string): string[] {
  const start = Date.parse(from.slice(0, 10));
  const end = Date.parse(to.slice(0, 10));
  const count = Math.round((end - start) / 86_400_000) + 1;
  return count >= 1 && count <= 8 ? Array.from({ length: count }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10)) : [];
}

/** Day, time and playing area of one match, changed in a panel that opens from its time line. */
export function TimeEditor({
  match,
  label,
  areaName,
  event,
  requireReason,
  minDate,
  maxDate,
  refresh,
  trigger,
  drawHref,
}: {
  match: DrawMatch;
  /** The time line shown on the card. */
  label: string;
  /** "Table", "Court", "Board" or "Ground", as the sport calls it. */
  areaName: string;
  event: string;
  /** The draw is public, so a change needs a reason. Asked for only once a time has been changed. */
  requireReason: boolean;
  minDate: string;
  maxDate: string;
  refresh: () => Promise<void>;
  /** What opens the panel, when it is not the plain time line. */
  trigger?: ReactElement;
  /** Shown as a way to the match's draw, from places other than the draw itself. */
  drawHref?: string;
}) {
  const { t, locale } = useEventsT();
  const initial = istParts(match.scheduledAt);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [court, setCourt] = useState(match.court);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmNeeded, setConfirmNeeded] = useState(false);
  const dirty = date !== initial.date || time !== initial.time || court !== match.court;
  const iso = fromIst(date, time);
  const [hour = "", minute = ""] = time.split(":");
  const minutes = minute && !FIVES.includes(minute) ? [...FIVES, minute].sort() : FIVES;
  const days = eventDays(minDate, maxDate);
  const area = Number(court) || 0;
  const labelId = `when-${match.round}-${match.match}`;

  const reset = () => {
    setDate(initial.date);
    setTime(initial.time);
    setCourt(match.court);
    setWhy("");
    setMessage("");
    setConfirmNeeded(false);
    setOpen(false);
  };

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
      setOpen(false);
    } catch (err) {
      setMessage(errorMessage(err));
      setConfirmNeeded(err instanceof CarnivalError && err.status === 409);
    } finally {
      setBusy(false);
    }
  };

  const heading = "mb-1 text-xs text-muted-foreground";
  const chip = "rounded-md border px-2 py-1 text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

  return (
    // Modal, so nothing else (such as "Done") can be pressed while a change is waiting to be saved.
    <Popover.Root modal open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        {trigger ?? (
          <button type="button" className="flex w-full items-center gap-1.5 border-b bg-muted/40 px-3 py-1.5 text-left text-xs outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <Clock aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <Pencil aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
          </button>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          collisionPadding={8}
          // With a change made, only Save or Cancel (or Escape) closes the panel.
          onInteractOutside={(e) => dirty && e.preventDefault()}
          className="z-50 w-[17.5rem] space-y-3 rounded-lg border border-foreground/25 bg-popover p-3 text-popover-foreground shadow-xl"
        >
          {drawHref && <p className="truncate text-sm font-medium">{label}</p>}
          <div>
            <p id={labelId} className={heading}>{t("dm.date")}</p>
            {days.length ? (
              <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-1">
                {days.map((day) => (
                  <button key={day} type="button" autoFocus={day === date} aria-pressed={day === date} onClick={() => setDate(day)} className={cn(chip, day === date ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
                    {new Intl.DateTimeFormat(locale, { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(Date.parse(day))}
                  </button>
                ))}
              </div>
            ) : (
              <DatePicker value={date} onChange={setDate} labelledBy={labelId} className="h-8" />
            )}
          </div>
          <div className="flex items-end gap-3">
            <div className="min-w-0 flex-1">
              <p className={heading}>{t("dm.time")}</p>
              <div className="flex items-center gap-1">
                <TimeSelect label={t("picker.hour")} value={hour} options={HOURS} onChange={(next) => setTime(`${next}:${minute || "00"}`)} />
                <span aria-hidden="true">:</span>
                <TimeSelect label={t("picker.minute")} value={minute} options={minutes} onChange={(next) => setTime(`${hour || "09"}:${next}`)} />
              </div>
            </div>
            <div>
              <p className={heading}>{areaName}</p>
              <div className="flex h-8 items-center rounded-md border">
                <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`${areaName} −`} disabled={area <= 1} onClick={() => setCourt(String(area - 1))}>
                  <Minus className="size-3.5" />
                </Button>
                <span aria-live="polite" className="w-6 text-center text-sm font-semibold tabular-nums">{area || "–"}</span>
                <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`${areaName} +`} disabled={area >= 16} onClick={() => setCourt(String(area + 1))}>
                  <Plus className="size-3.5" />
                </Button>
              </div>
            </div>
          </div>
          {dirty && requireReason && (
            <Input aria-label={t("draws.changeWhy")} placeholder={t("draws.changeWhy")} className="h-8 text-sm" value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} />
          )}
          {message && <p role="alert" className="text-xs text-destructive">{message}</p>}
          <div className="flex items-center justify-end gap-1.5">
            {drawHref && (
              <Link href={drawHref} className="mr-auto text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
                {t("sched.openDraw")}
              </Link>
            )}
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={reset}>{t("common.cancel")}</Button>
            {confirmNeeded ? (
              <Button type="button" size="sm" variant="destructive" disabled={busy || !iso} onClick={() => void save(true)}>{t("dm.saveAnyway")}</Button>
            ) : (
              <Button type="button" size="sm" disabled={busy || !dirty || !iso || !court || (requireReason && !why.trim())} onClick={() => void save(false)}>
                {busy ? t("common.saving") : t("dm.save")}
              </Button>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

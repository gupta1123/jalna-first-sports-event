"use client";

import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useEventsT } from "./i18n";

const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad(i));

/** Calendar days are plain "YYYY-MM-DD" text. UTC does the arithmetic, so no time zone can shift a day. */
const dayText = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(Date.now());

export function TimeSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" aria-label={label} className="flex-1 tabular-nums">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-56">
        {options.map((option) => (
          <SelectItem key={option} value={option} className="tabular-nums">
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * A date field, with a time when `withTime` is set, drawn in the app's own colours. The browser's own picker
 * cannot be styled and was hard to tell apart from the panel behind it.
 * `value` is "YYYY-MM-DD", or "YYYY-MM-DDTHH:mm" with a time, as the native fields used.
 */
export function DatePicker({ value, onChange, withTime = false, labelledBy, className }: {
  value: string;
  onChange: (value: string) => void;
  withTime?: boolean;
  labelledBy: string;
  className?: string;
}) {
  const { t, locale } = useEventsT();
  const [open, setOpen] = useState(false);
  const [day = "", time = ""] = value.split("T");
  const [hour, minute] = (time || "00:00").split(":");
  const [view, setView] = useState({ year: 0, month: 0 });

  const toggle = (next: boolean) => {
    // Always open on the month of the chosen day.
    if (next) {
      const [year, month] = (day || todayInIndia()).split("-").map(Number);
      setView({ year, month: month - 1 });
    }
    setOpen(next);
  };
  const pick = (nextDay: string, nextHour = hour, nextMinute = minute) => {
    onChange(withTime ? `${nextDay}T${nextHour}:${nextMinute}` : nextDay);
  };
  const move = (by: number) => {
    const next = new Date(Date.UTC(view.year, view.month + by, 1));
    setView({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  };

  const format = (options: Intl.DateTimeFormatOptions, at: number) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options }).format(at);
  const shown = day ? format({ day: "numeric", month: "short", year: "numeric" }, Date.parse(day)) : t("picker.choose");
  // Weeks start on Monday; 1 January 2024 was one.
  const weekdays = Array.from({ length: 7 }, (_, i) => format({ weekday: "narrow" }, Date.UTC(2024, 0, 1 + i)));
  const blanks = (new Date(Date.UTC(view.year, view.month, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  const today = todayInIndia();

  return (
    <Popover.Root open={open} onOpenChange={toggle}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-labelledby={labelledBy}
          aria-describedby={`${labelledBy}-value`}
          className={cn(
            "border-input dark:bg-input/30 flex h-9 w-full items-center justify-between gap-2 rounded-md border bg-transparent px-3 text-left text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
            className,
          )}
        >
          <span id={`${labelledBy}-value`} className="truncate tabular-nums">
            {shown}
            {withTime && day && `, ${hour}:${minute}`}
          </span>
          <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={4} collisionPadding={8} className="z-50 w-64 space-y-2 rounded-lg border border-foreground/25 bg-popover p-3 text-popover-foreground shadow-xl">
          <div className="flex items-center justify-between">
            <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={t("picker.prevMonth")} onClick={() => move(-1)}>
              <ChevronLeft className="size-4" />
            </Button>
            <p aria-live="polite" className="text-sm font-medium">{format({ month: "long", year: "numeric" }, Date.UTC(view.year, view.month, 1))}</p>
            <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={t("picker.nextMonth")} onClick={() => move(1)}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-sm">
            {weekdays.map((name, i) => (
              <span key={i} aria-hidden="true" className="py-1 text-xs text-muted-foreground">{name}</span>
            ))}
            {Array.from({ length: blanks }, (_, i) => <span key={`blank-${i}`} />)}
            {Array.from({ length }, (_, i) => {
              const date = dayText(view.year, view.month, i + 1);
              const selected = date === day;
              return (
                <button
                  key={date}
                  type="button"
                  aria-label={format({ day: "numeric", month: "long", year: "numeric" }, Date.parse(date))}
                  aria-pressed={selected}
                  onClick={() => {
                    pick(date);
                    // With a time still to set, the panel stays open.
                    if (!withTime) setOpen(false);
                  }}
                  className={cn(
                    "h-8 rounded-md tabular-nums outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    selected ? "bg-primary font-medium text-primary-foreground" : "hover:bg-accent hover:text-accent-foreground",
                    date === today && !selected && "border border-primary",
                  )}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          {withTime && (
            <div className="flex items-center gap-1.5 border-t pt-2">
              <TimeSelect label={t("picker.hour")} value={hour} options={HOURS} onChange={(next) => pick(day || today, next, minute)} />
              <span aria-hidden="true">:</span>
              <TimeSelect label={t("picker.minute")} value={minute} options={MINUTES} onChange={(next) => pick(day || today, hour, next)} />
              <Button type="button" size="sm" onClick={() => setOpen(false)}>{t("picker.done")}</Button>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

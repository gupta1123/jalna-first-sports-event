"use client";

import { useState, type MouseEvent } from "react";
import { CheckCircle2, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { errorMessage, saveEventSchedule, setEventStage } from "@/lib/carnival/api";
import { EVENT_STAGES, type EventSchedule, type EventStageName } from "@/lib/carnival/types";
import { fromIstInput, toIstInput } from "@/lib/carnival/ist";
import { cn } from "@/lib/utils";
import { useCarnivalAdmin } from "./admin-context";
import { useEventsT } from "./i18n";

type Choice = EventStageName | "auto";

/** Open the calendar from anywhere in the field, not only from its small icon. */
const openPicker = (event: MouseEvent<HTMLInputElement>) => {
  try {
    event.currentTarget.showPicker?.();
  } catch {
    // Not every browser allows it; typing and the icon still work.
  }
};

/** A schedule value as its field shows it, so the same moment written two ways is not a change. */
const shown = (schedule: EventSchedule, key: keyof EventSchedule) =>
  key === "registrationOpensAt" || key === "registrationClosesAt"
    ? toIstInput(schedule[key])
    : String(schedule[key]);

/**
 * One line that says how the stage is being decided. Changing it happens in a side panel, where a choice is
 * only applied after pressing a button that names it, because it changes the live app for everyone.
 */
export function EventStageBar() {
  const { workspace, refresh } = useCarnivalAdmin();
  const { t, date } = useEventsT();
  const details = workspace.eventStage;
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [choice, setChoice] = useState<Choice>("auto");
  const [draft, setDraft] = useState<EventSchedule | null>(null);
  const [saved, setSaved] = useState(false);

  if (!details) return null;
  const current: Choice = details.forced ? details.stage : "auto";
  const schedule = draft ?? details.schedule;
  const change = (patch: Partial<EventSchedule>) => {
    setSaved(false);
    setDraft({ ...schedule, ...patch });
  };
  const isChanged = (key: keyof EventSchedule) =>
    !!draft && shown(draft, key) !== shown(details.schedule, key);
  const unsaved = !!draft && (Object.keys(draft) as Array<keyof EventSchedule>).some(isChanged);
  /** Extra props for a date field: opens its calendar on click and marks an unsaved value. */
  const dateField = (key: keyof EventSchedule) => ({
    onClick: openPicker,
    className: cn("cursor-pointer", isChanged(key) && "border-status-warn"),
  });

  const run = async (task: () => Promise<unknown>, done: string, after: () => void) => {
    setSaving(true);
    try {
      await task();
      await refresh();
      after();
      toast.success(done);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border px-4 py-2.5",
          details.forced && "border-status-warn/40 bg-status-warn/10",
        )}
      >
        <p className="text-sm">
          {details.forced
            ? t("stages.barForced", {
                stage: t(`stage.${details.stage}`),
                auto: t(`stage.${details.automaticStage}`),
              })
            : t("stages.barAuto")}
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setChoice(current);
            setDraft(null);
            setSaved(false);
            setOpen(true);
          }}
        >
          <Settings2 className="size-4" />
          {t("stages.change")}
        </Button>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle>{t("stages.dialogTitle")}</SheetTitle>
            <SheetDescription>{t("stages.warning")}</SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">

          <div role="radiogroup" aria-label={t("stages.title")} className="grid gap-1">
            {(["auto", ...EVENT_STAGES] as Choice[]).map((option) => {
              const selected = choice === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={saving}
                  onClick={() => setChoice(option)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-left text-sm outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    selected ? "border-primary bg-primary/5" : "border-transparent hover:bg-muted/60",
                  )}
                >
                  <span className="flex items-center justify-between gap-2 font-medium">
                    {option === "auto" ? t("stages.auto") : t(`stage.${option}`)}
                    {option === current && (
                      <span className="text-xs font-normal text-muted-foreground">{t("stages.currentTag")}</span>
                    )}
                  </span>
                  {selected && (
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {option === "auto"
                        ? t("stages.autoDesc", { stage: t(`stage.${details.automaticStage}`) })
                        : t(`stage.desc.${option}`)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <Button
            disabled={saving || choice === current}
            onClick={() => void run(() => setEventStage(choice), t("stages.updated"), () => setOpen(false))}
          >
            {choice === "auto" ? t("stages.applyAuto") : t("stages.apply", { stage: t(`stage.${choice}`) })}
          </Button>

          <div className="space-y-3 border-t pt-4">
            <p className="text-sm font-medium">{t("stages.datesTitle")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="text-muted-foreground">{t("stages.opens")}</span>
                <Input
                  type="datetime-local"
                  {...dateField("registrationOpensAt")}
                  value={toIstInput(schedule.registrationOpensAt)}
                  onChange={(e) => change({ registrationOpensAt: fromIstInput(e.target.value) })}
                />
              </label>
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="text-muted-foreground">{t("stages.closes")}</span>
                <Input
                  type="datetime-local"
                  {...dateField("registrationClosesAt")}
                  value={toIstInput(schedule.registrationClosesAt)}
                  onChange={(e) => change({ registrationClosesAt: fromIstInput(e.target.value) })}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">{t("stages.eventStart")}</span>
                <Input type="date" {...dateField("eventStartDate")} value={schedule.eventStartDate} onChange={(e) => change({ eventStartDate: e.target.value })} />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">{t("stages.eventEnd")}</span>
                <Input type="date" {...dateField("eventEndDate")} value={schedule.eventEndDate} onChange={(e) => change({ eventEndDate: e.target.value })} />
              </label>
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="text-muted-foreground">{t("stages.archiveAfter")}</span>
                <Input
                  type="number"
                  min={0}
                  max={3650}
                  step={1}
                  className={cn("sm:max-w-40", isChanged("archiveAfterDays") && "border-status-warn")}
                  value={Number.isFinite(schedule.archiveAfterDays) ? schedule.archiveAfterDays : ""}
                  onChange={(e) => change({ archiveAfterDays: e.target.value === "" ? Number.NaN : Number(e.target.value) })}
                />
                <span className="block text-xs text-muted-foreground">
                  {t("stages.archiveOn", { date: date(details.archiveAt) })}
                </span>
              </label>
            </div>
          </div>
          </div>
          {/* Stays in view, so it is clear whether a picked date still has to be saved. */}
          <SheetFooter className="gap-2 border-t px-5 py-4">
            <p
              role="status"
              className={cn(
                "flex items-center gap-1.5 text-sm",
                unsaved ? "font-medium text-status-warn" : "text-muted-foreground",
              )}
            >
              {saved && !unsaved && <CheckCircle2 className="size-4" />}
              {t(unsaved ? "stages.datesUnsaved" : saved ? "stages.datesSaved" : "stages.datesNoChange")}
            </p>
            <div className="flex gap-2">
              <Button
                className="flex-1"
                disabled={saving || !unsaved}
                onClick={() =>
                  void run(() => saveEventSchedule(schedule), t("stages.datesSaved"), () => {
                    setDraft(null);
                    setSaved(true);
                  })
                }
              >
                {t(saving ? "common.saving" : "stages.saveDates")}
              </Button>
              {unsaved && (
                <Button variant="outline" disabled={saving} onClick={() => setDraft(null)}>
                  {t("stages.undoDates")}
                </Button>
              )}
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}

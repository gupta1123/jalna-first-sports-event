"use client";

import { useState } from "react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errorMessage, saveEventSchedule, setEventStage } from "@/lib/carnival/api";
import { EVENT_STAGES, type EventSchedule, type EventStageName } from "@/lib/carnival/types";
import { fromIstInput, toIstInput } from "@/lib/carnival/ist";
import { cn } from "@/lib/utils";
import { useCarnivalAdmin } from "./admin-context";
import { DatePicker } from "./date-picker";
import { useEventsT } from "./i18n";

type Choice = EventStageName | "auto";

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
          "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-3",
          details.forced && "rounded-lg border border-status-warn/40 bg-status-warn/10 px-4 py-2.5",
        )}
      >
        <p className={cn("text-sm", !details.forced && "text-muted-foreground")}>
          {details.forced
            ? t("stages.barForced", {
                stage: t(`stage.${details.stage}`),
                auto: t(`stage.${details.automaticStage}`),
              })
            : t("stages.barAuto")}
        </p>
        <Button
          size="sm"
          variant="ghost"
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

          <div className="space-y-2">
            <p id="stage-choice-label" className="text-sm font-medium">{t("stages.title")}</p>
            <Select value={choice} onValueChange={(value) => setChoice(value as Choice)} disabled={saving}>
              <SelectTrigger aria-labelledby="stage-choice-label" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["auto", ...EVENT_STAGES] as Choice[]).map((option) => (
                  <SelectItem key={option} value={option}>
                    {option === "auto" ? t("stages.auto") : t(`stage.${option}`)}
                    {option === current && (
                      <span className="text-xs text-muted-foreground">{t("stages.currentTag")}</span>
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {choice === "auto"
                ? t("stages.autoDesc", { stage: t(`stage.${details.automaticStage}`) })
                : t(`stage.desc.${choice}`)}
            </p>
            {/* Only offered once a different stage is picked, so there is no dead button. */}
            {choice !== current && (
              <Button
                className="w-full"
                disabled={saving}
                onClick={() => void run(() => setEventStage(choice), t("stages.updated"), () => setOpen(false))}
              >
                {choice === "auto" ? t("stages.applyAuto") : t("stages.apply", { stage: t(`stage.${choice}`) })}
              </Button>
            )}
          </div>

          <div className="space-y-3 border-t pt-4">
            <p className="text-sm font-medium">{t("stages.datesTitle")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 text-sm">
                <span id="stage-registrationOpensAt" className="text-muted-foreground">{t("stages.opens")}</span>
                <DatePicker withTime
                  labelledBy="stage-registrationOpensAt"
                  className={cn(isChanged("registrationOpensAt") && "border-status-warn")}
                  value={toIstInput(schedule.registrationOpensAt)}
                  onChange={(value) => change({ registrationOpensAt: fromIstInput(value) })}
                />
              </div>
              <div className="space-y-1 text-sm">
                <span id="stage-registrationClosesAt" className="text-muted-foreground">{t("stages.closes")}</span>
                <DatePicker withTime
                  labelledBy="stage-registrationClosesAt"
                  className={cn(isChanged("registrationClosesAt") && "border-status-warn")}
                  value={toIstInput(schedule.registrationClosesAt)}
                  onChange={(value) => change({ registrationClosesAt: fromIstInput(value) })}
                />
              </div>
              <div className="space-y-1 text-sm">
                <span id="stage-eventStartDate" className="text-muted-foreground">{t("stages.eventStart")}</span>
                <DatePicker
                  labelledBy="stage-eventStartDate"
                  className={cn(isChanged("eventStartDate") && "border-status-warn")}
                  value={schedule.eventStartDate}
                  onChange={(value) => change({ eventStartDate: value })}
                />
              </div>
              <div className="space-y-1 text-sm">
                <span id="stage-eventEndDate" className="text-muted-foreground">{t("stages.eventEnd")}</span>
                <DatePicker
                  labelledBy="stage-eventEndDate"
                  className={cn(isChanged("eventEndDate") && "border-status-warn")}
                  value={schedule.eventEndDate}
                  onChange={(value) => change({ eventEndDate: value })}
                />
              </div>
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
          {(unsaved || saved) && (
          <SheetFooter className="gap-2 border-t px-5 py-4">
            <p
              role="status"
              className={cn(
                "flex items-center gap-1.5 text-sm",
                unsaved ? "font-medium text-status-warn" : "text-muted-foreground",
              )}
            >
              {saved && !unsaved && <CheckCircle2 className="size-4" />}
              {t(unsaved ? "stages.datesUnsaved" : "stages.datesSaved")}
            </p>
            {unsaved && (
            <div className="flex gap-2">
              <Button
                className="flex-1"
                disabled={saving}
                onClick={() =>
                  void run(() => saveEventSchedule(schedule), t("stages.datesSaved"), () => {
                    setDraft(null);
                    setSaved(true);
                  })
                }
              >
                {t(saving ? "common.saving" : "stages.saveDates")}
              </Button>
              <Button variant="outline" disabled={saving} onClick={() => setDraft(null)}>
                {t("stages.undoDates")}
              </Button>
            </div>
            )}
          </SheetFooter>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

"use client";

import type { PublicCarnival } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { countdownParts, eventMilestones, eventPhase, stageCountdown, useNow, type Phase } from "./event-insights";
import { useEventsT } from "./i18n";
import { RefreshWorkspaceButton } from "./admin-context";
import css from "./event-pass.module.css";

const DOT: Record<Phase, string> = {
  open: "bg-status-ok",
  live: "bg-destructive",
  upcoming: "bg-status-info",
  closed: "bg-status-warn",
  concluded: "bg-muted-foreground",
};

/** Where each countdown starts from, so the track can show how far along it is. */
const FROM: Record<string, string> = { closes: "opens", start: "closes", end: "start" };

/** Stage, countdown and event dates as a match ticket. It lives in the sidebar so no page needs a header of its own. */
export function EventSidebarCard({ event, onRefresh }: { event: PublicCarnival["event"]; onRefresh: () => Promise<void> }) {
  const now = useNow();
  const { t, date, locale } = useEventsT();
  const { phase, next: dateNext } = eventPhase(event, now);
  // With a backend stage, the countdown follows the stage; without one, the dates decide.
  const next = event.stage ? stageCountdown(event, now) : dateNext;
  const left = next ? countdownParts(next.at - now) : null;
  const milestones = eventMilestones(event);
  const from = next && milestones.find((item) => item.key === FROM[next.key])?.at;
  const passed = next && from && from < next.at ? Math.min(1, Math.max(0, (now - from) / (next.at - from))) : null;

  const { start, end } = event.dates ?? {};
  const range = start && end
    ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })
        .formatRange(new Date(start), new Date(end))
    : `${date(start)} – ${date(end)}`;

  return (
    <section className={cn(css.pass, "group-data-[collapsible=icon]:hidden")}>
      <div className={css.face}>
        <svg aria-hidden="true" viewBox="0 0 160 88" className={css.court}>
          {[0, 10, 20, 30].map((lane) => (
            <rect key={lane} x={2 + lane} y={2 + lane} width={156 - lane * 2} height={84 - lane * 2} rx={42 - lane} />
          ))}
        </svg>
        <div className="relative flex items-center justify-between gap-1">
          <span className={css.stage}>
            <span className={cn(css.live, DOT[phase])} />
            <span className="truncate">{event.stage ? t(`stage.${event.stage}`) : t(`phase.${phase}`)}</span>
          </span>
          <span className="-mr-1.5 [&_button]:size-7 [&_button:hover]:bg-current/15 [&_button:hover]:text-inherit">
            <RefreshWorkspaceButton onRefresh={onRefresh} />
          </span>
        </div>
        {next && left && (
          <div className="relative mt-1" role="timer" aria-label={`${t(`countdown.${next.key}`)} ${t("hero.timer", left)}`}>
            <p className="text-[11px] opacity-80">{t(`countdown.${next.key}`)}</p>
            <div className={css.digits} aria-hidden="true">
              {([["days", left.days], ["hours", left.hours], ["minutes", left.minutes]] as const).map(([unit, value]) => (
                <span key={unit} className={css.digit}>
                  <b>{String(value).padStart(2, "0")}</b>
                  <span>{t(`unit.${unit}`)}</span>
                </span>
              ))}
            </div>
            {passed !== null && (
              <div className={css.track} aria-hidden="true">
                <span className={css.run} style={{ width: `${passed * 100}%` }} />
              </div>
            )}
          </div>
        )}
      </div>
      <div className={css.tear} />
      <div className={css.stub}>
        <p className="text-[10px] text-muted-foreground">{t("hero.eventDates")}</p>
        <p className="text-xs font-semibold">{range}</p>
      </div>
    </section>
  );
}

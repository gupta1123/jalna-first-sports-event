"use client";

import Link from "next/link";
import { AlertTriangle, Check } from "lucide-react";
import type { Mode } from "@/lib/carnival/flow";
import type { PublicCarnival } from "@/lib/carnival/types";
import { eventMilestones } from "./event-insights";
import { useEventsT } from "./i18n";
import styles from "./event-journey.module.css";

const STEPS = ["setup", "entries", "draws", "matches", "results"] as const;
const STEP_OF_MODE: Record<Mode, number> = { empty: 0, open: 1, closed: 2, live: 3, over: 4 };
const DAY = 86_400_000;

/**
 * The five steps of the event and their dates, in one card. The step comes from the stage of the event;
 * how far today has got inside it comes from the dates.
 */
export function EventJourney({ event, mode, incomplete, now }: {
  event: PublicCarnival["event"];
  mode: Mode;
  /** Categories still missing a fee or approved rules. */
  incomplete: number;
  now: number;
}) {
  const { t, locale } = useEventsT();
  const current = STEP_OF_MODE[mode];
  const at = Object.fromEntries(eventMilestones(event).map((item) => [item.key, item.at])) as Partial<Record<"opens" | "closes" | "start" | "end", number>>;
  const { opens, closes, start, end } = at;

  const format = new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
  const range = (from?: number, to?: number) => (from && to ? format.formatRange(from, to) : "");
  const when = [
    incomplete ? t("fl.when.setupPending", { count: incomplete }) : t("fl.when.setupDone"),
    range(opens, closes),
    start ? t("fl.when.by", { date: format.format(start) }) : "",
    range(start, end),
    end ? t("fl.when.after", { date: format.format(end) }) : "",
  ];
  // The stretch of time each step covers. Set-up and results have no end to count towards.
  const spans: Array<[number?, number?]> = [[], [opens, closes], [closes, start], [start, end], []];
  const [from, to] = spans[current];
  const inside = !!from && !!to && now >= from && now <= to;
  // Without dates, or with a stage set by hand, keep the marker inside the step it belongs to.
  const progress = from && to && to > from ? Math.min(1, Math.max(0, (now - from) / (to - from))) : 0.5;
  const days = inside ? Math.floor((to - now) / DAY) : -1;
  const flag = days > 0 ? t("fl.daysLeft", { count: days }) : days === 0 ? t("fl.lastDay") : t("fl.today");

  return (
    <section className={styles.card}>
      <ol className={styles.steps} aria-label={t("fl.journey")}>
        {STEPS.map((key, index) => {
          // A step already passed is only "done" if its work is: set-up can be passed and still unfinished.
          const pending = key === "setup" && incomplete > 0;
          const state = index === current ? "now" : index < current ? "done" : "later";
          const fill = state === "done" ? 100 : state === "now" ? Math.round(progress * 100) : 0;
          return (
            <li key={key} className={styles.step} data-state={state} aria-current={state === "now" ? "step" : undefined} style={{ "--fill": `${fill}%` } as React.CSSProperties}>
              <div className={styles.lane} aria-hidden="true">
                {fill > 0 && <div className={styles.run} />}
                {state === "now" && (
                  <span className={styles.today}>
                    <span className={styles.flag}>{flag}</span>
                  </span>
                )}
              </div>
              <div className={styles.label}>
                <p className={styles.name}>
                  {state === "done" && !pending && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
                  {pending && <AlertTriangle className="size-3.5 shrink-0 text-status-warn" aria-hidden="true" />}
                  {t(`fl.j.${key}`)}
                </p>
                <p className={styles.when}>
                  {pending ? (
                    <Link href="/events/categories" className="underline underline-offset-4 hover:text-foreground">
                      {when[index]}
                    </Link>
                  ) : (
                    when[index]
                  )}
                  {/* In a narrow card the flag is hidden, so the count is written here. */}
                  {state === "now" && <span className={styles.count}>{flag}</span>}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

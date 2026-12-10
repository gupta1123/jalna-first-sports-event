"use client";

import type { CSSProperties } from "react";
import type { PublicCarnival } from "@/lib/carnival/types";
import { useEventsT } from "./i18n";
import { SportArt } from "./home-art";
import styles from "./home-cards.module.css";

/** The event at a glance: its name, place and dates, and every sport with its categories and entries. */
export function EventBanner({ data, entries }: { data: PublicCarnival; entries: Array<{ event: string }> }) {
  const { t, locale, content } = useEventsT();
  const { event, sports } = data;
  const { start, end } = event.dates ?? {};
  // Plain calendar days, so formatting in UTC cannot move them.
  const days = start && end ? new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).formatRange(Date.parse(start), Date.parse(end)) : "";
  const venue = [event.venue?.name, event.venue?.city].filter(Boolean).map((part) => content(part)).join(", ");
  const categories = sports.reduce((sum, sport) => sum + sport.categories.length, 0);

  return (
    <section className={styles.hero}>
      <div className={styles.heroHead}>
        <svg className={styles.curves} viewBox="0 0 400 140" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((lane) => (
            <path key={lane} d={`M0 ${150 - lane * 22}H${250 - lane * 8}a${90 + lane * 22} ${90 + lane * 22} 0 0 0 ${90 + lane * 22} -${90 + lane * 22}V-20`} />
          ))}
        </svg>
        <div>
          <h2 className={styles.title}>{content(event.publicName || event.title)}</h2>
          <p className={styles.meta}>
            {venue && <span>{venue}</span>}
            {days && <span>{days}</span>}
            {event.organizer && <span>{content(event.organizer)}</span>}
          </p>
        </div>
        <div className={styles.totals}>
          <p><strong>{sports.length}</strong>{t("fl.banner.sports")}</p>
          <p><strong>{categories}</strong>{t("fl.banner.categories")}</p>
        </div>
      </div>
      <ul className={styles.sports} style={{ "--count": sports.length, "--half": Math.ceil(sports.length / 2) } as CSSProperties}>
        {sports.map((sport) => {
          const keys = new Set(sport.categories.map((category) => category.event));
          const count = entries.filter((entry) => keys.has(entry.event)).length;
          return (
            <li key={sport.name} className={styles.sport}>
              <SportArt icon={sport.icon} />
              <div className="min-w-0">
                <p className={styles.sportName}>{content(sport.name)}</p>
                <p className={styles.sportCount}>{t("fl.banner.entries", { count })}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

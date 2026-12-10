"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { drawMatches } from "@/lib/carnival/draws";
import { reviewQueue, type CategoryRow } from "@/lib/carnival/flow";
import { organizerHref, reviewQueueHref } from "@/lib/carnival/registration-navigation";
import { cn } from "@/lib/utils";
import { useCarnivalAdmin } from "./admin-context";
import { SportArt } from "./home-art";
import { useEventsT } from "./i18n";
import css from "./draws-open.module.css";

const MATCHES = "/events/draws";

/**
 * The draws page while registration is open: draws already made, with the entries they miss, then every
 * other category and what it is waiting for. The one bold action on the page stays the entry check above.
 */
export function OpenDraws({ rows }: { rows: { sport: string; row: CategoryRow }[] }) {
  const { workspace, publicData } = useCarnivalAdmin();
  const { t, eventLabel } = useEventsT();
  const entries = workspace.registrations;
  const made = rows.filter((item) => item.row.hasDraw);
  const others = rows.filter((item) => !item.row.hasDraw && item.row.action !== "none");

  const name = (sport: string, event: string, note?: React.ReactNode) => {
    const icon = workspace.catalog?.find((item) => item.name === sport)?.icon || publicData.sports.find((item) => item.name === sport)?.icon;
    return (
      <div className="flex min-w-0 items-center gap-2.5">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted [&_svg]:size-5">
          <SportArt icon={icon} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{eventLabel(event)}</p>
          {note}
        </div>
      </div>
    );
  };

  /** Entries that arrived after the draw was made, so are not in it. */
  const missing = (event: string) => {
    const bracket = workspace.brackets.find((item) => item.event === event);
    const drawn = new Set(drawMatches(bracket ?? {}).filter((match) => match.round === 0).flatMap((match) => [match.a.id, match.b.id]));
    return drawn.size ? entries.filter((entry) => entry.event === event && entry.registrationStatus !== "withdrawn" && entry.reviewStatus !== "rejected" && !drawn.has(entry.id)).length : 0;
  };

  const link = (href: string, text: string) => (
    <Button asChild variant="ghost" size="sm" className="text-primary">
      <Link href={href}>{text}</Link>
    </Button>
  );

  const next = (sport: string, row: CategoryRow) => {
    if (row.action === "review") {
      const first = reviewQueue(entries, row.event)[0];
      return first ? link(reviewQueueHref(first, { event: row.event, done: MATCHES }), t("fl.btn.review")) : null;
    }
    if (row.action === "payment") return link(organizerHref("registrations", { drawCategory: row.event, sport, category: row.event }), t("fl.btn.payment"));
    if (row.action === "make") return link(`${MATCHES}?${new URLSearchParams({ category: row.event, manage: "1" })}`, t("fl.btn.make"));
    return <span className="pr-3 text-xs text-muted-foreground">{row.action === "manual" ? t("fl.row.manual") : t("fl.open.needMore", { count: Math.max(1, 2 - row.ready) })}</span>;
  };

  return (
    <>
      {made.length > 0 && (
        <section aria-labelledby="draws-made" className="space-y-2">
          <h2 id="draws-made" className="font-semibold">
            {t("fl.open.made")} <span className="ml-1 text-sm font-normal text-muted-foreground">{made.length}</span>
          </h2>
          <ul className="divide-y overflow-hidden rounded-lg border bg-card">
            {made.map(({ sport, row }) => {
              const left = missing(row.event);
              const state = row.action === "times"
                ? t("fl.row.times")
                : [t(row.published ? "fl.open.public" : "fl.open.private"), row.published || row.played ? t("draws.progress", { played: row.played, total: row.total }) : ""].filter(Boolean).join(" · ");
              return (
                <li key={row.event} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2">
                  <div className="min-w-0 flex-1 basis-56">{name(sport, row.event, <p className="text-xs text-muted-foreground">{state}</p>)}</div>
                  {left > 0 && (
                    <p className="inline-flex items-center gap-1.5 rounded-full border border-status-warn/30 bg-status-warn/10 px-2.5 py-0.5 text-xs font-medium text-status-warn">
                      <AlertTriangle aria-hidden="true" className="size-3.5" />
                      {t("fl.open.notInDraw", { count: left })}
                    </p>
                  )}
                  <Button asChild variant="outline" size="sm" className="ml-auto">
                    <Link href={`${MATCHES}?${new URLSearchParams({ category: row.event })}`}>{t("fl.btn.view")}</Link>
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {others.length > 0 && (
        <section aria-labelledby="draws-categories" className="space-y-2">
          <h2 id="draws-categories" className="font-semibold">
            {t("fl.open.categories")} <span className="ml-1 text-sm font-normal text-muted-foreground">{others.length}</span>
          </h2>
          <div role="table" aria-labelledby="draws-categories" className="divide-y overflow-hidden rounded-lg border bg-card">
            <div role="row" className={cn(css.row, "bg-muted/40 text-xs text-muted-foreground max-sm:sr-only")}>
              <span role="columnheader">{t("fl.open.category")}</span>
              <span role="columnheader" className={css.count}>{t("fl.open.ready")}</span>
              <span role="columnheader" className={css.count}>{t("fl.open.toCheck")}</span>
              <span role="columnheader" className={css.count}>{t("fl.open.unpaid")}</span>
              <span role="columnheader" className="sr-only">{t("fl.open.next")}</span>
            </div>
            {others.map(({ sport, row }) => (
              <div role="row" key={row.event} className={css.row}>
                <div role="cell" className="min-w-0">
                  {name(sport, row.event, (
                    <p className={cn(css.line, "text-xs text-muted-foreground")}>
                      {[[row.ready, "fl.open.ready"], [row.review, "fl.open.toCheck"], [row.unpaid, "fl.open.unpaid"]]
                        .filter(([count]) => Number(count) > 0)
                        .map(([count, key]) => `${t(String(key))} ${count}`)
                        .join(" · ")}
                    </p>
                  ))}
                </div>
                {[row.ready, row.review, row.unpaid].map((count, index) => (
                  <span role="cell" key={index} className={cn(css.count, "text-sm tabular-nums", count === 0 ? "text-muted-foreground/60" : index === 1 ? "font-semibold text-status-warn" : "font-medium")}>
                    {count}
                  </span>
                ))}
                <div role="cell" className="justify-self-end">{next(sport, row)}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

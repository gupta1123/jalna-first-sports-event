"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { playerName } from "@/lib/carnival/model";
import { organizerHref, reviewQueueHref } from "@/lib/carnival/registration-navigation";
import { istDay } from "@/lib/carnival/flow";
import { drawMatches, type DrawMatch } from "@/lib/carnival/draws";
import type { CategoryRule } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { useCarnivalAdmin } from "./admin-context";
import { BracketView } from "./draw-bracket";
import { DrawManager } from "./draw-manager";
import { scoringFor } from "@/lib/carnival/scoring";
import { ResultPanel } from "./draw-result";
import { drawBlocker, drawEntrants, drawReadiness, drawStatus, hasTimetable, playableCount, resultCount, type DrawStatus } from "./draw-state";
import { useEventsT } from "./i18n";
import { Empty, StateBadge } from "./shared";

const STYLES: Record<DrawStatus, string> = {
  published: "border-status-ok/30 bg-status-ok/10 text-status-ok",
  draft: "border-status-info/30 bg-status-info/10 text-status-info",
  ready: "border-primary/40 bg-primary/10 text-foreground",
  review: "border-status-warn/30 bg-status-warn/10 text-status-warn",
  payment: "border-status-warn/30 bg-status-warn/10 text-status-warn",
  waiting: "border-border text-muted-foreground",
  empty: "border-border text-muted-foreground",
  manual: "border-dashed border-border text-muted-foreground",
};

function Tag({ status, small }: { status: DrawStatus; small?: boolean }) {
  const { t } = useEventsT();
  return (
    <span className={cn("shrink-0 rounded-full border font-medium", small ? "px-1.5 text-[11px] leading-5" : "px-2.5 py-0.5 text-xs", STYLES[status])}>
      {t(`draws.status.${status}`)}
    </span>
  );
}

/** Where this category is on the way from entries to results. */
export function Steps({ steps, compact }: { steps: { key: string; state: "done" | "current" | "todo" }[]; compact?: boolean }) {
  const { t } = useEventsT();
  return (
    <ol className={cn("flex flex-wrap items-center gap-y-2", compact ? "text-xs" : "text-sm")} aria-label={t("draws.categoryAria")}>
      {steps.map((step, index) => (
        <li key={step.key} className="flex items-center" aria-current={step.state === "current" ? "step" : undefined}>
          {index > 0 && <span aria-hidden="true" className={cn("h-px bg-border", compact ? "mx-1.5 w-3" : "mx-2 w-5")} />}
          <span
            className={cn(
              "mr-1.5 grid size-5 place-items-center rounded-full border text-[11px] font-medium",
              step.state === "done" && "border-primary bg-primary text-primary-foreground",
              step.state === "current" && "border-primary text-primary",
              step.state === "todo" && "text-muted-foreground",
            )}
          >
            {step.state === "done" ? <Check className="size-3" aria-hidden="true" /> : index + 1}
          </span>
          <span className={cn(step.state === "current" ? "font-medium" : step.state === "todo" && "text-muted-foreground")}>{t(`draws.step.${step.key}`)}</span>
        </li>
      ))}
    </ol>
  );
}

export function AdminDraws({ initialCategory }: { initialCategory: string }) {
  const { workspace, publicData, refresh } = useCarnivalAdmin();
  const { t, date } = useEventsT();
  const categories = publicData.sports.flatMap((sport) => sport.categories);

  const infoFor = (category: CategoryRule) => {
    const bracket = workspace.brackets.find((item) => item.event === category.event);
    const readiness = drawReadiness(workspace.registrations.filter((entry) => entry.event === category.event));
    const manual = category.format === "manual";
    return {
      bracket,
      readiness,
      manual,
      status: drawStatus({
        manual,
        hasDraw: Boolean(bracket),
        published: bracket?.published === true,
        readiness,
        entryCount: workspace.registrations.filter((entry) => entry.event === category.event && entry.registrationStatus !== "withdrawn").length,
      }),
    };
  };

  // The Matches page links here with a category; with none, open the first.
  const event = categories.some((c) => c.event === initialCategory) ? initialCategory : (categories[0]?.event ?? "");
  const [selected, setSelected] = useState<DrawMatch | null>(null);

  const category = categories.find((c) => c.event === event);
  if (!category) return <Empty title={t("draws.noCategories")} />;
  const { bracket, readiness, manual, status } = infoFor(category);
  const sportName = event.split("|")[0];
  const areas = workspace.catalog?.find((s) => s.name === sportName)?.defaults?.playingAreas ?? 1;
  const names = Object.fromEntries(
    workspace.registrations.map((entry) => [entry.id, entry.name || entry.athletes.map(playerName).join(" & ") || entry.id]),
  );
  const matches = bracket ? drawMatches(bracket, names) : [];
  const timed = hasTimetable(matches);
  const played = resultCount(matches);
  const published = bracket?.published === true;
  const blocker = drawBlocker(readiness);

  let hints: string[];
  if (!bracket) {
    hints = manual
      ? [t("draws.manual")]
      : blocker
        ? [
            ...(readiness.review > 0 ? [t("draws.blocked.review", { count: readiness.review })] : []),
            ...(readiness.unpaid > 0 ? [t("draws.blocked.payment", { count: readiness.unpaid })] : []),
            ...(readiness.review === 0 && readiness.unpaid === 0 ? [t(`draws.blocked.${blocker}`, { count: readiness.eligible })] : []),
          ]
        : [
            t("draws.ready", { count: readiness.eligible }),
            ...(readiness.review + readiness.unpaid > 0 ? [t("draws.leftOut", { count: readiness.review + readiness.unpaid })] : []),
          ];
  } else if (!timed) hints = [t("draws.next.schedule")];
  else if (!published) hints = [t("draws.next.publish")];
  else hints = [t("draws.next.results")];
  const entrants = drawEntrants(workspace.registrations.filter((entry) => entry.event === event)).map((entry) => ({
    id: entry.id,
    name: names[entry.id] ?? entry.id,
  }));
  const categoryEntries = workspace.registrations.filter((entry) => entry.event === event && entry.registrationStatus !== "withdrawn" && entry.reviewStatus !== "rejected");
  const entrantIds = new Set(entrants.map((entry) => entry.id));
  // Entries are still coming in, so a draw made now misses late joiners.
  const stage = publicData.event.stage;
  const registrationOpen = stage === "registration_open" || stage === "registration_not_started";
  // Results can only be entered once a match day has arrived or the event is running.
  const today = istDay(Date.now());
  const canScore =
    stage === "event_running" ||
    stage === "event_over" ||
    matches.some((m) => m.scheduledAt && !Number.isNaN(Date.parse(m.scheduledAt)) && istDay(Date.parse(m.scheduledAt)) <= today);
  const needsEntries = !bracket && !manual && (blocker === "review" || blocker === "payment");

  return (
    <div className="space-y-4">
      <div className="min-w-0 space-y-4">
        {!manual && (
          <DrawManager
            event={event}
            bracket={bracket}
            matches={matches}
            entrants={entrants}
            hints={hints}
            blocked={Boolean(blocker)}
            manual={manual}
            published={published}
            timed={timed}
            played={played}
            areas={Number(areas) || 1}
            dayStart={workspace.tournament?.dayStart ?? "07:30"}
            dayEnd={workspace.tournament?.dayEnd ?? "18:00"}
            minDate={publicData.event.dates?.start ?? ""}
            maxDate={publicData.event.dates?.end ?? ""}
            registrationOpen={registrationOpen}
            status={
              <div className="flex flex-wrap items-center gap-2">
                <Tag status={status} />
                <span className="text-sm text-muted-foreground">
                  {bracket ? `${t("draws.inDraw", { count: matches.filter((m) => m.round === 0).flatMap((m) => [m.a, m.b]).filter((e) => e.id).length })} · ${t("draws.progress", { played, total: playableCount(matches) })}` : t("draws.counts", { ...readiness })}
                </span>
              </div>
            }
            extraAction={
              needsEntries ? (
                <Button asChild variant="outline">
                  <Link href={organizerHref("registrations", { drawCategory: event, sport: sportName, category: event, show: blocker === "review" ? "review" : "" })}>
                    {t(blocker === "review" ? "draws.reviewEntries" : "draws.seeEntries")}
                  </Link>
                </Button>
              ) : undefined
            }
            closesOn={date(publicData.event.registration?.closesAt)}
            refresh={refresh}
          >
            {(edit) => bracket && <BracketView bracket={bracket} names={names} edit={edit} onSelect={canScore ? setSelected : undefined} showHelp={canScore && !edit} />}
          </DrawManager>
        )}
        {manual && <p className="text-sm text-muted-foreground">{t("draws.manual")}</p>}
        {manual && bracket && <BracketView bracket={bracket} names={names} onSelect={canScore ? setSelected : undefined} showHelp={canScore} />}
        {bracket && published && !canScore && <p className="text-sm text-muted-foreground">{t("fl.draw.noScoreYet")}</p>}

        {!bracket && !manual && (
          <section className="space-y-2" aria-labelledby="draw-entries">
            <h3 id="draw-entries" className="text-sm font-semibold">{t("draws.entries.title")}</h3>
            {categoryEntries.length === 0 ? (
              <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{t("draws.entries.empty")}</p>
            ) : (
              <ul className="divide-y rounded-xl border">
                {categoryEntries.map((entry) => {
                  const inDraw = entrantIds.has(entry.id);
                  const done = entry.reviewStatus === "approved" && (entry.fee === 0 || entry.paymentStatus === "paid");
                  return (
                    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{names[entry.id] ?? entry.id}</p>
                        <p className="text-xs text-muted-foreground">{inDraw ? t("draws.entries.in") : entry.reviewStatus === "approved" ? t("draws.entries.needPay") : t("draws.entries.needApprove")}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StateBadge value={entry.reviewStatus} />
                        {entry.fee > 0 && <StateBadge value={entry.paymentStatus} />}
                        {!done && (
                          <Button asChild size="sm" variant="outline">
                            <Link href={reviewQueueHref(entry.id, { event, done: `/events/draws?category=${encodeURIComponent(event)}` })}>{t("draws.entries.review")}</Link>
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

      </div>

      {selected && bracket && (
        <ResultPanel key={`${event}-${selected.round}-${selected.match}`} event={event} scoring={scoringFor(workspace.catalog?.find((s) => s.name === sportName) ?? { name: sportName })} bestOf={typeof bracket.bestOf === "number" ? bracket.bestOf : undefined} matches={matches} match={selected} refresh={refresh} onClose={() => setSelected(null)} />
      )}

    </div>
  );
}

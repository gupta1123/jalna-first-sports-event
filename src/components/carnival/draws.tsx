"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import useSWR from "swr";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { carnivalSWRConfig, getCarnivalMe, getPublicCarnival } from "@/lib/carnival/api";
import { playerName, textValue } from "@/lib/carnival/model";
import { organizerHref, reviewQueueHref } from "@/lib/carnival/registration-navigation";
import { istDay } from "@/lib/carnival/flow";
import { drawMatches, type DrawMatch } from "@/lib/carnival/draws";
import { myFixture } from "@/lib/carnival/my-fixtures";
import type { CarnivalRegistration, CategoryRule, JsonRecord } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { useCarnivalAdmin } from "./admin-context";
import { BracketView, useMatchLabels } from "./draw-bracket";
import { DrawManager } from "./draw-manager";
import { scoringFor } from "@/lib/carnival/scoring";
import { ResultPanel } from "./draw-result";
import { drawBlocker, drawEntrants, drawReadiness, drawStatus, hasTimetable, playableCount, resultCount, type DrawStatus } from "./draw-state";
import { useEventsT } from "./i18n";
import { Busy, Empty, ErrorPanel, Field, NativeSelect, StateBadge } from "./shared";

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
                  {bracket ? t("draws.progress", { played, total: playableCount(matches) }) : t("draws.counts", { ...readiness })}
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
        <ResultPanel key={`${event}-${selected.round}-${selected.match}`} event={event} scoring={scoringFor(workspace.catalog?.find((s) => s.name === sportName))} bestOf={typeof bracket.bestOf === "number" ? bracket.bestOf : undefined} matches={matches} match={selected} refresh={refresh} onClose={() => setSelected(null)} />
      )}

    </div>
  );
}

const activeEntry = (entry: CarnivalRegistration) =>
  entry.reviewStatus !== "rejected" &&
  !["withdrawn", "rejected", "cancelled", "expired"].includes(entry.registrationStatus);

/** One of the person's entries, and what is happening to it in its category's draw. */
function MyFixtureCard({ entry, draw, onView }: { entry: CarnivalRegistration; draw?: JsonRecord; onView: () => void }) {
  const { t, eventLabel } = useEventsT();
  const labels = useMatchLabels(true);
  const title = entry.name || entry.athletes.map(playerName).join(" & ") || entry.id;
  let body: ReactNode;
  if (!draw) body = <p className="text-sm text-muted-foreground">{t("public.notPublished")}</p>;
  else {
    const matches = drawMatches(draw);
    const fixture = myFixture(matches, new Set([entry.id]));
    const round = fixture.status === "none" ? "" : labels.round(fixture.round, fixture.totalRounds);
    if (fixture.status === "none") body = <p className="text-sm text-muted-foreground">{t("public.notIn")}</p>;
    else if (fixture.status === "upcoming" && fixture.match)
      body = (
        <div className="space-y-1 text-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("public.next")} · {round}</p>
          <p className="text-base font-semibold">{labels.when(fixture.match)}</p>
          <p>{fixture.opponent ? t("public.vs", { name: fixture.opponent }) : t("public.opponentTbd")}</p>
        </div>
      );
    else if (fixture.status === "waiting")
      body = (
        <div className="space-y-1 text-sm">
          {fixture.hadBye && <p>{t("public.bye")}</p>}
          <p className="text-muted-foreground">{t("public.waiting", { round })}</p>
        </div>
      );
    else if (fixture.status === "champion") body = <p className="text-sm font-medium">{t("public.won")}</p>;
    else body = <p className="text-sm text-muted-foreground">{t("public.out", { round })}</p>;
  }
  return (
    <li className="flex flex-col justify-between gap-3 rounded-lg border p-4">
      <div className="space-y-3">
        <div>
          <p className="font-medium">{title}</p>
          <p className="text-xs text-muted-foreground">{eventLabel(entry.event)}</p>
        </div>
        {body}
      </div>
      {draw && (
        <Button variant="outline" size="sm" className="self-start" onClick={onView}>
          {t("public.view")}
        </Button>
      )}
    </li>
  );
}

export function PublicDraws() {
  const info = useSWR("carnival-public", getPublicCarnival, carnivalSWRConfig);
  const me = useSWR("carnival-me", getCarnivalMe, carnivalSWRConfig);
  const [event, setEvent] = useState("");
  const bracketAnchor = useRef<HTMLDivElement>(null);
  const { t, eventLabel } = useEventsT();
  if (info.error) return <ErrorPanel error={info.error} retry={() => info.mutate()} />;
  if (!info.data) return <Busy />;
  // The public endpoint supplies published draws only. Never load organizer data here.
  const draws = info.data.draws ?? [];
  const drawOf = (name: string) => draws.find((draw) => textValue(draw.event) === name);
  // Entries with something to do come first: a match to play, then one waiting, then the rest.
  const rank = (entry: CarnivalRegistration) => {
    const draw = drawOf(entry.event);
    if (!draw) return 4;
    const status = myFixture(drawMatches(draw), new Set([entry.id])).status;
    return { upcoming: 0, waiting: 1, champion: 2, out: 3, none: 5 }[status];
  };
  const mine = (me.data?.registrations ?? []).filter(activeEntry).sort((a, b) => rank(a) - rank(b));
  const mineEvents = new Set(mine.map((entry) => entry.event));
  const drawFor = drawOf;
  // Opens on a draw the person is actually in, then on their category, then on the first draw.
  const playing = mine.find((entry) => rank(entry) <= 3);
  const selected =
    draws.find((draw) => draw.event === event) ??
    draws.find((draw) => draw.event === playing?.event) ??
    draws.find((draw) => mineEvents.has(textValue(draw.event))) ??
    draws[0];
  const mineHere = new Set(mine.filter((entry) => selected && entry.event === textValue(selected.event)).map((entry) => entry.id));
  const show = (name: string) => {
    setEvent(name);
    requestAnimationFrame(() => bracketAnchor.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">{t("public.eyebrow")}</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{t("public.title")}</h1>
        <p className="mt-3 text-sm text-muted-foreground">{t("public.hint")}</p>
      </div>

      {me.data && (
        <section className="space-y-3" aria-labelledby="my-fixtures">
          <h2 id="my-fixtures" className="text-lg font-semibold">{t("public.yours")}</h2>
          {mine.length ? (
            <ul className="grid gap-3 md:grid-cols-2">
              {mine.map((entry) => (
                <MyFixtureCard key={entry.id} entry={entry} draw={drawFor(entry.event)} onView={() => show(entry.event)} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t("public.noEntries")}</p>
          )}
        </section>
      )}

      <details className="rounded-lg border p-4">
        <summary className="cursor-pointer text-sm font-medium">{t("public.howTitle")}</summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          {[1, 2, 3, 4, 5].map((n) => <li key={n}>{t(`public.how${n}`)}</li>)}
        </ul>
      </details>

      <div ref={bracketAnchor} className="scroll-mt-20 space-y-4">
        {draws.length ? (
          <>
            <div className="max-w-md">
              <Field label={t("common.category")}>
                <NativeSelect label={t("public.categoryAria")} value={textValue(selected.event)} onChange={setEvent}>
                  {draws.map((draw, index) => (
                    <option key={index} value={textValue(draw.event)}>
                      {mineEvents.has(textValue(draw.event)) ? t("public.yourCategory", { name: eventLabel(textValue(draw.event)) }) : eventLabel(textValue(draw.event))}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <BracketView bracket={selected} mine={mineHere} forParticipants />
          </>
        ) : (
          <Empty title={t("public.none")} description={t("public.noneHint")} />
        )}
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { carnivalAction, errorMessage } from "@/lib/carnival/api";
import { categoryRow, eventMode, isActive, istDay, reviewQueue, scoreItems, scoreSections, type CategoryRow, type Mode, type ScoreItem } from "@/lib/carnival/flow";
import { playerName } from "@/lib/carnival/model";
import { organizerHref, reviewQueueHref } from "@/lib/carnival/registration-navigation";
import { scoringFor } from "@/lib/carnival/scoring";
import type { CarnivalRegistration } from "@/lib/carnival/types";
import { ChevronRight } from "lucide-react";
import { useCarnivalAdmin } from "./admin-context";
import { useMatchLabels } from "./draw-bracket";
import { ResultPanel } from "./draw-result";
import { useNow } from "./event-insights";
import { useEventsT, type EventsT } from "./i18n";
import { ConfirmAction, NativeSelect } from "./shared";

const MATCHES = "/events/draws";
const TABS = ["draws", "times", "scores"];

/** Entry id to the name shown in a draw: the team name, or the players' names. */
export function entryNames(registrations: CarnivalRegistration[]): Record<string, string> {
  return Object.fromEntries(registrations.map((entry) => [entry.id, entry.name || entry.athletes.map(playerName).join(" & ") || entry.id]));
}

/** One line saying where a category stands. */
export function rowText(t: EventsT["t"], row: CategoryRow): string {
  const text = t(`fl.row.${row.action}`, { review: row.review, unpaid: row.unpaid, ready: row.ready, played: row.played, total: row.total, count: row.review || row.unpaid || row.ready });
  // A draw can go ahead without these entries, so say who is being left out.
  const left = row.action === "make" ? row.review + row.unpaid : 0;
  return left > 0 ? `${text} · ${t("fl.row.leftOut", { count: left })}` : text;
}

const sportOf = (event: string) => event.split("|")[0];

function Notice({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">{children}</p>;
}

/* ---------- Draws: one line per category, one button each ---------- */

function DrawsTab({ mode }: { mode: Mode }) {
  const { workspace, publicData, refresh } = useCarnivalAdmin();
  const { t, eventLabel, date } = useEventsT();
  const [bulk, setBulk] = useState(false);
  const now = useNow(60_000);
  const [publishing, setPublishing] = useState<string[] | null>(null);
  const entries = workspace.registrations;
  const rows = publicData.sports.flatMap((sport) =>
    sport.categories.map((c) => ({ sport: sport.name, row: categoryRow(c.event, entries, workspace.brackets.find((b) => b.event === c.event), c.format === "manual") })),
  );
  // Three groups: jobs for the organizer, rows waiting on players, and the rest.
  const todo = rows.filter((item) => ["review", "make", "times", "publish", "scores"].includes(item.row.action));
  const waiting = rows.filter((item) => ["payment", "few"].includes(item.row.action));
  const finished = rows.filter((item) => ["done", "manual"].includes(item.row.action));
  const queue = reviewQueue(entries, undefined);
  // Scores only open once a match is due, so a public draw weeks away shows "View", not "Enter scores".
  const dueEvents = new Set(scoreSections(scoreItems(workspace.brackets), now).toScore.map((item) => item.event));
  const makeable = rows.filter((item) => item.row.action === "make");
  const publishable = rows.filter((item) => item.row.action === "publish");
  const courtsFor = (sport: string) => Number(workspace.catalog?.find((s) => s.name === sport)?.defaults?.playingAreas) || 1;

  const button = (sport: string, row: CategoryRow): ReactNode => {
    const open = (action: string) => `${MATCHES}?${new URLSearchParams({ category: row.event, ...(action === "manage" ? { manage: "1" } : {}) })}`;
    const label = (key: string) => t(`fl.btn.${key}`);
    switch (row.action) {
      case "review": {
        const first = reviewQueue(entries, row.event)[0];
        return first ? <Button asChild><Link href={reviewQueueHref(first, { event: row.event, done: MATCHES })}>{label("review")}</Link></Button> : null;
      }
      case "payment":
        return (
          <Button asChild variant="outline">
            <Link href={organizerHref("registrations", { drawCategory: row.event, sport, category: row.event })}>{label("payment")}</Link>
          </Button>
        );
      case "make":
      case "times":
        return <Button asChild><Link href={open("manage")}>{label(row.action)}</Link></Button>;
      case "publish":
        return <Button onClick={() => setPublishing([row.event])}>{label("publish")}</Button>;
      case "scores":
        return dueEvents.has(row.event) ? (
          <Button asChild><Link href={`${MATCHES}?${new URLSearchParams({ tab: "scores", event: row.event })}`}>{label("scores")}</Link></Button>
        ) : (
          <Button asChild variant="outline"><Link href={open("view")}>{label("view")}</Link></Button>
        );
      case "done":
        return <Button asChild variant="outline"><Link href={open("view")}>{label("view")}</Link></Button>;
      default:
        return null;
    }
  };

  const list = (items: typeof rows) => (
    <ul className="divide-y rounded-xl border">
      {items.map(({ sport, row }) => (
        <li key={row.event} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-3">
          <div className="min-w-0 flex-1 basis-56">
            <p className="truncate text-sm font-medium">{eventLabel(row.event)}</p>
            <p className="text-sm text-muted-foreground">{rowText(t, row)}</p>
          </div>
          <div className="flex items-center gap-2">
            {row.hasDraw && row.action !== "done" && !(row.action === "scores" && !dueEvents.has(row.event)) && (
              <Button asChild variant="ghost" size="sm">
                <Link href={`${MATCHES}?${new URLSearchParams({ category: row.event })}`}>{t("fl.btn.view")}</Link>
              </Button>
            )}
            {button(sport, row)}
          </div>
        </li>
      ))}
    </ul>
  );
  const bulkButtons = (
    <div className="flex flex-wrap gap-2">
      {makeable.length > 1 && <Button onClick={() => setBulk(true)}>{t("fl.bulk.button", { count: makeable.length })}</Button>}
      {publishable.length > 1 && <Button onClick={() => setPublishing(publishable.map((item) => item.row.event))}>{t("fl.pub.button", { count: publishable.length })}</Button>}
    </div>
  );
  const folded = (label: string, items: typeof rows) =>
    items.length > 0 && (
      <details className="group rounded-xl border">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
          {label} ({items.length})
        </summary>
        <div className="border-t">{list(items)}</div>
      </details>
    );

  return (
    <div className="space-y-4">
      {mode === "empty" || rows.every((item) => item.row.action === "none") ? (
        <Notice>{t("fl.hub.nobody")}</Notice>
      ) : mode === "open" ? (
        // Registration is still open: the job today is checking entries, not making draws.
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
            <div className="min-w-0 flex-1 basis-64 space-y-1">
              <p className="font-medium">{t("fl.hub.waitTitle", { date: date(publicData.event.registration?.closesAt) })}</p>
              <p className="text-sm text-muted-foreground">{queue.length > 0 ? t("fl.open.waiting", { count: queue.length }) : t("fl.open.allChecked")}</p>
            </div>
            {queue.length > 0 && (
              <Button asChild>
                <Link href={reviewQueueHref(queue[0], { done: MATCHES })}>{t("fl.open.check")}</Link>
              </Button>
            )}
          </div>
          {folded(t("fl.open.early"), [...todo, ...waiting, ...finished])}
        </div>
      ) : (
        <div className="space-y-3">
          {todo.length > 0 ? (
            <>
              {bulkButtons}
              {list(todo)}
            </>
          ) : (
            <Notice>{t("fl.draws.nothing")}</Notice>
          )}
          {folded(t("fl.hub.waiting"), waiting)}
          {folded(t("fl.hub.finished"), finished)}
        </div>
      )}

      {publishing && (
        <ConfirmAction
          open
          title={t("fl.pub.title", { count: publishing.length })}
          description={`${t("fl.pub.desc")} ${publishing.map((event) => eventLabel(event)).join(", ")}.`}
          actionLabel={t("fl.pub.confirm")}
          onClose={() => setPublishing(null)}
          onConfirm={async () => {
            const failed: string[] = [];
            for (const event of publishing) {
              try {
                await carnivalAction("publish", { event, published: true });
              } catch (error) {
                failed.push(`${eventLabel(event)}: ${errorMessage(error)}`);
              }
            }
            await refresh();
            if (failed.length) throw new Error(failed.join(" "));
            toast.success(t("fl.pub.done", { count: publishing.length }));
          }}
        />
      )}
      {bulk && (
        <ConfirmAction
          open
          title={t("fl.bulk.title", { count: makeable.length })}
          description={`${t("fl.bulk.desc")} ${makeable.map((item) => eventLabel(item.row.event)).join(", ")}.`}
          actionLabel={t("fl.bulk.confirm")}
          onClose={() => setBulk(false)}
          onConfirm={async () => {
            const failed: string[] = [];
            for (const { sport, row } of makeable) {
              try {
                await carnivalAction("draw", { event: row.event });
                await carnivalAction("schedule", { event: row.event, courts: courtsFor(sport) });
              } catch (error) {
                failed.push(`${eventLabel(row.event)}: ${errorMessage(error)}`);
              }
            }
            await refresh();
            if (failed.length) throw new Error(failed.join(" "));
            toast.success(t("fl.bulk.done", { count: makeable.length }));
          }}
        />
      )}
    </div>
  );
}

/* ---------- Match times: every match that has not been played, in time order ---------- */

function TimesTab() {
  const { workspace } = useCarnivalAdmin();
  const { t, eventLabel, locale } = useEventsT();
  const labels = useMatchLabels();
  const [event, setEvent] = useState("");
  const [court, setCourt] = useState("");
  const [showDone, setShowDone] = useState(false);
  const names = entryNames(workspace.registrations);
  const all = scoreItems(workspace.brackets, names);
  const courts = [...new Set(all.map((item) => item.match.court).filter(Boolean))].sort((x, y) => Number(x) - Number(y));
  const items = all
    .filter((item) => (!event || item.event === event) && (!court || item.match.court === court) && (showDone || !item.match.winner))
    .sort((a, b) => (Number.isNaN(a.at) ? 1 : Number.isNaN(b.at) ? -1 : a.at - b.at));
  const doneCount = all.filter((item) => item.match.winner).length;
  const today = istDay(Date.now());
  const dayOf = (item: ScoreItem) => (Number.isNaN(item.at) ? "" : istDay(item.at));
  const dayLabel = (item: ScoreItem) =>
    Number.isNaN(item.at) ? t("draws.noTime") : new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "short" }).format(item.at);
  const clock = (item: ScoreItem) => (Number.isNaN(item.at) ? "—" : new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(item.at));
  const groups: { key: string; label: string; items: ScoreItem[] }[] = [];
  items.forEach((item) => {
    const key = dayOf(item);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, label: dayLabel(item), items: [item] });
  });

  if (workspace.brackets.length === 0) return <Notice>{t("fl.times.none")}</Notice>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect label={t("common.category")} value={event} onChange={setEvent} className="w-auto min-w-48">
          <option value="">{t("fl.allCategories")}</option>
          {workspace.brackets.map((b) => (
            <option key={String(b.event)} value={String(b.event)}>
              {eventLabel(String(b.event))}
            </option>
          ))}
        </NativeSelect>
        {courts.length > 1 && (
          <NativeSelect label={t("dm.area")} value={court} onChange={setCourt} className="w-auto min-w-36">
            <option value="">{t("fl.allCourts")}</option>
            {courts.map((c) => (
              <option key={c} value={c}>
                {t("fl.courtN", { n: c })}
              </option>
            ))}
          </NativeSelect>
        )}
        {doneCount > 0 && (
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setShowDone((value) => !value)}>
            {showDone ? t("fl.sched.hideDone") : t("fl.sched.showDone", { count: doneCount })}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{t("fl.sched.hint")}</p>
      {items.length === 0 ? (
        <Notice>{t("fl.times.allPlayed")}</Notice>
      ) : (
        groups.map((group) => (
          <section key={group.key || "none"}>
            <h3 className="mb-1 flex items-baseline gap-2 text-sm font-semibold">
              {group.label}
              {group.key === today && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">{t("fl.sched.today")}</span>}
            </h3>
            <ul className="divide-y rounded-lg border">
              {group.items.map((item) => {
                const { match } = item;
                const total = new Set(item.all.map((m) => m.round)).size;
                const who = [match.a, match.b].map((entry) => (entry.id ? entry.name : t("draws.tbd"))).join(` ${t("fl.vs")} `);
                return (
                  <li key={`${item.event}-${match.round}-${match.match}`}>
                    <Link
                      href={organizerHref("draws", { category: item.event })}
                      className={`flex items-center gap-3 px-3 py-2 text-sm hover:bg-muted/50 ${match.winner ? "text-muted-foreground" : ""}`}
                    >
                      <span className="w-20 shrink-0 font-medium tabular-nums">{clock(item)}</span>
                      <span className="w-20 shrink-0 text-muted-foreground">{match.court ? t("fl.courtN", { n: match.court }) : "—"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{who}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {eventLabel(item.event)} · {labels.round(match.round, total)}
                        </span>
                      </span>
                      {match.winner && <span className="shrink-0 text-xs">{t("dm.played")}{match.score ? ` · ${match.score}` : ""}</span>}
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

/* ---------- Scores: what to score now, what is coming, what is done ---------- */

function ScoresTab({ initialEvent }: { initialEvent: string }) {
  const { workspace, refresh } = useCarnivalAdmin();
  const { t, eventLabel, locale } = useEventsT();
  const labels = useMatchLabels();
  const now = useNow(60_000);
  const [event, setEvent] = useState(initialEvent);
  const [court, setCourt] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [selected, setSelected] = useState<ScoreItem | null>(null);
  const names = entryNames(workspace.registrations);
  const everything = scoreItems(workspace.brackets, names);
  const courts = [...new Set(everything.map((item) => item.match.court).filter(Boolean))].sort((x, y) => Number(x) - Number(y));
  const items = everything.filter((item) => (!event || item.event === event) && (!court || item.match.court === court));
  const sections = scoreSections(items, now);
  const side = (entry: { id: string; name: string }) => (entry.id ? entry.name : t("draws.tbd"));
  const clock = (item: ScoreItem) => (Number.isNaN(item.at) ? "—" : new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(item.at));
  const dayLabel = (item: ScoreItem) =>
    Number.isNaN(item.at) ? t("draws.noTime") : new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" }).format(item.at);

  const row = (item: ScoreItem, withDay: boolean) => {
    const done = Boolean(item.match.winner);
    const winner = item.match.winner === item.match.a.id ? item.match.a.name : item.match.b.name;
    return (
      <li key={`${item.event}-${item.match.round}-${item.match.match}`} className="flex items-center gap-3 px-3 py-2 text-sm">
        <span className="w-24 shrink-0 tabular-nums">
          <span className="block font-medium">{clock(item)}</span>
          {withDay && <span className="block text-xs text-muted-foreground">{dayLabel(item)}</span>}
        </span>
        <span className="w-16 shrink-0 text-muted-foreground">{item.match.court ? t("fl.courtN", { n: item.match.court }) : "—"}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">
            {side(item.match.a)} {t("fl.vs")} {side(item.match.b)}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {eventLabel(item.event)} · {labels.round(item.match.round, new Set(item.all.map((m) => m.round)).size)}
            {done ? ` · ${t("fl.score.won", { name: winner })}${item.match.score ? ` · ${item.match.score}` : ""}` : ""}
          </span>
        </span>
        <Button size="sm" variant={done ? "ghost" : "outline"} onClick={() => setSelected(item)}>
          {done ? t("fl.score.change") : t("fl.score.enter")}
        </Button>
      </li>
    );
  };

  const doneList = sections.done.slice(0, 40);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect label={t("common.category")} value={event} onChange={setEvent} className="w-auto min-w-48">
          <option value="">{t("fl.allCategories")}</option>
          {workspace.brackets.map((b) => (
            <option key={String(b.event)} value={String(b.event)}>
              {eventLabel(String(b.event))}
            </option>
          ))}
        </NativeSelect>
        {courts.length > 1 && (
          <NativeSelect label={t("dm.area")} value={court} onChange={setCourt} className="w-auto min-w-36">
            <option value="">{t("fl.allCourts")}</option>
            {courts.map((c) => (
              <option key={c} value={c}>
                {t("fl.courtN", { n: c })}
              </option>
            ))}
          </NativeSelect>
        )}
        <Link href={organizerHref("draws", { tab: "times" })} className="ml-auto text-sm text-muted-foreground underline-offset-4 hover:underline">
          {t("fl.score.later", { count: sections.upcoming.length + sections.waiting.length })}
        </Link>
      </div>

      {everything.length === 0 ? (
        <Notice>{t("fl.score.none")}</Notice>
      ) : (
        <>
          <section className="space-y-1">
            <h3 className="text-sm font-semibold">{t("fl.score.now")}</h3>
            {sections.toScore.length ? (
              <ul className="divide-y rounded-lg border">{sections.toScore.slice(0, 40).map((item) => row(item, false))}</ul>
            ) : (
              <Notice>{t("fl.score.nothingNow")}</Notice>
            )}
          </section>
          {sections.done.length > 0 && (
            <section className="space-y-1">
              <button type="button" className="text-sm font-semibold" aria-expanded={showDone} onClick={() => setShowDone((value) => !value)}>
                {showDone ? "▾" : "▸"} {t("fl.score.done")} <span className="font-normal text-muted-foreground">({sections.done.length})</span>
              </button>
              {showDone && (
                <>
                  <ul className="divide-y rounded-lg border">{doneList.map((item) => row(item, true))}</ul>
                  {sections.done.length > 40 && <p className="text-xs text-muted-foreground">{t("fl.score.limit", { count: 40, total: sections.done.length })}</p>}
                </>
              )}
            </section>
          )}
        </>
      )}

      {selected && (
        <ResultPanel
          key={`${selected.event}-${selected.match.round}-${selected.match.match}`}
          event={selected.event}
          bestOf={(() => { const v = workspace.brackets.find((b) => b.event === selected.event)?.bestOf; return typeof v === "number" ? v : undefined; })()}
          scoring={scoringFor(workspace.catalog?.find((s) => s.name === sportOf(selected.event)) ?? { name: sportOf(selected.event) })}
          matches={selected.all}
          match={selected.match}
          refresh={refresh}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

/** The Matches page: make draws, set match times, enter scores. It opens on the tab that fits the stage. */
export function MatchesHub({ initialTab, initialEvent }: { initialTab: string; initialEvent: string }) {
  const { workspace, publicData } = useCarnivalAdmin();
  const { t } = useEventsT();
  const now = useNow(60_000);
  const entries = workspace.registrations;
  const mode = eventMode(publicData.event.stage ?? workspace.eventStage?.stage, entries.filter(isActive).length);
  const [tab, setTab] = useState(TABS.includes(initialTab) ? initialTab : mode === "live" || mode === "over" ? "scores" : "draws");
  const toScore = scoreSections(scoreItems(workspace.brackets), now).toScore.length;

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="hidden">
          <TabsTrigger value="draws">{t("fl.tab.draws")}</TabsTrigger>
          <TabsTrigger value="times">{t("fl.tab.times")}</TabsTrigger>
          <TabsTrigger value="scores">
            {t("fl.tab.scores")}
            {toScore > 0 && <span className="ml-1.5 rounded-full bg-primary px-1.5 text-[11px] leading-5 text-primary-foreground">{toScore}</span>}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="draws" className="pt-2">
          <DrawsTab mode={mode} />
        </TabsContent>
        <TabsContent value="times" className="pt-2">
          <TimesTab />
        </TabsContent>
        <TabsContent value="scores" className="pt-2">
          <ScoresTab initialEvent={initialEvent} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

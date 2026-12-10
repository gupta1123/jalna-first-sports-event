"use client";

import Link from "next/link";
import type { ReactNode, SVGProps } from "react";
import { AlertTriangle, ArrowRight, Check, Circle } from "lucide-react";
import { categoryRow, champion, eventMode, isActive, istDay, reviewQueue, rowNeedsWork, scoreItems, scoreSections } from "@/lib/carnival/flow";
import { reviewQueueHref } from "@/lib/carnival/registration-navigation";
import { cn } from "@/lib/utils";
import { useCarnivalAdmin } from "./admin-context";
import { feeDue, missingDocs, useNow } from "./event-insights";
import { EventBanner } from "./event-banner";
import { EventJourney } from "./event-journey";
import { EventStageBar } from "./event-stages-card";
import { CheckArt, DocumentArt, FeeArt } from "./home-art";
import styles from "./home-cards.module.css";
import { useEventsT } from "./i18n";
import { entryNames, rowText } from "./matches-hub";

const MATCHES = "/events/draws";
/** The one thing to do now: a plain sentence and one big button. */
function Now({ title, children, action, extra }: { title: string; children?: ReactNode; action?: { href: string; label: string }; extra?: ReactNode }) {
  return (
    <section className={cn(styles.now, "space-y-4")}>
      <svg className={styles.pitch} viewBox="0 0 220 140" aria-hidden="true">
        <path d="M10 10h200v120H10zM110 10v120M210 40h-36v60h36" />
        <circle cx="110" cy="70" r="28" />
      </svg>
      <div className={styles.nowBody}>
        <div className="min-w-0 flex-1 basis-72 space-y-1.5">
          <h2 className={styles.nowTitle}>{title}</h2>
          {children && <div className={cn(styles.nowText, "space-y-1 text-sm")}>{children}</div>}
        </div>
        {action && (
          <Link href={action.href} className={styles.action}>
            {action.label}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {extra && <div className="relative">{extra}</div>}
    </section>
  );
}

function Tile({ value, label, hint, waiting, art: Drawing }: { value: ReactNode; label: string; hint?: string; waiting?: boolean; art: (props: SVGProps<SVGSVGElement>) => ReactNode }) {
  return (
    <div className={styles.tile} data-waiting={waiting || undefined}>
      <div className="min-w-0">
        <p className={styles.value}>{value}</p>
        <p className="text-sm font-semibold">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      <Drawing />
    </div>
  );
}

function Check1({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      {ok ? <Check className="mt-0.5 size-4 shrink-0 text-status-ok" aria-hidden="true" /> : <Circle className="mt-0.5 size-4 shrink-0 text-status-warn" aria-hidden="true" />}
      <span className={ok ? "opacity-75" : undefined}>{children}</span>
    </li>
  );
}

/** The first page of the organizer desk. It changes with the stage of the event. */
export function StageHome() {
  const { workspace, publicData } = useCarnivalAdmin();
  const { t, date, money, eventLabel, locale } = useEventsT();
  const now = useNow(60_000);
  const entries = workspace.registrations;
  const active = entries.filter(isActive);
  const stage = publicData.event.stage ?? workspace.eventStage?.stage;
  const mode = eventMode(stage, active.length);
  const queue = reviewQueue(entries);
  const categories = publicData.sports.flatMap((sport) => sport.categories);
  const rows = categories.map((c) =>
    categoryRow(c.event, entries, workspace.brackets.find((b) => b.event === c.event), c.format === "manual"),
  );
  const withPlayers = rows.filter((row) => row.players > 0 && row.action !== "manual");
  const names = entryNames(entries);
  const incomplete = categories.filter((c) => c.enabled && (c.fee == null || c.feePending || !c.rulesApproved)).length;
  const sections = scoreSections(scoreItems(workspace.brackets, names), now);
  const today = istDay(now);
  const todays = [...sections.toScore, ...sections.upcoming, ...sections.done].filter((item) => !Number.isNaN(item.at) && istDay(item.at) === today);
  const clock = (ms: number) => new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(ms);
  const closes = publicData.event.registration?.closesAt;
  const opens = publicData.event.registration?.opensAt;

  let body: ReactNode;
  if (mode === "empty") {
    const pendingFees = categories.filter((c) => c.enabled && (c.fee == null || c.feePending)).length;
    const pendingRules = categories.filter((c) => c.enabled && !c.rulesApproved).length;
    body = (
      <Now
        title={t("fl.empty.title")}
        action={{ href: "/events/categories", label: t("fl.empty.action") }}
        extra={
          <ul className="space-y-1.5">
            <Check1 ok={pendingFees === 0}>{pendingFees === 0 ? t("fl.empty.feesOk") : t("fl.empty.fees", { count: pendingFees })}</Check1>
            <Check1 ok={pendingRules === 0}>{pendingRules === 0 ? t("fl.empty.rulesOk") : t("fl.empty.rules", { count: pendingRules })}</Check1>
            <Check1 ok>{t("fl.empty.dates", { from: date(opens), to: date(closes) })}</Check1>
          </ul>
        }
      >
        <p>{stage === "registration_not_started" ? t("fl.empty.notStarted", { date: date(opens) }) : t("fl.empty.open")}</p>
      </Now>
    );
  } else if (mode === "open") {
    const docs = entries.filter(missingDocs).length;
    const due = entries.filter(feeDue).reduce((sum, e) => sum + (Number.isFinite(e.fee) ? e.fee : 0), 0);
    body = (
      <>
        <Now
          title={t("fl.open.title", { count: active.length })}
          action={queue.length ? { href: reviewQueueHref(queue[0], { done: "/events" }), label: t("fl.open.check") } : { href: "/events/registrations", label: t("fl.open.all") }}
        >
          <p>{queue.length ? t("fl.open.waiting", { count: queue.length }) : t("fl.open.allChecked")}</p>
          <p>
            {t("fl.open.closes", { date: date(closes) })}{" "}
            <Link href={MATCHES} className="underline underline-offset-4 hover:text-foreground">
              {t("fl.open.early")}
            </Link>
          </p>
        </Now>
        <div className={styles.tilesBox}>
        <div className={styles.tiles}>
          <Tile art={CheckArt} value={queue.length} label={t("fl.tile.check")} hint={t("fl.tile.checkHint")} waiting={queue.length > 0} />
          <Tile art={DocumentArt} value={docs} label={t("fl.tile.docs")} hint={t("fl.tile.docsHint")} waiting={docs > 0} />
          <Tile art={FeeArt} value={money(due)} label={t("fl.tile.due")} hint={t("fl.tile.dueHint")} />
        </div>
        </div>
      </>
    );
  } else if (mode === "closed") {
    const drawn = withPlayers.filter((row) => row.hasDraw).length;
    const shown = withPlayers.filter((row) => row.published).length;
    const todo = withPlayers.filter(rowNeedsWork);
    body = (
      <>
        <Now title={t("fl.closed.title")} action={{ href: MATCHES, label: t("fl.closed.action") }}>
          <p>{t("fl.closed.progress", { drawn, total: withPlayers.length, published: shown })}</p>
          {queue.length > 0 && (
            <p className="flex items-center gap-1.5 text-status-warn">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              {t("fl.closed.unchecked", { count: queue.length })}{" "}
              <Link href={reviewQueueHref(queue[0], { done: "/events" })} className="underline underline-offset-4">
                {t("fl.open.check")}
              </Link>
            </p>
          )}
        </Now>
        {todo.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t("fl.closed.todo")}</h3>
            <ul className="divide-y rounded-xl border">
              {todo.slice(0, 5).map((row) => (
                <li key={row.event} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <span className="min-w-0 truncate font-medium">{eventLabel(row.event)}</span>
                  <span className="shrink-0 text-muted-foreground">{rowText(t, row)}</span>
                </li>
              ))}
            </ul>
            {todo.length > 5 && <p className="text-xs text-muted-foreground">{t("fl.closed.more", { count: todo.length - 5 })}</p>}
          </section>
        )}
      </>
    );
  } else if (mode === "live") {
    const left = sections.toScore.length;
    const doneToday = todays.filter((item) => item.match.winner).length;
    const coming = sections.toScore.slice(0, 5);
    body = (
      <>
        <Now title={t("fl.live.title", { count: todays.length })} action={{ href: `${MATCHES}?tab=scores`, label: left ? t("fl.live.action") : t("fl.live.see") }}>
          <p>{left ? t("fl.live.status", { done: doneToday, left }) : t("fl.live.none")}</p>
        </Now>
        {coming.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t("fl.live.next")}</h3>
            <ul className="divide-y rounded-xl border">
              {coming.map((item) => (
                <li key={`${item.event}-${item.match.round}-${item.match.match}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-3 text-sm">
                  <span className="font-medium">
                    {item.match.a.name} · {item.match.b.name}
                  </span>
                  <span className="text-muted-foreground">
                    {Number.isNaN(item.at) ? t("draws.noTime") : clock(item.at)}
                    {item.match.court ? ` · ${t("draws.court", { court: item.match.court })}` : ""} · {eventLabel(item.event)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  } else {
    const missing = sections.toScore.length + sections.upcoming.length;
    const winners = workspace.brackets.map((bracket) => ({ event: String(bracket.event ?? ""), name: champion(bracket) })).filter((item) => item.name);
    body = (
      <>
        <Now title={t("fl.over.title")} action={{ href: `${MATCHES}?tab=scores`, label: missing ? t("fl.over.fix") : t("fl.over.see") }}>
          <p className={missing ? "flex items-center gap-1.5 text-status-warn" : undefined}>
            {missing > 0 && <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />}
            {missing ? t("fl.over.missing", { count: missing }) : t("fl.over.complete")}
          </p>
        </Now>
        {winners.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t("fl.over.winners")}</h3>
            <ul className="divide-y rounded-xl border">
              {winners.map((item) => (
                <li key={item.event} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <span className="text-muted-foreground">{eventLabel(item.event)}</span>
                  <span className="font-medium">{item.name}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  }

  return (
    <div className="space-y-5">
      <EventBanner data={publicData} entries={active} />
      <EventJourney event={publicData.event} mode={mode} incomplete={incomplete} now={now} />
      {body}
      <EventStageBar />
    </div>
  );
}

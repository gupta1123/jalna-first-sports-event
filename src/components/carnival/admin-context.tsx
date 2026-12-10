"use client";

import { createContext, Suspense, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  RefreshCw,
} from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  carnivalSWRConfig,
  getAdminWorkspace,
  getCarnivalMe,
  getPublicCarnival,
} from "@/lib/carnival/api";
import type { AdminWorkspace, PublicCarnival } from "@/lib/carnival/types";
import { organizerHref } from "@/lib/carnival/registration-navigation";
import { cn } from "@/lib/utils";
import { Busy, Empty, ErrorPanel } from "./shared";
import { Button } from "@/components/ui/button";
import {
  countdownParts,
  eventMilestones,
  eventPhase,
  stageCountdown,
  useNow,
  type Phase,
} from "./event-insights";
import { useEventsT } from "./i18n";
import { PageBackLink } from "./page-back-link";

export const EVENTS_ROOT = "/events";

type AdminContextValue = {
  workspace: AdminWorkspace;
  publicData: PublicCarnival;
  refresh: () => Promise<void>;
};
const AdminContext = createContext<AdminContextValue | null>(null);

export function CarnivalAdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const me = useSWR("carnival-me", getCarnivalMe, carnivalSWRConfig);
  const data = useSWR(
    me.data?.admin ? "carnival-admin" : null,
    getAdminWorkspace,
    carnivalSWRConfig,
  );
  const info = useSWR("carnival-public", getPublicCarnival, carnivalSWRConfig);
  const { t } = useEventsT();
  const now = useNow();
  if (me.error)
    return (
      <ErrorPanel
        error={me.error}
        loginPath={EVENTS_ROOT}
        retry={() => void me.mutate()}
      />
    );
  if (!me.data) return <Busy label={t("layout.loading")} />;
  if (!me.data.admin)
    return (
      <Empty
        title={t("layout.noAccess")}
        description={t("layout.noAccessHint")}
      >
        <Button asChild variant="outline">
          <Link href="/sports-fest">{t("layout.viewPublic")}</Link>
        </Button>
      </Empty>
    );
  if (data.error || info.error)
    return (
      <ErrorPanel
        error={data.error || info.error}
        retry={() => {
          void data.mutate();
          void info.mutate();
        }}
      />
    );
  if (!data.data || !info.data) return <Busy label={t("layout.loading")} />;

  const refresh = async () => {
    await Promise.all([data.mutate(), info.mutate(), me.mutate()]);
  };
  const isRegistrationDetail = /^\/events\/registrations\/[^/]+\/?$/.test(pathname);
  return (
    <AdminContext.Provider
      value={{ workspace: data.data, publicData: info.data, refresh }}
    >
      <div className="space-y-6">
        {pathname === `${EVENTS_ROOT}/registrations` && (
          <Suspense fallback={null}>
            <RegistrationListBackLink />
          </Suspense>
        )}
        {!isRegistrationDetail && (
          <>
            {pathname === EVENTS_ROOT && (
              <section className="overflow-hidden rounded-xl border bg-card text-card-foreground">
                <MilestoneTrack event={info.data.event} now={now} />
              </section>
            )}
          </>
        )}
        {children}
      </div>
    </AdminContext.Provider>
  );
}

function RegistrationListBackLink() {
  const category = useSearchParams().get("drawCategory");
  const { t } = useEventsT();
  if (!category) return null;
  return (
    <div>
      <PageBackLink
        href={organizerHref("draws", { category })}
        label={t("review.backTo", { page: t("nav.draws") })}
      />
    </div>
  );
}

export function useCarnivalAdmin() {
  const context = useContext(AdminContext);
  if (!context) throw new Error("Events admin context is missing.");
  return context;
}

/* ------------------------------------------------------------------ */
/* Event header: identity, live phase and countdown on one line        */
/* ------------------------------------------------------------------ */

const PHASE_STYLES: Record<Phase, { dot: string; chip: string }> = {
  open: {
    dot: "bg-status-ok",
    chip: "border-status-ok/30 bg-status-ok/10 text-status-ok",
  },
  live: {
    dot: "bg-destructive",
    chip: "border-destructive/30 bg-destructive/10 text-destructive",
  },
  upcoming: {
    dot: "bg-status-info",
    chip: "border-status-info/30 bg-status-info/10 text-status-info",
  },
  closed: {
    dot: "bg-status-warn",
    chip: "border-status-warn/30 bg-status-warn/10 text-status-warn",
  },
  concluded: {
    dot: "bg-muted-foreground",
    chip: "border-border bg-muted text-muted-foreground",
  },
};

export function RefreshWorkspaceButton({ onRefresh }: { onRefresh: () => Promise<void> }) {
  const { t } = useEventsT();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <Button
      size="icon"
      variant="ghost"
      className="size-8"
      aria-label={t("hero.refresh")}
      title={t("hero.refresh")}
      disabled={refreshing}
      onClick={async () => {
        setRefreshing(true);
        try {
          await onRefresh();
        } finally {
          setRefreshing(false);
        }
      }}
    >
      <RefreshCw aria-hidden="true" className={cn("size-4", refreshing && "animate-spin")} />
    </Button>
  );
}

/** Event name, stage and countdown as a small card. It lives in the sidebar so no page needs a header of its own. */
export function EventSidebarCard({ event, onRefresh }: { event: PublicCarnival["event"]; onRefresh: () => Promise<void> }) {
  const now = useNow();
  const { t, date, content } = useEventsT();
  const { phase, next: dateNext } = eventPhase(event, now);
  // With a backend stage, the countdown follows the stage; without one, the dates decide.
  const next = event.stage ? stageCountdown(event, now) : dateNext;
  const style = PHASE_STYLES[phase];
  const countdown = next ? countdownParts(next.at - now) : null;
  const venue = [event.venue?.name, event.venue?.city].filter(Boolean).map((part) => content(part)).join(", ");

  const when = next && countdown ? `${countdown.days}${t("unit.days").charAt(0)} ${countdown.hours}${t("unit.hours").charAt(0)} ${countdown.minutes}${t("unit.minutes").charAt(0)}` : "";
  return (
    <section className="space-y-1.5 rounded-lg border bg-card p-2.5 text-card-foreground group-data-[collapsible=icon]:hidden">
      <div className="flex items-start justify-between gap-1">
        <h2 className="text-[13px] font-semibold leading-snug" title={content(event.title)}>{content(event.title)}</h2>
        <RefreshWorkspaceButton onRefresh={onRefresh} />
      </div>
      <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-px text-[11px] font-medium", style.chip)}>
        <span className={cn("size-1.5 rounded-full", style.dot)} />
        {event.stage ? t(`stage.${event.stage}`) : t(`phase.${phase}`)}
      </span>
      {next && countdown && (
        <p className="text-xs leading-tight" role="timer" aria-label={`${t(`countdown.${next.key}`)} ${t("hero.timer", countdown)}`}>
          <span className="text-muted-foreground">{t(`countdown.${next.key}`)}</span>
          <span className="block text-sm font-semibold tabular-nums">{when}</span>
        </p>
      )}
      <p className="truncate text-[11px] leading-tight text-muted-foreground" title={venue}>
        {date(event.dates?.start)} – {date(event.dates?.end)}
      </p>
    </section>
  );
}

/** Stepper of registration and competition milestones, filled up to today. */
function MilestoneTrack({
  event,
  now,
}: {
  event: PublicCarnival["event"];
  now: number;
}) {
  const { t, locale } = useEventsT();
  const milestones = eventMilestones(event);
  if (milestones.length < 2) return null;
  // Fill each connector by the share of its interval that has elapsed.
  const segmentFill = (index: number) => {
    const from = milestones[index].at;
    const to = milestones[index + 1].at;
    if (now <= from) return 0;
    if (now >= to) return 100;
    return ((now - from) / (to - from)) * 100;
  };
  return (
    <div className="border-t bg-muted/30 px-5 py-3">
      <ol
        className="grid gap-y-4"
        style={{
          gridTemplateColumns: `repeat(${milestones.length}, minmax(0, 1fr))`,
        }}
      >
        {milestones.map((milestone, index) => {
          const done = now >= milestone.at;
          const last = index === milestones.length - 1;
          return (
            <li key={milestone.key} className="relative min-w-0 pr-2">
              {!last && (
                <div
                  aria-hidden="true"
                  className="absolute left-3 right-0 top-[5px] h-0.5 overflow-hidden rounded-full bg-border"
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-700"
                    style={{ width: `${segmentFill(index)}%` }}
                  />
                </div>
              )}
              <span
                aria-hidden="true"
                className={cn(
                  "relative block size-3 rounded-full border-2",
                  done
                    ? "border-primary bg-primary"
                    : "border-muted-foreground/40 bg-background",
                )}
              />
              <p
                className={cn(
                  "mt-2 truncate text-xs font-medium",
                  done ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <span className="sm:hidden">
                  {t(`milestone.${milestone.key}.short`)}
                </span>
                <span className="hidden sm:inline">
                  {t(`milestone.${milestone.key}`)}
                </span>
              </p>
              <p className="truncate text-xs text-muted-foreground tabular-nums">
                {new Intl.DateTimeFormat(locale, {
                  timeZone: "Asia/Kolkata",
                  day: "numeric",
                  month: "short",
                  year: "2-digit",
                }).format(milestone.at)}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

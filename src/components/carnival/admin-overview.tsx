"use client";

import Link from "next/link";
import { ArrowRight, FileClock, Hourglass, Sparkles, Users, Wallet, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EVENTS_ROOT, useCarnivalAdmin } from "./admin-context";
import {
  feeDue,
  missingDocs,
  relativeTime,
  sportIcon,
  sportTone,
  stageOf,
  useNow,
  type Quick,
} from "./event-insights";
import { useEventsT } from "./i18n";
import { paymentOf } from "@/lib/carnival/model";

const STALE_REVIEW_DAYS = 3;
const LIST = `${EVENTS_ROOT}/registrations`;

/** What needs the organizer today. The full list of entries lives on the Registrations tab. */
export function AdminOverview() {
  const { workspace, publicData } = useCarnivalAdmin();
  const now = useNow(60_000);
  const { t, money, locale, number, content } = useEventsT();
  const registrations = workspace.registrations;
  const sports = publicData.sports;

  const waiting = registrations.filter((r) => stageOf(r) === "review");
  const oldest = [...waiting].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  const stale = waiting.filter((r) => {
    const at = Date.parse(r.createdAt);
    return !Number.isNaN(at) && now - at > STALE_REVIEW_DAYS * 86_400_000;
  }).length;
  const missing = registrations.filter(missingDocs).length;
  const total = (list: typeof registrations) =>
    list.reduce((sum, r) => sum + (Number.isFinite(r.fee) ? r.fee : 0), 0);
  const due = total(registrations.filter(feeDue));
  const paid = registrations.filter((r) => r.paymentStatus === "paid");
  const collected = total(paid.filter((r) => !paymentOf(r).test));
  const testPaid = total(paid.filter((r) => paymentOf(r).test));

  const categories = sports.flatMap((item) => item.categories);
  const nearlyFull = categories.filter((c) => {
    const capacity = workspace.settings[c.event]?.capacity ?? c.capacity;
    if (typeof capacity !== "number" || capacity <= 0) return false;
    const active = registrations.filter((r) => r.event === c.event && stageOf(r) !== "closed").length;
    return active / capacity >= 0.8;
  });
  const rulesPending = categories.filter((c) => c.enabled && !c.rulesApproved);
  const notices = [
    ...(rulesPending.length
      ? [{ icon: Sparkles, title: t("attention.rules", { count: rulesPending.length }), action: t("action.approve") }]
      : []),
    ...(nearlyFull.length
      ? [{ icon: Users, title: t("attention.nearFull", { count: nearlyFull.length }), action: t("action.adjust") }]
      : []),
  ];
  const busySports = sports
    .map((sport) => {
      const entries = registrations.filter((r) => r.event.split("|")[0] === sport.name && stageOf(r) !== "closed");
      return { sport, active: entries.length, review: entries.filter((r) => stageOf(r) === "review").length };
    })
    .filter((item) => item.active > 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberCard
          quick="review"
          icon={FileClock}
          label={t("overview.review")}
          value={number(waiting.length)}
          detail={
            stale
              ? t("attention.stale", { count: stale, days: STALE_REVIEW_DAYS })
              : !oldest
                ? t("overview.reviewNone")
                : Number.isNaN(Date.parse(oldest.createdAt))
                  ? t("overview.reviewWaiting")
                  : t("overview.reviewOldest", { when: relativeTime(oldest.createdAt, now, locale, t("time.justNow")) })
          }
          tone={stale ? "text-destructive" : waiting.length ? "text-status-info" : undefined}
        />
        <NumberCard
          quick="docs"
          icon={Hourglass}
          label={t("overview.docs")}
          value={number(missing)}
          detail={missing ? t("overview.docsHint") : t("overview.docsNone")}
          tone={missing ? "text-status-warn" : undefined}
        />
        <NumberCard
          quick="due"
          icon={Wallet}
          label={t("overview.due")}
          value={money(due)}
          detail={[
            t("overview.collected", { amount: money(collected) }),
            testPaid ? t("pay.testTotal", { amount: money(testPaid) }) : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      </div>

      {notices.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {notices.map((notice) => (
            <li key={notice.title}>
              <Link
                href={`${EVENTS_ROOT}/categories`}
                className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm hover:bg-muted/60"
              >
                <notice.icon className="size-4 text-status-warn" />
                {notice.title}
                <span className="font-medium underline underline-offset-4">{notice.action}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{t("sports.title")}</h2>
          <Button variant="ghost" size="sm" asChild>
            <Link href={`${EVENTS_ROOT}/categories`}>
              {t("sports.manage")}
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
        {busySports.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("overview.noSportEntries")}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {busySports.map(({ sport, active, review }) => {
              const Icon = sportIcon(sport.icon);
              const tone = sportTone(sports, sport.name);
              return (
                <li key={sport.name}>
                  <Link
                    href={`${LIST}?sport=${encodeURIComponent(sport.name)}`}
                    className="flex items-center gap-3 rounded-xl border p-3 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-lg"
                      style={{ background: `color-mix(in oklch, ${tone} 15%, transparent)`, color: tone }}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{content(sport.name)}</span>
                    <span className="shrink-0 text-right text-xs text-muted-foreground">
                      <span className="block">{t("sports.active", { count: active })}</span>
                      {review > 0 && <span className="block">{t("sports.toReview", { count: review })}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/** A number that opens the registrations list filtered to exactly what it counts. */
function NumberCard({
  quick,
  icon: Icon,
  label,
  value,
  detail,
  tone,
}: {
  quick: Quick;
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
  tone?: string;
}) {
  return (
    <Link
      href={`${LIST}?show=${quick}`}
      className="rounded-xl border bg-card p-4 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        {label}
        <Icon className={cn("size-4", tone)} />
      </span>
      <span className="mt-1 block truncate text-2xl font-semibold tabular-nums">{value}</span>
      <span className="block truncate text-xs text-muted-foreground">{detail}</span>
    </Link>
  );
}

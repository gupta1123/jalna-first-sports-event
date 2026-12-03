"use client";

import { useEffect, useState } from "react";
import {
  CircleDot,
  Crown,
  Dribbble,
  Footprints,
  Goal,
  Medal,
  Target,
  Trophy,
  Volleyball,
  Feather,
  Swords,
  type LucideIcon,
} from "lucide-react";
import type {
  CarnivalRegistration,
  PublicCarnival,
} from "@/lib/carnival/types";

/* ------------------------------------------------------------------ */
/* Entry pipeline                                                      */
/* ------------------------------------------------------------------ */

export type Stage = "review" | "payment" | "ready" | "closed";

const CLOSED_STATUSES = ["withdrawn", "rejected", "expired", "cancelled"];
const PENDING_DOC_STATUSES = ["pending", "pending_review", "submitted", "uploaded"];

/** Fee is settled when the entry is free or the payment was verified by the backend. */
export function feeCleared(entry: CarnivalRegistration): boolean {
  return entry.paymentStatus === "paid" || entry.fee === 0;
}

/**
 * Places every entry in exactly one stage of the organizer workflow.
 * "ready" matches the draw-roster export rule: approved, fee settled, still active.
 */
export function stageOf(entry: CarnivalRegistration): Stage {
  if (
    entry.reviewStatus === "rejected" ||
    CLOSED_STATUSES.includes(entry.registrationStatus)
  )
    return "closed";
  if (entry.reviewStatus !== "approved") return "review";
  if (!feeCleared(entry)) return "payment";
  return "ready";
}

export const STAGES: Array<{
  key: Stage;
  tone: string;
  dot: string;
  text: string;
}> = [
  {
    key: "review",
    tone: "bg-status-warn",
    dot: "bg-status-warn",
    text: "text-status-warn",
  },
  {
    key: "payment",
    tone: "bg-status-info",
    dot: "bg-status-info",
    text: "text-status-info",
  },
  {
    key: "ready",
    tone: "bg-status-ok",
    dot: "bg-status-ok",
    text: "text-status-ok",
  },
  {
    key: "closed",
    tone: "bg-muted-foreground/40",
    dot: "bg-muted-foreground/60",
    text: "text-muted-foreground",
  },
];

export const stageMeta = (stage: Stage) =>
  STAGES.find((item) => item.key === stage) ?? STAGES[0];

/** Number of athlete documents in this entry still waiting for an organizer decision. */
export function pendingDocuments(entry: CarnivalRegistration): number {
  return entry.athletes.reduce((count, athlete) => {
    const reviews = [
      athlete.ageProofKey ? athlete.ageProofReview : undefined,
      athlete.guardianConsentKey ? athlete.guardianConsentReview : undefined,
    ];
    return (
      count +
      reviews.filter(
        (review) =>
          review && PENDING_DOC_STATUSES.includes(review.status || "pending"),
      ).length
    );
  }, 0);
}

/* ------------------------------------------------------------------ */
/* Event timeline                                                      */
/* ------------------------------------------------------------------ */

/** `key` maps to the `milestone.*` and `countdown.*` translation keys. */
export type Milestone = { key: string; at: number };
export type Phase = "upcoming" | "open" | "closed" | "live" | "concluded";

/** Date-only values are interpreted in IST, like the rest of the Sports Fest UI. */
function instant(value: string | undefined, endOfDay = false): number | null {
  if (!value) return null;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T${endOfDay ? "23:59:59" : "00:00:00"}+05:30`
    : value;
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : time;
}

export function eventMilestones(event: PublicCarnival["event"]): Milestone[] {
  const items: Array<Omit<Milestone, "at"> & { at: number | null }> = [
    {
      key: "opens",
      at: instant(event.registration?.opensAt),
    },
    {
      key: "closes",
      at: instant(event.registration?.closesAt, true),
    },
    {
      key: "start",
      at: instant(event.dates?.start),
    },
    {
      key: "end",
      at: instant(event.dates?.end, true),
    },
  ];
  return items
    .filter((item): item is Milestone => item.at !== null)
    .sort((a, b) => a.at - b.at);
}

export function eventPhase(
  event: PublicCarnival["event"],
  now: number,
): { phase: Phase; next?: Milestone } {
  const milestones = eventMilestones(event);
  const at = (key: string) => milestones.find((m) => m.key === key)?.at;
  const next = milestones.find((m) => m.at > now);
  const start = at("start");
  const end = at("end");
  const opens = at("opens");
  const closes = at("closes");
  const backendStatus = event.registration?.status?.toLowerCase();

  // The backend decides the stage. Dates are only used for the countdown.
  if (event.stage) {
    const phaseByStage: Record<string, Phase> = {
      registration_not_started: "upcoming",
      registration_open: "open",
      registration_closed: "closed",
      event_running: "live",
      event_over: "concluded",
      archived: "concluded",
    };
    return { phase: phaseByStage[event.stage] ?? "closed", next };
  }

  if (start !== undefined && end !== undefined && now >= start && now <= end)
    return { phase: "live", next };
  if (end !== undefined && now > end)
    return { phase: "concluded", next };
  // The backend's registration status wins over the dates when it is explicit.
  if (backendStatus === "closed")
    return { phase: "closed", next };
  if (
    backendStatus === "open" ||
    ((opens === undefined || now >= opens) &&
      closes !== undefined &&
      now < closes)
  )
    return { phase: "open", next };
  if (opens !== undefined && now < opens)
    return { phase: "upcoming", next };
  return { phase: "closed", next };
}

/**
 * The countdown that belongs to the current stage: opens (before registration),
 * closes (while open), start (once closed), end (while running). Nothing after
 * the event. If the date is already past (a stage forced away from the dates),
 * there is no countdown rather than a misleading one.
 */
export function stageCountdown(
  event: PublicCarnival["event"],
  now: number,
): Milestone | undefined {
  const keyByStage: Record<string, string> = {
    registration_not_started: "opens",
    registration_open: "closes",
    registration_closed: "start",
    event_running: "end",
  };
  const key = event.stage ? keyByStage[event.stage] : undefined;
  if (!key) return undefined;
  const milestone = eventMilestones(event).find((item) => item.key === key);
  return milestone && milestone.at > now ? milestone : undefined;
}

/** Re-renders on an interval so countdowns stay current without a page refresh. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function countdownParts(ms: number) {
  const total = Math.max(0, Math.floor(ms / 60_000));
  return {
    days: Math.floor(total / 1440),
    hours: Math.floor((total % 1440) / 60),
    minutes: total % 60,
  };
}

export function relativeTime(
  value: string,
  now: number,
  locale = "en-IN",
  justNow = "just now",
): string {
  const time = Date.parse(value);
  if (Number.isNaN(time)) return "—";
  const seconds = Math.round((time - now) / 1000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of units)
    if (Math.abs(seconds) >= size)
      return format.format(Math.round(seconds / size), unit);
  return justNow;
}

/* ------------------------------------------------------------------ */
/* Sport identity                                                      */
/* ------------------------------------------------------------------ */

const SPORT_ICONS: Record<string, LucideIcon> = {
  cricket: CircleDot,
  football: Goal,
  basketball: Dribbble,
  tennis: Volleyball,
  kho: Footprints,
  chess: Crown,
  archery: Target,
  tt: Medal,
  badminton: Feather,
  volleyball: Volleyball,
  kabaddi: Swords,
  trophy: Trophy,
};

export function sportIcon(icon?: string): LucideIcon {
  return (icon && SPORT_ICONS[icon.toLowerCase()]) || Trophy;
}

const TONES = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

/** Stable color per sport, based on its position in the published sport list. */
export function sportTone(sports: PublicCarnival["sports"], name: string) {
  const index = sports.findIndex((sport) => sport.name === name);
  return TONES[(index < 0 ? 0 : index) % TONES.length];
}

/* ------------------------------------------------------------------ */
/* Things an organizer can act on                                      */
/* ------------------------------------------------------------------ */

/** Used by the overview numbers and as a filter on the registrations list. */
export const QUICK_FILTERS = ["review", "docs", "due"] as const;
export type Quick = (typeof QUICK_FILTERS)[number];

/** An active entry the backend reports as still lacking documents. Older backends report nothing. */
export const missingDocs = (entry: CarnivalRegistration) =>
  stageOf(entry) !== "closed" &&
  (entry.raw.evidence as { complete?: boolean } | undefined)?.complete === false;

export const feeDue = (entry: CarnivalRegistration) =>
  stageOf(entry) !== "closed" && !feeCleared(entry);

export const matchesQuick = (entry: CarnivalRegistration, quick: Quick | "") =>
  !quick ||
  (quick === "review"
    ? stageOf(entry) === "review"
    : quick === "docs"
      ? missingDocs(entry)
      : feeDue(entry));

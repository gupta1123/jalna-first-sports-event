/**
 * The organizer's work, grouped by what is happening: nobody registered yet, entries coming in,
 * registration closed (make the draws), event running or over (enter the scores).
 * Pure rules only, so each one can be tested without a screen.
 */
import { drawBlocker, drawReadiness, drawStatus, hasTimetable, playableCount, resultCount, type DrawStatus } from "../../components/carnival/draw-state.ts";
import { drawMatches, type DrawMatch } from "./draws.ts";
import type { JsonRecord } from "./types.ts";

export type Mode = "empty" | "open" | "closed" | "live" | "over";

/** Which of the five situations the organizer is in. */
export function eventMode(stage: string | undefined, activeEntries: number): Mode {
  switch (stage) {
    case "registration_not_started":
      return "empty";
    case "registration_closed":
      return "closed";
    case "event_running":
      return "live";
    case "event_over":
    case "archived":
      return "over";
    default:
      return activeEntries > 0 ? "open" : "empty";
  }
}

export type FlowEntry = { id: string; event: string; reviewStatus: string; registrationStatus: string; paymentStatus: string; fee: number; createdAt?: string };

const GONE = ["withdrawn", "rejected", "expired", "cancelled"];
export const isActive = (entry: FlowEntry) => entry.reviewStatus !== "rejected" && !GONE.includes(entry.registrationStatus);
export const needsReview = (entry: FlowEntry) => isActive(entry) && entry.reviewStatus !== "approved";

/** Entries waiting for a decision, oldest first. */
export function reviewQueue(entries: FlowEntry[], event?: string): string[] {
  return entries
    .filter((entry) => needsReview(entry) && (!event || entry.event === event))
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""))
    .map((entry) => entry.id);
}

/** The entry to open after this one is decided or skipped. Wraps round; nothing when no other is left. */
export function nextInQueue(queue: string[], currentId: string): string | undefined {
  const at = queue.indexOf(currentId);
  const rest = queue.filter((id) => id !== currentId);
  return rest[Math.max(at, 0)] ?? rest[0];
}

/* ---------- One line per category ---------- */

export type RowAction = "review" | "payment" | "make" | "times" | "publish" | "scores" | "done" | "few" | "manual" | "none";

export interface CategoryRow {
  event: string;
  players: number;
  ready: number;
  review: number;
  unpaid: number;
  status: DrawStatus;
  action: RowAction;
  hasDraw: boolean;
  published: boolean;
  played: number;
  total: number;
}

/** What the organizer should do next for one category, and the numbers to show beside it. */
export function categoryRow(event: string, entries: FlowEntry[], bracket: JsonRecord | undefined, manual: boolean): CategoryRow {
  const own = entries.filter((entry) => entry.event === event);
  const live = own.filter((entry) => entry.registrationStatus !== "withdrawn");
  const readiness = drawReadiness(own);
  const matches = bracket ? drawMatches(bracket) : [];
  const published = bracket?.published === true;
  const timed = hasTimetable(matches);
  const total = playableCount(matches);
  const played = resultCount(matches);
  const blocker = drawBlocker(readiness);
  let action: RowAction;
  if (manual) action = "manual";
  else if (bracket) action = !timed ? "times" : !published ? "publish" : played < total ? "scores" : "done";
  else if (live.length === 0) action = "none";
  else if (blocker === "review") action = "review";
  else if (blocker === "payment") action = "payment";
  else if (blocker === "few" || blocker === "many") action = "few";
  else action = "make";
  return {
    event,
    players: live.length,
    ready: readiness.eligible,
    review: readiness.review,
    unpaid: readiness.unpaid,
    status: drawStatus({ manual, hasDraw: Boolean(bracket), published, readiness, entryCount: live.length }),
    action,
    hasDraw: Boolean(bracket),
    published,
    played,
    total,
  };
}

/** Does this row still ask something of the organizer? */
export const rowNeedsWork = (row: CategoryRow) => !["none", "manual", "done"].includes(row.action);

/* ---------- Scores ---------- */

export interface ScoreItem {
  event: string;
  match: DrawMatch;
  /** Every match of the same draw, which the result panel needs to say what a change would remove. */
  all: DrawMatch[];
  at: number;
}

/** The date in Jalna (IST) as YYYY-MM-DD. */
export const istDay = (ms: number) => new Date(ms + 19_800_000).toISOString().slice(0, 10);

/** Every real match of every published or unpublished draw, with its time as a number (NaN when not set). */
export function scoreItems(brackets: JsonRecord[], names: Record<string, string> = {}): ScoreItem[] {
  return brackets.flatMap((bracket) => {
    const all = drawMatches(bracket, names);
    return all.filter((match) => !match.bye).map((match) => ({ event: String(bracket.event ?? ""), match, all, at: Date.parse(match.scheduledAt) }));
  });
}

const byTime = (a: ScoreItem, b: ScoreItem) => (Number.isNaN(a.at) ? 1 : Number.isNaN(b.at) ? -1 : a.at - b.at);

/**
 * toScore: both players known, no result yet, and due today or earlier.
 * upcoming: both known, no result, due later or without a time.
 * waiting: still waiting for earlier matches to say who plays.
 * done: has a result.
 */
export function scoreSections(items: ScoreItem[], now: number) {
  const today = istDay(now);
  const done = items.filter((item) => item.match.winner).sort((a, b) => byTime(b, a));
  const open = items.filter((item) => !item.match.winner);
  const waiting = open.filter((item) => !item.match.a.id || !item.match.b.id);
  const known = open.filter((item) => item.match.a.id && item.match.b.id);
  const toScore = known.filter((item) => !Number.isNaN(item.at) && istDay(item.at) <= today).sort(byTime);
  const upcoming = known.filter((item) => !toScore.includes(item)).sort(byTime);
  return { toScore, upcoming, waiting, done };
}

/** Who won the final, or an empty string while it is still to be played. */
export function champion(bracket: JsonRecord): string {
  const matches = drawMatches(bracket).filter((match) => !match.bye);
  if (!matches.length) return "";
  const last = Math.max(...matches.map((match) => match.round));
  const final = matches.find((match) => match.round === last);
  if (!final?.winner) return "";
  return final.winner === final.a.id ? final.a.name : final.b.name;
}

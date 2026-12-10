/** Pure rules for the draws page. They mirror the server so the page can explain things before you click. */
import type { DrawMatch } from "../../lib/carnival/draws.ts";

type Entry = { reviewStatus: string; registrationStatus: string; paymentStatus: string; fee: number };

export type Readiness = { eligible: number; review: number; unpaid: number };
export type Blocker = "review" | "payment" | "few" | "many";
export type DrawStatus = "published" | "draft" | "ready" | "review" | "payment" | "waiting" | "empty" | "manual";

export function drawReadiness(entries: Entry[]): Readiness {
  const live = entries.filter((e) => e.registrationStatus !== "withdrawn");
  const approved = live.filter((e) => e.reviewStatus === "approved");
  const settled = (e: Entry) => e.fee === 0 || e.paymentStatus === "paid";
  return {
    eligible: approved.filter(settled).length,
    review: live.filter((e) => e.reviewStatus === "pending_review").length,
    unpaid: approved.filter((e) => !settled(e)).length,
  };
}

/**
 * The first thing stopping a draw from being generated, or null when it can be.
 * Two eligible entries are enough: anyone still waiting for review or payment is simply left out of this draw.
 * Pending entries are only named as the blocker when they are why there are too few players.
 */
export function drawBlocker(r: Readiness): Blocker | null {
  if (r.eligible > 128) return "many";
  if (r.eligible >= 2) return null;
  if (r.review > 0) return "review";
  if (r.unpaid > 0) return "payment";
  return "few";
}

export function drawStatus(input: { manual: boolean; published?: boolean; hasDraw: boolean; readiness: Readiness; entryCount?: number }): DrawStatus {
  if (input.hasDraw) return input.published ? "published" : "draft";
  if (input.manual) return "manual";
  if (input.entryCount === 0) return "empty";
  const blocker = drawBlocker(input.readiness);
  if (blocker === "review" || blocker === "payment") return blocker;
  return blocker ? "waiting" : "ready";
}

export const hasTimetable = (matches: DrawMatch[]) => matches.every((m) => m.bye || m.winner || m.scheduledAt);
export const resultCount = (matches: DrawMatch[]) => matches.filter((m) => !m.bye && m.winner).length;
export const playableCount = (matches: DrawMatch[]) => matches.filter((m) => !m.bye).length;

/** How many LATER results disappear if this match gets this winner ("" removes the result). */
export function laterResultsRemoved(matches: DrawMatch[], round: number, match: number, winner: string): number {
  const rounds: Array<Array<{ a: string; b: string; winner: string }>> = [];
  for (const m of matches) {
    (rounds[m.round] ??= [])[m.match] = { a: m.a.id, b: m.b.id, winner: m.winner };
  }
  const target = rounds[round]?.[match];
  if (!target) return 0;
  target.winner = winner;
  let removed = 0;
  for (let r = round + 1; r < rounds.length; r++) {
    rounds[r].forEach((next, i) => {
      const a = rounds[r - 1][i * 2]?.winner ?? "";
      const b = rounds[r - 1][i * 2 + 1]?.winner ?? "";
      if (next.a !== a || next.b !== b) {
        if (next.winner) removed++;
        Object.assign(next, { a, b, winner: "" });
      }
    });
  }
  return removed;
}

export type RoundName = { key: "final" | "semi" | "quarter" | "round"; count: number };
export function roundName(round: number, total: number): RoundName {
  const fromEnd = total - 1 - round;
  return { key: fromEnd === 0 ? "final" : fromEnd === 1 ? "semi" : fromEnd === 2 ? "quarter" : "round", count: round + 1 };
}

/** Entries that go into the draw: approved, and paid when there is a fee. */
export function drawEntrants<T extends Entry>(entries: T[]): T[] {
  return entries.filter(
    (e) =>
      e.registrationStatus !== "withdrawn" &&
      e.reviewStatus === "approved" &&
      (e.fee === 0 || e.paymentStatus === "paid"),
  );
}

/** How a knockout of this many entries starts: real matches in round 1, and places that go straight through. */
export function bracketShape(entries: number): { matches: number; byes: number; rounds: number } {
  if (entries < 2) return { matches: 0, byes: 0, rounds: 0 };
  let size = 2;
  while (size < entries) size *= 2;
  return { matches: entries - size / 2, byes: size - entries, rounds: Math.log2(size) };
}

/** The earliest and latest match times of a timetabled draw, as timestamps, or null. */
export function timetableSpan(matches: DrawMatch[]): { from: number; to: number; count: number } | null {
  const times = matches.filter((m) => !m.bye).map((m) => Date.parse(m.scheduledAt)).filter((t) => !Number.isNaN(t));
  return times.length ? { from: Math.min(...times), to: Math.max(...times), count: times.length } : null;
}

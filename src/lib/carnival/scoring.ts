import type { ScoreData } from "./draws.ts";
import type { Scoring } from "./types.ts";

/** The usual scoring for a sport when the server has not said (an older server). Matches the backend. */
export function scoringFor(sport?: { name?: string; scoring?: Scoring }): Scoring {
  if (sport?.scoring) return sport.scoring;
  if (sport?.name === "Table Tennis") return { type: "sets", bestOf: 5 };
  if (sport?.name === "Lawn Tennis") return { type: "sets", bestOf: 3 };
  if (sport?.name === "Chess") return { type: "result" };
  return { type: "points" };
}

/** What the organizer has typed. Numbers stay as text so a half-typed score is not rewritten. */
export interface ScoreForm {
  sets: [string, string][];
  points: [string, string];
  /** Cricket only. */
  wickets: [string, string];
  overs: [string, string];
  /** Settles a level score: penalties, a shoot-off, a super over. */
  tiebreak: [string, string];
  note: string;
  walkover: boolean;
}

export function formFrom(scoring: Scoring, data: ScoreData | null): ScoreForm {
  const sets = data?.sets?.map(([a, b]) => [String(a), String(b)] as [string, string]) ?? [];
  return {
    sets: sets.length ? sets : scoring.type === "sets" ? [["", ""]] : [],
    points: data?.points ? [String(data.points[0]), String(data.points[1])] : ["", ""],
    wickets: data?.wickets ? [String(data.wickets[0]), String(data.wickets[1])] : ["", ""],
    overs: data?.overs ? [String(data.overs[0]), String(data.overs[1])] : ["", ""],
    tiebreak: data?.tiebreak ? [String(data.tiebreak[0]), String(data.tiebreak[1])] : ["", ""],
    note: data?.note ?? "",
    walkover: data?.walkover === true,
  };
}

const num = (text: string) => (/^\d{1,3}$/.test(text.trim()) ? Number(text) : null);

export type ScoreCheck = { ok: true; winner: "a" | "b" | null; data: ScoreData } | { ok: false; error: string };

/**
 * Works out the winner from what was typed, the same way the server will, so the panel can say what is wrong
 * before saving. `chosen` is the organizer's own pick, needed only when the score cannot decide it.
 */
export function checkScore(scoring: Scoring, form: ScoreForm, chosen: "a" | "b" | null): ScoreCheck {
  const note = form.note.trim();
  const base: ScoreData = note ? { note } : {};
  if (form.walkover) return chosen ? { ok: true, winner: chosen, data: { ...base, walkover: true } } : { ok: false, error: "walkover" };
  if (scoring.type === "result") return chosen ? { ok: true, winner: chosen, data: base } : { ok: false, error: "winner" };
  if (scoring.type === "sets") {
    const sets: [number, number][] = [];
    for (const [x, y] of form.sets) {
      if (!x.trim() && !y.trim()) continue;
      const a = num(x);
      const b = num(y);
      if (a === null || b === null) return { ok: false, error: "setNumbers" };
      if (a === b) return { ok: false, error: "setLevel" };
      sets.push([a, b]);
    }
    if (!sets.length) return { ok: false, error: "setNone" };
    const won = [0, 0];
    for (const [a, b] of sets) won[a > b ? 0 : 1]++;
    if (won[0] === won[1]) return { ok: false, error: "setsLevel" };
    const need = Math.ceil(scoring.bestOf / 2);
    if (sets.length > scoring.bestOf || Math.max(...won) > need) return { ok: false, error: "setsTooMany" };
    if (Math.max(...won) < need && !note) return { ok: false, error: "setsShort" };
    return { ok: true, winner: won[0] > won[1] ? "a" : "b", data: { ...base, sets } };
  }
  const a = num(form.points[0]);
  const b = num(form.points[1]);
  if (a === null || b === null) return { ok: false, error: "points" };
  // Wickets and overs (cricket) are optional, but a half-filled pair is a mistake.
  const extras: ScoreData = {};
  const wA = form.wickets[0].trim();
  const wB = form.wickets[1].trim();
  if (wA || wB) {
    const x = /^\d{1,2}$/.test(wA) ? Number(wA) : NaN;
    const y = /^\d{1,2}$/.test(wB) ? Number(wB) : NaN;
    if (!(x <= 20) || !(y <= 20)) return { ok: false, error: "wickets" };
    extras.wickets = [x, y];
  }
  const oA = form.overs[0].trim();
  const oB = form.overs[1].trim();
  if (oA || oB) {
    const valid = (v: string) => /^\d{1,2}(\.[0-5])?$/.test(v);
    if (!valid(oA) || !valid(oB)) return { ok: false, error: "overs" };
    extras.overs = [Number(oA), Number(oB)];
  }
  const tA = form.tiebreak[0].trim();
  const tB = form.tiebreak[1].trim();
  if (a === b && (tA || tB)) {
    const x = num(tA);
    const y = num(tB);
    if (x === null || y === null) return { ok: false, error: "tiebreakNumbers" };
    if (x === y) return { ok: false, error: "tiebreakLevel" };
    return { ok: true, winner: x > y ? "a" : "b", data: { ...base, points: [a, b], ...extras, tiebreak: [x, y] } };
  }
  if (a === b) {
    if (!chosen) return { ok: false, error: "tie" };
    if (!note) return { ok: false, error: "tieNote" };
    return { ok: true, winner: chosen, data: { ...base, points: [a, b], ...extras } };
  }
  const leader = a > b ? "a" : "b";
  if (chosen && chosen !== leader && !note) return { ok: false, error: "fewer" };
  return { ok: true, winner: chosen ?? leader, data: { ...base, points: [a, b], ...extras } };
}

/** The same scoring with a shorter or longer match, for categories that do not play the sport's usual length. */
export function withBestOf(scoring: Scoring, bestOf: number | undefined): Scoring {
  return scoring.type === "sets" && bestOf && bestOf % 2 === 1 && bestOf >= 1 && bestOf <= 7 ? { type: "sets", bestOf } : scoring;
}

/** The match lengths worth offering: 1, 3, 5 up to what the sport usually plays (at least best of 3). */
export function bestOfChoices(scoring: Scoring, current: number): number[] {
  if (scoring.type !== "sets") return [];
  const top = Math.max(scoring.bestOf, current, 3);
  return Array.from({ length: Math.ceil(top / 2) }, (_, i) => i * 2 + 1);
}

/**
 * A gentle hint, never a block: a Table Tennis game ends at 11 with a 2-point lead. Other age groups or formats can
 * differ, so the server does not enforce it and neither does this.
 */
export function scoreWarning(sportName: string, scoring: Scoring, form: ScoreForm): string | null {
  if (sportName !== "Table Tennis" || scoring.type !== "sets" || form.walkover) return null;
  for (const [x, y] of form.sets) {
    const a = num(x);
    const b = num(y);
    if (a === null || b === null || a === b) continue;
    const high = Math.max(a, b);
    const low = Math.min(a, b);
    if (high < 11 || (high === 11 && high - low < 2) || (high > 11 && high - low !== 2)) return `${a}-${b}`;
  }
  return null;
}

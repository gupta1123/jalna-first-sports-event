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
  note: string;
  walkover: boolean;
}

export function formFrom(scoring: Scoring, data: ScoreData | null): ScoreForm {
  const sets = data?.sets?.map(([a, b]) => [String(a), String(b)] as [string, string]) ?? [];
  return {
    sets: sets.length ? sets : scoring.type === "sets" ? [["", ""]] : [],
    points: data?.points ? [String(data.points[0]), String(data.points[1])] : ["", ""],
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
  if (a === b) {
    if (!chosen) return { ok: false, error: "tie" };
    if (!note) return { ok: false, error: "tieNote" };
    return { ok: true, winner: chosen, data: { ...base, points: [a, b] } };
  }
  const leader = a > b ? "a" : "b";
  if (chosen && chosen !== leader && !note) return { ok: false, error: "fewer" };
  return { ok: true, winner: chosen ?? leader, data: { ...base, points: [a, b] } };
}

import { objectList, record, textValue } from "./model.ts";
import type { JsonRecord } from "./types.ts";

/** The structured score of a played match. Older results have only the text. */
export interface ScoreData {
  sets?: [number, number][];
  points?: [number, number];
  /** Cricket: wickets lost and overs faced by each side. */
  wickets?: [number, number];
  overs?: [number, number];
  /** What settled a level score: a penalty shoot-out, a shoot-off, a super over. */
  tiebreak?: [number, number];
  note?: string;
  walkover?: boolean;
}

export interface DrawMatch {
  round: number;
  match: number;
  a: { id: string; name: string };
  b: { id: string; name: string };
  winner: string;
  score: string;
  scoreData: ScoreData | null;
  scheduledAt: string;
  court: string;
  /** A first-round place with no opponent: the player goes straight through. */
  bye: boolean;
}

const pair = (value: unknown): [number, number] | null =>
  Array.isArray(value) && value.length === 2 && value.every((n) => Number.isInteger(n) && n >= 0) ? [value[0], value[1]] : null;

export function scoreDataOf(value: unknown): ScoreData | null {
  const data = record(value);
  const sets = Array.isArray(data.sets) ? data.sets.map(pair).filter((s): s is [number, number] => s !== null) : [];
  const points = pair(data.points);
  const wickets = pair(data.wickets);
  const tiebreak = pair(data.tiebreak);
  const overs = Array.isArray(data.overs) && data.overs.length === 2 && data.overs.every((n) => typeof n === "number" && n >= 0) ? ([data.overs[0], data.overs[1]] as [number, number]) : null;
  const note = textValue(data.note);
  const walkover = data.walkover === true;
  if (!sets.length && !points && !note && !walkover) return null;
  return { ...(sets.length ? { sets } : {}), ...(points ? { points } : {}), ...(wickets ? { wickets } : {}), ...(overs ? { overs } : {}), ...(tiebreak ? { tiebreak } : {}), ...(note ? { note } : {}), ...(walkover ? { walkover } : {}) };
}

export function drawMatches(
  bracket: JsonRecord,
  names: Record<string, string> = {},
): DrawMatch[] {
  const rounds = Array.isArray(bracket.rounds) ? bracket.rounds : [];
  // The draw carries its entrants' names; the public page has nothing else to go on.
  const known: Record<string, string> = {
    ...Object.fromEntries(
      objectList(bracket.entries)
        .map((item) => [textValue(item.id), textValue(item.name)])
        .filter(([id, name]) => id && name),
    ),
    ...names,
  };
  const entry = (value: unknown) => {
    const item = record(value);
    const id =
      typeof value === "string"
        ? value
        : textValue(item.id, item.registrationId, item.entryId);
    return {
      id,
      name:
        textValue(item.name, item.label, known[id]) || id || "To be decided",
    };
  };
  return rounds.flatMap((round, roundIndex) => {
    const matches = Array.isArray(round) ? round : record(round).matches;
    return objectList(matches).map((match, matchIndex) => {
      const participants = Array.isArray(match.participants)
        ? match.participants
        : Array.isArray(match.entries)
          ? match.entries
          : [];
      const schedule = record(match.schedule);
      return {
        round: roundIndex,
        match: matchIndex,
        a: entry(match.a ?? match.home ?? participants[0]),
        b: entry(match.b ?? match.away ?? participants[1]),
        winner:
          typeof match.winner === "string"
            ? match.winner
            : textValue(record(match.winner).id),
        score: textValue(match.score, match.note),
        scoreData: scoreDataOf(match.scoreData),
        scheduledAt: textValue(
          match.scheduledAt,
          match.startsAt,
          match.time,
          schedule.startsAt,
        ),
        court: textValue(match.court, schedule.court),
        bye: match.bye === true,
      };
    });
  });
}

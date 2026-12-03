import type { DrawMatch } from "./draws.ts";

export type MyFixture = {
  /** none: not in this draw. upcoming: next match is set. waiting: next match needs an earlier result. out: knocked out. champion: won the final. */
  status: "none" | "upcoming" | "waiting" | "out" | "champion";
  match?: DrawMatch;
  /** The other side of `match`, empty while it is still to be decided. */
  opponent: string;
  /** The round the status is about, and how many rounds the draw has. */
  round: number;
  totalRounds: number;
  /** The entry had a place in round 1 with no opponent. */
  hadBye: boolean;
};

/** What one person's entry (or entries) is doing in a draw: the next match, or how it ended. */
export function myFixture(matches: DrawMatch[], mine: Set<string>): MyFixture {
  const totalRounds = matches.length ? Math.max(...matches.map((m) => m.round)) + 1 : 0;
  const has = (m: DrawMatch) => mine.has(m.a.id) || mine.has(m.b.id);
  const own = matches.filter(has).sort((a, b) => a.round - b.round || a.match - b.match);
  const empty: MyFixture = { status: "none", opponent: "", round: 0, totalRounds, hadBye: false };
  if (!own.length) return empty;
  const hadBye = own.some((m) => m.bye);
  const playable = own.filter((m) => !m.bye);
  const current = playable.find((m) => !m.winner);
  const otherSide = (m: DrawMatch) => {
    const other = mine.has(m.a.id) ? m.b : m.a;
    return other.id ? other.name : "";
  };
  if (current)
    return {
      status: current.a.id && current.b.id ? "upcoming" : "waiting",
      match: current,
      opponent: otherSide(current),
      round: current.round,
      totalRounds,
      hadBye,
    };
  const last = playable[playable.length - 1];
  if (!last) return { ...empty, status: "waiting", round: own[0].round, hadBye };
  const won = mine.has(last.winner);
  return {
    status: won && last.round === totalRounds - 1 ? "champion" : "out",
    match: last,
    opponent: otherSide(last),
    round: last.round,
    totalRounds,
    hadBye,
  };
}

import test from "node:test";
import assert from "node:assert/strict";
import { drawMatches, scoreDataOf } from "../src/lib/carnival/draws.ts";
import { checkScore, formFrom, scoringFor } from "../src/lib/carnival/scoring.ts";

const sets3 = { type: "sets", bestOf: 3 };
const form = (over = {}) => ({ sets: [["", ""]], points: ["", ""], wickets: ["", ""], overs: ["", ""], tiebreak: ["", ""], note: "", walkover: false, ...over });
const err = (scoring, f, chosen = null) => { const r = checkScore(scoring, f, chosen); assert.equal(r.ok, false); return r.error; };

test("the usual scoring for each sport, when the server does not say", () => {
  assert.deepEqual(scoringFor({ name: "Table Tennis" }), { type: "sets", bestOf: 5 });
  assert.deepEqual(scoringFor({ name: "Chess" }), { type: "result" });
  assert.deepEqual(scoringFor({ name: "Football" }), { type: "points" });
  assert.deepEqual(scoringFor({ name: "Chess", scoring: { type: "points" } }), { type: "points" });
  assert.deepEqual(scoringFor(undefined), { type: "points" });
});
test("sets: the winner comes from the sets", () => {
  const r = checkScore(sets3, form({ sets: [["11", "4"], ["9", "11"], ["11", "7"]] }), null);
  assert.deepEqual([r.ok, r.winner, r.data.sets], [true, "a", [[11, 4], [9, 11], [11, 7]]]);
  assert.equal(checkScore(sets3, form({ sets: [["3", "11"], ["5", "11"]] }), null).winner, "b");
  assert.equal(checkScore(sets3, form({ sets: [["11", "4"], ["", ""], ["11", "9"]] }), null).winner, "a", "blank rows are ignored");
});
test("sets: mistakes are explained before saving", () => {
  assert.equal(err(sets3, form()), "setNone");
  assert.equal(err(sets3, form({ sets: [["11", ""]] })), "setNumbers");
  assert.equal(err(sets3, form({ sets: [["11", "11"]] })), "setLevel");
  assert.equal(err(sets3, form({ sets: [["11", "4"], ["4", "11"]] })), "setsLevel");
  assert.equal(err(sets3, form({ sets: [["11", "4"], ["11", "5"], ["11", "6"]] })), "setsTooMany");
  assert.equal(err(sets3, form({ sets: [["11", "4"]] })), "setsShort");
  assert.equal(checkScore(sets3, form({ sets: [["11", "4"]], note: "retired" }), null).winner, "a");
});
test("points: higher score wins, a tie needs a pick and a note", () => {
  const p = { type: "points" };
  assert.equal(checkScore(p, form({ points: ["3", "1"] }), null).winner, "a");
  assert.equal(checkScore(p, form({ points: ["0", "2"] }), null).winner, "b");
  assert.equal(err(p, form({ points: ["", "2"] })), "points");
  assert.equal(err(p, form({ points: ["2", "2"] })), "tie");
  assert.equal(err(p, form({ points: ["2", "2"] }), "b"), "tieNote");
  assert.equal(checkScore(p, form({ points: ["2", "2"], note: "penalties" }), "b").winner, "b");
  assert.equal(err(p, form({ points: ["3", "1"] }), "b"), "fewer");
});
test("result only and walkover", () => {
  assert.equal(err({ type: "result" }, form()), "winner");
  assert.equal(checkScore({ type: "result" }, form(), "b").winner, "b");
  assert.equal(err(sets3, form({ walkover: true })), "walkover");
  const w = checkScore(sets3, form({ walkover: true }), "a");
  assert.deepEqual([w.ok, w.winner, w.data.walkover], [true, "a", true]);
});
test("the form starts from a recorded score", () => {
  assert.deepEqual(formFrom(sets3, { sets: [[11, 4]], note: "x" }).sets, [["11", "4"]]);
  assert.deepEqual(formFrom(sets3, null).sets, [["", ""]]);
  assert.deepEqual(formFrom({ type: "points" }, { points: [3, 1] }).points, ["3", "1"]);
  assert.deepEqual(formFrom({ type: "points" }, null).sets, []);
});
test("scoreData read from a draw", () => {
  assert.equal(scoreDataOf(undefined), null);
  assert.equal(scoreDataOf({ type: "sets" }), null);
  assert.deepEqual(scoreDataOf({ sets: [[11, 4], "bad", [1]], note: "n" }), { sets: [[11, 4]], note: "n" });
  assert.deepEqual(scoreDataOf({ points: [3, 1], walkover: true }), { points: [3, 1], walkover: true });
  const ms = drawMatches({ entries: [{ id: "a", name: "A" }, { id: "b", name: "B" }], rounds: [[{ a: "a", b: "b", winner: "a", score: "3-1", scoreData: { points: [3, 1] } }]] });
  assert.deepEqual(ms[0].scoreData, { points: [3, 1] });
});

import { bestOfChoices, scoreWarning, withBestOf } from "../src/lib/carnival/scoring.ts";

test("a category can play a shorter match than the sport usually does", () => {
  const tt = { type: "sets", bestOf: 5 };
  const short = withBestOf(tt, 3);
  assert.deepEqual(short, { type: "sets", bestOf: 3 });
  const form = { sets: [["11", "5"], ["11", "7"]], points: ["", ""], wickets: ["", ""], overs: ["", ""], tiebreak: ["", ""], note: "", walkover: false };
  assert.equal(checkScore(tt, form, null).ok, false);
  const ok = checkScore(short, form, null);
  assert.equal(ok.ok, true);
  assert.equal(ok.winner, "a");
  assert.deepEqual(withBestOf({ type: "points" }, 3), { type: "points" });
  assert.deepEqual(withBestOf(tt, 4), tt);
  assert.deepEqual(withBestOf(tt, undefined), tt);
});

test("match length choices go up to what the sport usually plays", () => {
  assert.deepEqual(bestOfChoices({ type: "sets", bestOf: 5 }, 5), [1, 3, 5]);
  assert.deepEqual(bestOfChoices({ type: "sets", bestOf: 3 }, 3), [1, 3]);
  assert.deepEqual(bestOfChoices({ type: "points" }, 3), []);
});

test("a Table Tennis game that cannot happen is flagged, never blocked", () => {
  const tt = { type: "sets", bestOf: 5 };
  const form = (...sets) => ({ sets, points: ["", ""], note: "", walkover: false });
  assert.equal(scoreWarning("Table Tennis", tt, form(["11", "5"], ["11", "9"])), null);
  assert.equal(scoreWarning("Table Tennis", tt, form(["13", "11"])), null);
  assert.equal(scoreWarning("Table Tennis", tt, form(["11", "10"])), "11-10");
  assert.equal(scoreWarning("Table Tennis", tt, form(["15", "3"])), "15-3");
  assert.equal(scoreWarning("Table Tennis", tt, form(["9", "7"])), "9-7");
  assert.equal(scoreWarning("Lawn Tennis", { type: "sets", bestOf: 3 }, form(["6", "4"])), null);
  assert.equal(scoreWarning("Table Tennis", tt, form(["", ""])), null);
});

test("a level score is settled by a tiebreak score, or by picking the winner with a note", () => {
  const pts = { type: "points" };
  const form = (points, tiebreak = ["", ""], extra = {}) => ({ sets: [], points, wickets: ["", ""], overs: ["", ""], tiebreak, note: "", walkover: false, ...extra });
  const won = checkScore(pts, form(["1", "1"], ["4", "3"]), null);
  assert.equal(won.ok, true);
  assert.equal(won.winner, "a");
  assert.deepEqual(won.data, { points: [1, 1], tiebreak: [4, 3] });
  assert.equal(checkScore(pts, form(["1", "1"], ["2", "5"]), null).winner, "b");
  assert.deepEqual(checkScore(pts, form(["1", "1"], ["3", "3"]), null), { ok: false, error: "tiebreakLevel" });
  assert.deepEqual(checkScore(pts, form(["1", "1"], ["3", ""]), null), { ok: false, error: "tiebreakNumbers" });
  assert.deepEqual(checkScore(pts, form(["1", "1"]), null), { ok: false, error: "tie" });
  assert.equal(checkScore(pts, form(["1", "1"], ["", ""], { note: "penalties" }), "b").winner, "b");
  // a tiebreak typed for a score that is not level is ignored, as the server would refuse it
  assert.equal(checkScore(pts, form(["2", "1"], ["4", "3"]), null).winner, "a");
  assert.equal(checkScore(pts, form(["2", "1"], ["4", "3"]), null).data.tiebreak, undefined);
});

test("cricket keeps wickets and overs next to the runs", () => {
  const pts = { type: "points" };
  const form = (extra) => ({ sets: [], points: ["120", "118"], wickets: ["", ""], overs: ["", ""], tiebreak: ["", ""], note: "", walkover: false, ...extra });
  const ok = checkScore(pts, form({ wickets: ["4", "7"], overs: ["6", "5.3"] }), null);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.data, { points: [120, 118], wickets: [4, 7], overs: [6, 5.3] });
  assert.deepEqual(checkScore(pts, form({ wickets: ["4", ""] }), null), { ok: false, error: "wickets" });
  assert.deepEqual(checkScore(pts, form({ wickets: ["4", "99"] }), null), { ok: false, error: "wickets" });
  assert.deepEqual(checkScore(pts, form({ overs: ["6", "5.8"] }), null), { ok: false, error: "overs" });
  assert.deepEqual(checkScore(pts, form({}), null).data, { points: [120, 118] });
});

import test from "node:test";
import assert from "node:assert/strict";
import { drawMatches, scoreDataOf } from "../src/lib/carnival/draws.ts";
import { checkScore, formFrom, scoringFor } from "../src/lib/carnival/scoring.ts";

const sets3 = { type: "sets", bestOf: 3 };
const form = (over = {}) => ({ sets: [["", ""]], points: ["", ""], note: "", walkover: false, ...over });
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

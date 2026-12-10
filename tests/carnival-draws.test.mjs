import test from "node:test";
import assert from "node:assert/strict";
import { drawMatches } from "../src/lib/carnival/draws.ts";
import { bracketShape, drawBlocker, drawEntrants, drawReadiness, drawStatus, timetableSpan, hasTimetable, laterResultsRemoved, resultCount, roundName } from "../src/components/carnival/draw-state.ts";

const m = (a, b, extra = {}) => ({ a, b, winner: null, score: "", time: "", court: "", ...extra });
/** Four players, shaped exactly as the server stores and publishes a draw. */
const bracket = (rounds) => ({ entries: ["A", "B", "C", "D"].map((n) => ({ id: `JSC-${n}`, name: `Player ${n}` })), rounds });
const full = () => bracket([
  [m("JSC-A", "JSC-B", { winner: "JSC-A", time: "2027-01-08T02:00:00.000Z", court: "1" }), m("JSC-C", "JSC-D", { winner: "JSC-C" })],
  [m("JSC-A", "JSC-C", { winner: "JSC-A" })],
]);

test("the public page shows names from the draw itself, never entry codes", () => {
  const [first] = drawMatches(full());
  assert.deepEqual([first.a.name, first.b.name], ["Player A", "Player B"]);
  assert.equal(drawMatches(full(), { "JSC-A": "Renamed" })[0].a.name, "Renamed");
});

test("match times and areas are read from the field the server writes", () => {
  const [first, second] = drawMatches(full());
  assert.equal(first.scheduledAt, "2027-01-08T02:00:00.000Z");
  assert.equal(first.court, "1");
  assert.equal(second.scheduledAt, "");
});

test("byes are flagged and don't count as results or need a time", () => {
  const matches = drawMatches(bracket([[m("JSC-A", null, { bye: true, winner: "JSC-A" })]]));
  assert.equal(matches[0].bye, true);
  assert.equal(resultCount(matches), 0);
  assert.equal(hasTimetable(matches), true);
  assert.equal(hasTimetable(drawMatches(bracket([[m("JSC-A", "JSC-B")]]))), false);
});

test("a correction says how many later results it removes", () => {
  const matches = drawMatches(full());
  assert.equal(laterResultsRemoved(matches, 0, 0, "JSC-B"), 1);
  assert.equal(laterResultsRemoved(matches, 0, 0, ""), 1);
  assert.equal(laterResultsRemoved(matches, 0, 0, "JSC-A"), 0);
  assert.equal(laterResultsRemoved(matches, 1, 0, "JSC-C"), 0);
});

const entry = (reviewStatus, extra = {}) => ({ reviewStatus, registrationStatus: "confirmed_free", paymentStatus: "not_required", fee: 0, ...extra });

test("readiness explains what blocks a draw before anyone clicks", () => {
  const r = drawReadiness([entry("approved"), entry("approved"), entry("pending_review"), entry("approved", { fee: 500, paymentStatus: "pending" }), entry("approved", { fee: 500, paymentStatus: "paid" }), entry("pending_review", { registrationStatus: "withdrawn" }), entry("rejected")]);
  assert.deepEqual(r, { eligible: 3, review: 1, unpaid: 1 });
  // Three eligible players are enough; the pending and unpaid ones are left out.
  assert.equal(drawBlocker(r), null);
  assert.equal(drawBlocker({ eligible: 2, review: 1, unpaid: 1 }), null);
  assert.equal(drawBlocker({ eligible: 1, review: 1, unpaid: 0 }), "review");
  assert.equal(drawBlocker({ eligible: 0, review: 0, unpaid: 1 }), "payment");
  assert.equal(drawBlocker({ eligible: 1, review: 0, unpaid: 0 }), "few");
  assert.equal(drawBlocker({ eligible: 129, review: 0, unpaid: 0 }), "many");
  assert.equal(drawBlocker({ eligible: 2, review: 0, unpaid: 0 }), null);
});

test("each category gets one status; an existing draw wins over everything", () => {
  const readiness = { eligible: 4, review: 0, unpaid: 0 };
  assert.equal(drawStatus({ manual: false, hasDraw: false, readiness }), "ready");
  assert.equal(drawStatus({ manual: true, hasDraw: false, readiness }), "manual");
  assert.equal(drawStatus({ manual: true, hasDraw: true, published: true, readiness }), "published");
  assert.equal(drawStatus({ manual: false, hasDraw: true, published: false, readiness }), "draft");
  assert.equal(drawStatus({ manual: false, hasDraw: false, readiness: { eligible: 0, review: 0, unpaid: 0 } }), "waiting");
});

test("rounds are named from the end", () => {
  assert.deepEqual([0, 1, 2, 3].map((r) => roundName(r, 4).key), ["round", "quarter", "semi", "final"]);
  assert.equal(roundName(0, 1).key, "final");
});

import { myFixture } from "../src/lib/carnival/my-fixtures.ts";
const side = (id) => ({ id, name: id ? id.toUpperCase() : "To be decided" });
const match = (round, i, a, b, extra = {}) => ({ round, match: i, a: side(a), b: side(b), winner: "", score: "", scheduledAt: "", court: "", bye: false, ...extra });

test("a knockout of any size starts with the right shape", () => {
  assert.deepEqual(bracketShape(4), { matches: 2, byes: 0, rounds: 2 });
  assert.deepEqual(bracketShape(5), { matches: 1, byes: 3, rounds: 3 });
  assert.deepEqual(bracketShape(6), { matches: 2, byes: 2, rounds: 3 });
  assert.deepEqual(bracketShape(8), { matches: 4, byes: 0, rounds: 3 });
  assert.deepEqual(bracketShape(1), { matches: 0, byes: 0, rounds: 0 });
});

test("only approved and settled entries go into the draw", () => {
  const e = (review, extra = {}) => ({ reviewStatus: review, registrationStatus: "confirmed_free", paymentStatus: "not_required", fee: 0, ...extra });
  assert.equal(drawEntrants([e("approved"), e("pending_review"), e("approved", { fee: 500, paymentStatus: "pending" }), e("approved", { fee: 500, paymentStatus: "paid" }), e("approved", { registrationStatus: "withdrawn" })]).length, 2);
  assert.equal(drawStatus({ manual: false, hasDraw: false, readiness: { eligible: 0, review: 0, unpaid: 0 }, entryCount: 0 }), "empty");
  assert.equal(drawStatus({ manual: false, hasDraw: false, readiness: { eligible: 1, review: 0, unpaid: 0 }, entryCount: 1 }), "waiting");
});

test("the time span of a timetable", () => {
  assert.equal(timetableSpan([match(0, 0, "a", "b")]), null);
  const span = timetableSpan([match(0, 0, "a", "b", { scheduledAt: "2027-01-08T02:00:00Z" }), match(1, 0, "a", "b", { scheduledAt: "2027-01-08T04:00:00Z" }), match(0, 1, "c", "", { bye: true })]);
  assert.equal(span.count, 2);
  assert.equal(span.to - span.from, 2 * 3600000);
});

test("what a participant is told about their entry in a draw", () => {
  const mine = new Set(["me"]);
  const none = myFixture([match(0, 0, "x", "y")], mine);
  assert.equal(none.status, "none");
  const upcoming = myFixture([match(0, 0, "me", "y"), match(1, 0, "", "")], mine);
  assert.deepEqual([upcoming.status, upcoming.opponent, upcoming.round, upcoming.totalRounds], ["upcoming", "Y", 0, 2]);
  const bye = myFixture([match(0, 0, "me", "", { bye: true }), match(0, 1, "x", "y"), match(1, 0, "me", "")], mine);
  assert.deepEqual([bye.status, bye.hadBye, bye.round, bye.opponent], ["waiting", true, 1, ""]);
  const out = myFixture([match(0, 0, "me", "y", { winner: "y" }), match(1, 0, "y", "z")], mine);
  assert.deepEqual([out.status, out.round], ["out", 0]);
  const champion = myFixture([match(0, 0, "me", "y", { winner: "me" }), match(1, 0, "me", "z", { winner: "me" })], mine);
  assert.equal(champion.status, "champion");
  const second = myFixture([match(0, 0, "me", "y", { winner: "me" }), match(1, 0, "me", "z")], mine);
  assert.deepEqual([second.status, second.opponent], ["upcoming", "Z"]);
  const team = myFixture([match(0, 0, "x", "y"), match(0, 1, "me2", "q")], new Set(["me", "me2"]));
  assert.equal(team.opponent, "Q");
});

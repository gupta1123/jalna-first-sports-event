import assert from "node:assert/strict";
import test from "node:test";
import { categoryRow, champion, eventMode, istDay, needsReview, nextInQueue, reviewQueue, rowNeedsWork, scoreItems, scoreSections } from "../src/lib/carnival/flow.ts";

const entry = (id, over = {}) => ({ id, event: "Chess|Open", reviewStatus: "approved", registrationStatus: "confirmed_free", paymentStatus: "not_required", fee: 0, createdAt: "2026-12-01", ...over });
const m = (a, b, over = {}) => ({ a: a ? { id: a, name: a.toUpperCase() } : { id: "", name: "" }, b: b ? { id: b, name: b.toUpperCase() } : { id: "", name: "" }, winner: "", score: "", ...over });

test("the event mode follows the stage, and an open stage with nobody in it is still empty", () => {
  assert.equal(eventMode("registration_not_started", 0), "empty");
  assert.equal(eventMode("registration_open", 0), "empty");
  assert.equal(eventMode("registration_open", 3), "open");
  assert.equal(eventMode("registration_closed", 0), "closed");
  assert.equal(eventMode("event_running", 9), "live");
  assert.equal(eventMode("event_over", 9), "over");
  assert.equal(eventMode("archived", 9), "over");
  assert.equal(eventMode(undefined, 2), "open");
});

test("the check queue holds only entries waiting for a decision, oldest first", () => {
  const list = [
    entry("c", { reviewStatus: "pending_review", createdAt: "2026-12-03" }),
    entry("a", { reviewStatus: "pending_review", createdAt: "2026-12-01" }),
    entry("x"),
    entry("w", { reviewStatus: "pending_review", registrationStatus: "withdrawn" }),
    entry("r", { reviewStatus: "rejected" }),
    entry("o", { reviewStatus: "pending_review", event: "Archery|U14", createdAt: "2026-12-02" }),
  ];
  assert.deepEqual(reviewQueue(list), ["a", "o", "c"]);
  assert.deepEqual(reviewQueue(list, "Chess|Open"), ["a", "c"]);
  assert.equal(needsReview(entry("x")), false);
  assert.equal(nextInQueue(["a", "o", "c"], "a"), "o");
  assert.equal(nextInQueue(["a", "o", "c"], "c"), "a");
  assert.equal(nextInQueue(["a"], "a"), undefined);
  assert.equal(nextInQueue(["a", "o"], "gone"), "a");
});

test("each category gets one next action", () => {
  const two = [entry("1"), entry("2")];
  assert.equal(categoryRow("Chess|Open", [], undefined, false).action, "none");
  assert.equal(categoryRow("Chess|Open", [entry("1")], undefined, false).action, "few");
  assert.equal(categoryRow("Chess|Open", two, undefined, false).action, "make");
  assert.equal(categoryRow("Chess|Open", two, undefined, true).action, "manual");
  assert.equal(categoryRow("Chess|Open", [...two, entry("3", { reviewStatus: "pending_review" })], undefined, false).action, "make", "two ready players are enough");
  assert.equal(categoryRow("Chess|Open", [entry("1"), entry("3", { reviewStatus: "pending_review" })], undefined, false).action, "review");
  assert.equal(categoryRow("Chess|Open", [entry("1"), entry("3", { fee: 500, paymentStatus: "pending" })], undefined, false).action, "payment");
  const bracket = (over = {}) => ({ event: "Chess|Open", published: false, rounds: [[m("1", "2", over)]] });
  assert.equal(categoryRow("Chess|Open", two, bracket(), false).action, "times");
  assert.equal(categoryRow("Chess|Open", two, bracket({ scheduledAt: "2027-01-08T09:00:00+05:30" }), false).action, "publish");
  const live = { ...bracket({ scheduledAt: "2027-01-08T09:00:00+05:30" }), published: true };
  const row = categoryRow("Chess|Open", two, live, false);
  assert.deepEqual([row.action, row.played, row.total], ["scores", 0, 1]);
  assert.equal(categoryRow("Chess|Open", two, { ...live, rounds: [[m("1", "2", { winner: "1", scheduledAt: "2027-01-08T09:00:00+05:30" })]] }, false).action, "done");
  assert.equal(rowNeedsWork(categoryRow("Chess|Open", [], undefined, false)), false);
  assert.equal(rowNeedsWork(row), true);
});

test("matches are grouped by what the scorer has to do", () => {
  const now = Date.parse("2027-01-08T12:00:00+05:30");
  const bracket = {
    event: "Chess|Open",
    rounds: [
      [m("a", "b", { scheduledAt: "2027-01-08T09:00:00+05:30" }), m("c", "d", { scheduledAt: "2027-01-08T15:00:00+05:30" }), m("e", "f", { scheduledAt: "2027-01-09T10:00:00+05:30" }), m("g", "h", { winner: "g", scheduledAt: "2027-01-08T08:00:00+05:30" }), m("i", "", { bye: true, winner: "i" })],
      [m("", "", { scheduledAt: "2027-01-10T10:00:00+05:30" })],
    ],
  };
  const s = scoreSections(scoreItems([bracket]), now);
  assert.deepEqual(s.toScore.map((i) => i.match.a.id), ["a", "c"], "today's matches, earliest first, including one already past");
  assert.deepEqual(s.upcoming.map((i) => i.match.a.id), ["e"]);
  assert.equal(s.waiting.length, 1);
  assert.deepEqual(s.done.map((i) => i.match.a.id), ["g"]);
  assert.equal(istDay(Date.parse("2027-01-08T23:30:00Z")), "2027-01-09", "after 18:30 UTC it is already tomorrow in Jalna");
});

test("the champion is the winner of the last round", () => {
  assert.equal(champion({ rounds: [[m("a", "b", { winner: "a" })]] }), "A");
  assert.equal(champion({ rounds: [[m("a", "b", { winner: "a" }), m("c", "d", { winner: "d" })], [m("a", "d")]] }), "");
  assert.equal(champion({ rounds: [[m("a", "b", { winner: "a" }), m("c", "d", { winner: "d" })], [m("a", "d", { winner: "d" })]] }), "D");
  assert.equal(champion({ rounds: [] }), "");
});

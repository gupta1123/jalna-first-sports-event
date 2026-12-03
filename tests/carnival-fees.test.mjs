import test from "node:test";
import assert from "node:assert/strict";
import { awardNote, categoryFeeText, feeIsPending, prizeRows } from "../src/lib/carnival/model.ts";

test("a missing or null fee is to be announced, never free", () => {
  for (const category of [{ fee: null }, {}, { fee: undefined, feePending: true }, { fee: 500, feePending: true }]) {
    assert.equal(feeIsPending(category), true);
    assert.equal(categoryFeeText(category), "Entry fee to be announced");
  }
});
test("only an approved zero is free", () => {
  assert.equal(categoryFeeText({ fee: 0 }), "Free entry");
  assert.equal(categoryFeeText({ fee: 0, feePending: false }), "Free entry");
});
test("an amount says per what", () => {
  assert.equal(categoryFeeText({ fee: 6000, feeUnit: "team" }), "₹6,000 per team");
  assert.equal(categoryFeeText({ fee: 500, feeUnit: "athlete" }), "₹500 per athlete");
  assert.equal(categoryFeeText({ fee: 500 }), "₹500 per entry");
});
test("prize places: third appears only when a cash award is listed", () => {
  assert.deepEqual(prizeRows({ prizes: [5100, 3100] }).map((r) => r.place), ["Winner", "Runner-up"]);
  assert.deepEqual(prizeRows({ prizes: [5100, 3100, 2100] }).map((r) => r.place), ["Winner", "Runner-up", "Third"]);
  assert.deepEqual(prizeRows({ prizes: [5100, 3100, 0] }).map((r) => r.place), ["Winner", "Runner-up"]);
  assert.deepEqual(prizeRows({}), []);
});
test("who receives the award", () => {
  assert.equal(awardNote("team"), "Awards go to the team.");
  assert.equal(awardNote("pair"), "Awards go to the pair.");
  assert.equal(awardNote("individual"), "Awards go to the player.");
});

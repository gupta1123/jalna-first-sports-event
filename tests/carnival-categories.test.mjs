import test from "node:test";
import assert from "node:assert/strict";
import { categoryState, changedFields, hasBadNumbers, prizeBoxes, prizeText, sectionsToSave, withoutSections } from "../src/components/carnival/category-state.ts";

const now = Date.parse("2026-12-01T00:00:00+05:30");
const state = (patch = {}) => categoryState({ archived: false, enabled: true, approved: true, closed: false, registrationOpen: true, now, ...patch });

test("the most decisive reason names the category's state", () => {
  assert.equal(state(), "open");
  assert.equal(state({ archived: true, approved: false, closed: true }), "archived");
  assert.equal(state({ enabled: false, approved: false }), "disabled");
  assert.equal(state({ approved: false, closed: true }), "approval");
  assert.equal(state({ closed: true }), "closed");
  assert.equal(state({ opensAt: "2026-12-08T00:00:00+05:30", registrationOpen: false }), "later");
  assert.equal(state({ opensAt: "2026-11-01T00:00:00+05:30" }), "open");
  assert.equal(state({ registrationOpen: false }), "idle", "the event itself is not taking entries");
});

const saved = {
  entryType: "individual", genderRule: "any", rosterMin: "1", rosterMax: "1", description: "", opens: "", closes: "", archived: false,
  minAge: "", maxAge: "", laterPhoto: false, laterAgeProof: false, laterConsent: false, dueAt: "",
  referenceDate: "2026-12-18", captainMin: "", captainMax: "", substituteMax: "", rulesText: "", approved: true,
  fee: "500", capacity: "", closed: false, format: "", prizes: "[]", schoolRequired: false, clubRequired: false,
};

test("typing a value back to what is saved is not a change", () => {
  assert.deepEqual(changedFields(saved, { fee: "500" }), []);
  assert.deepEqual(changedFields(saved, { fee: "600", rulesText: "" }), ["fee"]);
});

test("each change is saved by the right backend action", () => {
  assert.deepEqual(sectionsToSave(["fee"]), ["settings"]);
  assert.deepEqual(sectionsToSave(["rulesText"]), ["rules"]);
  assert.deepEqual(sectionsToSave(["archived"]), ["details"]);
  assert.deepEqual(sectionsToSave(["closed"]), ["settings"]);
  assert.deepEqual(sectionsToSave(["rulesText", "fee", "minAge"]), ["details", "settings", "rules"]);
  assert.deepEqual(sectionsToSave([]), []);
});

test("saving one part never drops the edits to another", () => {
  const edits = { fee: "1500", rulesText: "Bring a paddle", description: "Doubles" };
  assert.deepEqual(withoutSections(edits, ["rules"]), { fee: "1500", description: "Doubles" });
  assert.deepEqual(withoutSections(edits, []), edits);
  assert.deepEqual(withoutSections(edits, ["details", "settings", "rules"]), {});
});

test("numbers that cannot be saved are caught", () => {
  assert.equal(hasBadNumbers(saved), false);
  assert.equal(hasBadNumbers({ ...saved, capacity: "16", minAge: "0", substituteMax: "0" }), false);
  // A blank fee means "to be announced", so it can be saved.
  assert.equal(hasBadNumbers({ ...saved, fee: "" }), false);
  for (const patch of [{ fee: "abc" }, { fee: "-1" }, { capacity: "0" }, { capacity: "1.5" }, { minAge: "-2" }, { rosterMax: "" }, { captainMax: "x" }]) {
    assert.equal(hasBadNumbers({ ...saved, ...patch }), true, JSON.stringify(patch));
  }
});

test("each prize has its own box, so thousands separators can't split an amount", () => {
  assert.deepEqual(prizeBoxes(prizeText([11000, 5100])), ["11000", "5100"]);
  assert.deepEqual(prizeBoxes("[]"), []);
  assert.equal(hasBadNumbers({ ...saved, prizes: prizeText([11000, 0]) }), false);
  for (const bad of [[""], ["11,000"], ["-1"], ["abc"]]) assert.equal(hasBadNumbers({ ...saved, prizes: prizeText(bad) }), true, bad[0]);
  assert.deepEqual(changedFields({ ...saved, prizes: prizeText([5100]) }, { prizes: prizeText(["5100"]) }), []);
});

test("format and prizes save with the category; school and club with its rules", () => {
  assert.deepEqual(sectionsToSave(["format"]), ["details"]);
  assert.deepEqual(sectionsToSave(["prizes"]), ["details"]);
  assert.deepEqual(sectionsToSave(["schoolRequired", "clubRequired"]), ["rules"]);
});

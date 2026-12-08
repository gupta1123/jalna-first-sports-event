import test from "node:test";
import assert from "node:assert/strict";
import {
  athleteChanges,
  blankPlayer,
  draftForCategory,
  editableDetails,
  mobileNumber,
  normalizeAthlete,
  normalizeRegistration,
  playerPayload,
  restorePlayer,
  validateDraft,
} from "../src/lib/carnival/model.ts";

const team = {
  event: "Cricket|Open Men", name: "Open Men", enabled: true, rulesApproved: true, registrationOpen: true,
  fee: 0, entryType: "team", rosterMin: 2, rosterMax: 3, genderRule: "male", ageReferenceDate: "2026-12-18",
};
const single = { ...team, event: "Chess|Open Combined", entryType: "individual", rosterMin: 1, rosterMax: 1, genderRule: "any" };
const adult = () => ({
  ...blankPlayer(), first: " Test ", last: "Athlete", dob: "2000-01-01", mobile: "+91 98765 43210",
  gender: "male", team: "Jalna FC", captain: true, photo: "p", ageProofKey: "a",
});

test("the register payload uses the server's field names and values", () => {
  const sent = playerPayload(adult(), team);
  assert.deepEqual(sent, {
    first: "Test", last: "Athlete", mobile: "9876543210", dob: "2000-01-01", gender: "Male", school: "",
    clubTeam: "Jalna FC", isCaptain: true, isSubstitute: false, photo: "p", ageProofKey: "a",
  });
  assert.equal(playerPayload({ ...adult(), gender: "female" }, team).gender, "Female");
  assert.equal(playerPayload(adult(), single).isCaptain, false, "only team entries have captains");
});

test("an athlete under 18 sends guardian details as the server expects them", () => {
  const sent = playerPayload(
    { ...adult(), dob: "2012-01-01", guardianName: "Parent", guardianRelationship: "legal_guardian",
      guardianMobile: "098765 43211", emergencyContact: "9876543212", guardianConsent: true, guardianConsentKey: "g" },
    team,
  );
  assert.equal(sent.guardianRelationship, "legal_guardian");
  assert.equal(sent.guardianMobile, "9876543211");
  assert.equal(sent.secondaryContactMobile, "9876543212");
  assert.equal(sent.guardianConsentAffirmed, true);
  assert.equal(sent.guardianConsentKey, "g");
});

test("mobile numbers the server would refuse are caught in the form", () => {
  assert.equal(mobileNumber("+91-98765-43210"), "9876543210");
  assert.equal(mobileNumber("919876543210"), "9876543210");
  assert.equal(mobileNumber("9198765432"), "9198765432");
  const draft = { event: single.event, name: "", contactRelationship: "athlete", consent: true, consentVersion: "v",
    players: [{ ...adult(), mobile: "1234567890" }] };
  assert.match(validateDraft(draft, single).join(" "), /valid mobile/);
});

test("drafts saved by the earlier form are brought up to date", () => {
  assert.equal(restorePlayer({ gender: "other" }).gender, "");
  assert.equal(restorePlayer({ gender: "female" }).gender, "female");
  assert.equal(restorePlayer({ guardianRelationship: "Legal Guardian" }).guardianRelationship, "legal_guardian");
  assert.equal(restorePlayer({ guardianRelationship: "Parent / legal guardian" }).guardianRelationship, "");
});

test("moving a draft to another category keeps what was typed and fits the roster", () => {
  const start = { event: single.event, name: "", contactRelationship: "athlete", consent: false, consentVersion: "", players: [adult()] };
  const moved = draftForCategory(start, team);
  assert.equal(moved.event, team.event);
  assert.equal(moved.players.length, 2);
  assert.equal(moved.players[0].first, " Test ");
  assert.equal(moved.contactRelationship, "athlete");
  assert.equal(draftForCategory(moved, single).players.length, 1);
});

test("server review results, captain and club are read back", () => {
  const athlete = normalizeAthlete({
    athleteId: "1", first: "A", last: "B", gender: "Male", clubTeam: "Jalna FC", isCaptain: true,
    secondaryContactMobile: "9876543212", guardianConsentAffirmed: true,
    ageProofKey: "a", ageProofReviewStatus: "rejected", ageProofReviewReason: "Unreadable",
    guardianConsentReviewStatus: "not_required",
  });
  assert.equal(athlete.ageProofReview.status, "rejected");
  assert.equal(athlete.ageProofReview.reason, "Unreadable");
  assert.equal(athlete.guardianConsentReview.status, "not_required");
  assert.equal(athlete.captain, true);
  assert.equal(athlete.team, "Jalna FC");
  assert.equal(athlete.emergencyContact, "9876543212");
  assert.equal(athlete.guardianConsent, true);
  const missing = normalizeAthlete({ athleteId: "2", ageProofReviewStatus: "pending" });
  assert.equal(missing.ageProofReview.status, "", "a document that was never uploaded is not pending review");
});

test("the renamed emergencyContactMobile field reaches registration review", () => {
  const entry = normalizeRegistration({
    id: "JSC-TEST-EMERGENCY",
    athletes: [{
      athleteId: "athlete-test",
      guardianMobile: "9876543211",
      emergencyContactMobile: "9876543212",
      secondaryContactMobile: "",
    }],
  });
  assert.equal(entry.athletes[0].emergencyContact, "9876543212");
  assert.equal(entry.athletes[0].guardianMobile, "9876543211");
});

test("the new emergency field takes priority when older aliases are also present", () => {
  const athlete = normalizeAthlete({
    emergencyContactMobile: "9876543212",
    emergencyContact: "9876543213",
    secondaryContactMobile: "9876543214",
  });
  assert.equal(athlete.emergencyContact, "9876543212");
});

test("older emergency-contact records remain readable", () => {
  assert.equal(normalizeAthlete({ emergencyContact: "9876543212" }).emergencyContact, "9876543212");
  assert.equal(normalizeAthlete({ secondaryContactMobile: "9876543212" }).emergencyContact, "9876543212");
  assert.equal(normalizeAthlete({ emergencyContactMobile: "", secondaryContactMobile: "9876543212" }).emergencyContact, "9876543212");
});

test("nested emergency details are read without substituting the guardian number", () => {
  assert.equal(normalizeAthlete({ details: { emergencyContactMobile: "9876543212" } }).emergencyContact, "9876543212");
  assert.equal(normalizeAthlete({ guardianMobile: "9876543211" }).emergencyContact, "");
});

test("a correction sends only changed fields the server accepts", () => {
  const before = editableDetails(normalizeAthlete({ athleteId: "1", first: "A", last: "B", mobile: "9876543210", isCaptain: true }));
  assert.deepEqual(Object.keys(before).sort(), ["captain", "first", "last", "mobile", "school", "substitute", "team"]);
  assert.deepEqual(athleteChanges(before, before), {});
  assert.deepEqual(
    athleteChanges(before, { ...before, captain: false, substitute: true, team: "FC", mobile: "+91 98765 43211" }),
    { isCaptain: false, isSubstitute: true, clubTeam: "FC", mobile: "9876543211" },
  );
});

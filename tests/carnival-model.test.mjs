import test from "node:test";
import assert from "node:assert/strict";
import {
  ageOn,
  blankPlayer,
  categoryAvailable,
  csvValue,
  normalizeRegistration,
  validateDraft,
} from "../src/lib/carnival/model.ts";
import { drawMatches } from "../src/lib/carnival/draws.ts";

const category = {
  event: "Chess|Open Combined",
  name: "Open Combined",
  enabled: true,
  rulesApproved: true,
  registrationOpen: true,
  fee: 0,
  entryType: "individual",
  rosterMin: 1,
  rosterMax: 1,
  genderRule: "any",
  ageReferenceDate: "2026-12-18",
  maxAge: null,
};
const player = () => ({
  ...blankPlayer(),
  first: "Test",
  last: "Athlete",
  dob: "2000-01-01",
  mobile: "9876543210",
  gender: "male",
  photo: "photo-key",
  ageProofKey: "proof-key",
});
const draft = () => ({
  event: category.event,
  name: "",
  contactRelationship: "athlete",
  players: [player()],
  consent: true,
  consentVersion: "test-v1",
});

test("exact U14 and U17 cutoffs and invalid dates", () => {
  assert.equal(ageOn("2012-12-18", "2026-12-18"), 14);
  assert.equal(ageOn("2012-12-19", "2026-12-18"), 13);
  assert.equal(ageOn("2009-12-18", "2026-12-18"), 17);
  assert.equal(ageOn("2009-12-19", "2026-12-18"), 16);
  assert.equal(ageOn("2012-02-30", "2026-12-18"), null);
  assert.equal(ageOn("2027-01-01", "2026-12-18"), null);
});

test("a valid free adult entry passes and unavailable categories cannot be selected", () => {
  assert.deepEqual(validateDraft(draft(), category), []);
  assert.equal(categoryAvailable({ ...category, rulesApproved: false }), false);
  assert.equal(
    categoryAvailable({ ...category, registrationOpen: false }),
    false,
  );
  assert.match(
    validateDraft(draft(), { ...category, enabled: false }).join(" "),
    /not open/,
  );
});

test("every minor needs individual consent and supporting documents", () => {
  const entry = draft();
  entry.players[0].dob = "2012-12-19";
  assert.match(
    validateDraft(entry, { ...category, maxAge: 14 }).join(" "),
    /guardian consent/,
  );
  Object.assign(entry.players[0], {
    guardianName: "Test Guardian",
    guardianRelationship: "parent",
    guardianMobile: "9876543210",
    emergencyContact: "9876543211",
    guardianConsent: true,
    guardianConsentKey: "consent-key",
  });
  assert.deepEqual(validateDraft(entry, { ...category, maxAge: 14 }), []);
  entry.players[0].dob = "2012-12-18";
  assert.match(
    validateDraft(entry, { ...category, maxAge: 14 }).join(" "),
    /must be under 14/,
  );
});

test("doubles requires two different athletes and approved mixed pairing", () => {
  const rule = {
    ...category,
    entryType: "pair",
    rosterMin: 2,
    rosterMax: 2,
    genderRule: "mixed",
  };
  const entry = {
    ...draft(),
    name: "Test Pair",
    players: [player(), player()],
  };
  assert.match(validateDraft(entry, rule).join(" "), /already in this roster/);
  assert.match(validateDraft(entry, rule).join(" "), /one male and one female/);
  entry.players[1] = { ...player(), first: "Second", gender: "female" };
  assert.deepEqual(validateDraft(entry, rule), []);
});

test("team roster, substitute, gender, and captain requirements are enforced", () => {
  const entry = {
    ...draft(),
    name: "Test Team",
    players: [player(), { ...player(), first: "Second" }],
  };
  const rule = {
    ...category,
    entryType: "team",
    rosterMin: 2,
    rosterMax: 2,
    captainMin: 1,
    captainMax: 1,
    substituteMax: 0,
    genderRule: "male",
  };
  assert.match(validateDraft(entry, rule).join(" "), /at least 1 captain/);
  entry.players[0].captain = true;
  assert.deepEqual(validateDraft(entry, rule), []);
  entry.players[1].substitute = true;
  assert.match(
    validateDraft(entry, rule).join(" "),
    /no more than 0 substitutes/,
  );
});

test("normalization never treats a paid entry as organizer approved", () => {
  const value = normalizeRegistration({
    id: "JSC-TEST",
    event: category.event,
    paymentStatus: "paid",
    designatedContact: { name: "Test Contact" },
    players: [
      {
        id: "athlete-1",
        firstName: "Test",
        lastName: "Athlete",
        dateOfBirth: "2000-01-01",
        ageProofKey: "proof",
        ageProofStatus: "rejected",
      },
    ],
  });
  assert.equal(value.paymentStatus, "paid");
  assert.equal(value.reviewStatus, "pending_review");
  assert.equal(value.contactName, "Test Contact");
  assert.equal(value.athletes[0].ageProofReview.status, "rejected");
});

test("exports quote values and neutralize spreadsheet formulas", () => {
  assert.equal(csvValue('A "quoted" name'), '"A ""quoted"" name"');
  assert.equal(csvValue('=HYPERLINK("bad")'), '"\'=HYPERLINK(""bad"")"');
  assert.equal(csvValue("\t+SUM(1,2)"), '"\'\t+SUM(1,2)"');
});

test("draw rendering retains the API's zero-based round and match indexes", () => {
  const matches = drawMatches(
    {
      rounds: [
        [
          {
            a: "entry-a",
            b: { id: "entry-b", name: "Team B" },
            winner: "entry-a",
            score: "2–1",
          },
        ],
      ],
    },
    { "entry-a": "Team A" },
  );
  assert.equal(matches[0].round, 0);
  assert.equal(matches[0].match, 0);
  assert.equal(matches[0].a.name, "Team A");
  assert.equal(matches[0].b.id, "entry-b");
});

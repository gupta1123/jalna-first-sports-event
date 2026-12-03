import test from "node:test";
import assert from "node:assert/strict";
import { stageCountdown, eventPhase } from "../src/components/carnival/event-insights.ts";
import { PARTICIPANT_STAGE_LABEL, registrationClosedCopy } from "../src/lib/carnival/stage-copy.ts";
import { fromIstInput, toIstInput } from "../src/lib/carnival/ist.ts";

const at = (iso) => Date.parse(iso);
const event = (stage) => ({
  stage,
  registration: { opensAt: "2026-11-26T00:00:00+05:30", closesAt: "2026-12-25T23:59:59+05:30", status: "open" },
  dates: { start: "2027-01-08", end: "2027-01-10" },
});

test("the countdown follows the stage", () => {
  assert.equal(stageCountdown(event("registration_not_started"), at("2026-11-01T00:00:00+05:30"))?.key, "opens");
  assert.equal(stageCountdown(event("registration_open"), at("2026-12-01T00:00:00+05:30"))?.key, "closes");
  assert.equal(stageCountdown(event("registration_closed"), at("2026-12-30T00:00:00+05:30"))?.key, "start");
  assert.equal(stageCountdown(event("event_running"), at("2027-01-09T00:00:00+05:30"))?.key, "end");
});

test("no countdown after the event, or without a stage", () => {
  const now = at("2027-02-01T00:00:00+05:30");
  assert.equal(stageCountdown(event("event_over"), now), undefined);
  assert.equal(stageCountdown(event("archived"), now), undefined);
  assert.equal(stageCountdown({ ...event(undefined), stage: undefined }, now), undefined);
});

test("a stage forced away from the dates never shows a stale countdown", () => {
  // Dates say registration is open (closes 25 Dec) but an organizer forced "archived": no countdown at all.
  assert.equal(stageCountdown(event("archived"), at("2026-12-01T00:00:00+05:30")), undefined);
  // Forced back to "not started" after registration already opened: the opening date is in the past, so nothing.
  assert.equal(stageCountdown(event("registration_not_started"), at("2026-12-01T00:00:00+05:30")), undefined);
  // Forced to "closed" while the event start is still ahead: counting down to the event is correct.
  assert.equal(stageCountdown(event("registration_closed"), at("2026-12-01T00:00:00+05:30"))?.key, "start");
});

test("the backend stage drives the phase, not the dates", () => {
  const now = at("2026-12-01T00:00:00+05:30"); // dates alone would say "open"
  assert.equal(eventPhase(event("event_running"), now).phase, "live");
  assert.equal(eventPhase(event("archived"), now).phase, "concluded");
  assert.equal(eventPhase(event("registration_not_started"), now).phase, "upcoming");
});

test("participant wording covers every stage and matches what mobile says", () => {
  assert.deepEqual(Object.keys(PARTICIPANT_STAGE_LABEL).sort(), [
    "archived", "event_over", "event_running", "registration_closed", "registration_not_started", "registration_open",
  ]);
  assert.equal(PARTICIPANT_STAGE_LABEL.registration_not_started, "Registration opens soon");
  assert.equal(PARTICIPANT_STAGE_LABEL.archived, "Event ended");
});

test("the register page explains why registration is closed, by stage", () => {
  assert.match(registrationClosedCopy("registration_not_started").title, /not opened/);
  assert.match(registrationClosedCopy("registration_closed").hint, /fix any documents/);
  for (const stage of ["event_running", "event_over", "archived"]) assert.match(registrationClosedCopy(stage).title, /ended/);
  assert.equal(registrationClosedCopy(undefined).title, "Registration is not currently open");
});

test("IST date-time helpers round-trip", () => {
  assert.equal(toIstInput("2026-11-26T00:00:00+05:30"), "2026-11-26T00:00");
  assert.equal(toIstInput("2026-12-25T18:29:59.000Z"), "2026-12-25T23:59");
  assert.equal(fromIstInput("2026-11-26T00:00"), "2026-11-26T00:00:00+05:30");
  assert.equal(fromIstInput(""), "");
  assert.equal(toIstInput(null), "");
  assert.equal(toIstInput("not a date"), "");
  assert.equal(toIstInput(fromIstInput("2027-01-08T09:30")), "2027-01-08T09:30");
});

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  organizerHref,
  registrationReviewHref,
  registrationReviewOrigin,
} from "../src/lib/carnival/registration-navigation.ts";

test("registration detail preserves the source page and its query", () => {
  for (const [source, query] of [
    ["registrations", {
      drawCategory: "Cricket|Open Men",
      sport: "Cricket",
      category: "Cricket|Open Men",
      show: "review",
    }],
    ["registrations", { show: "review", search: "A & B", page: "2" }],
    ["athletes", { search: "Test Athlete", ageProofStatus: "pending" }],
  ]) {
    const origin = organizerHref(source, query);
    const detail = new URL(registrationReviewHref("Entry/1", origin), "https://sports.local");
    assert.equal(detail.pathname, "/events/registrations/Entry%2F1");
    assert.deepEqual(registrationReviewOrigin(detail.searchParams.get("back")), {
      source,
      href: origin,
    });
  }
});

test("older Draws detail links return to their category's registrations", () => {
  const category = "Cricket|Open Men";
  assert.deepEqual(registrationReviewOrigin(organizerHref("draws", { category })), {
    source: "registrations",
    href: organizerHref("registrations", { drawCategory: category, sport: "Cricket", category }),
  });
});

test("direct detail and unsupported sources return to registrations", () => {
  for (const value of ["", "/login", "/events/draws/other", "https://other.test", "//other.test"]) {
    assert.equal(registrationReviewOrigin(value).href, "/events/registrations");
  }
});

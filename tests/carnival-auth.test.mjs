import test from "node:test";
import assert from "node:assert/strict";
import { loginDestination } from "../src/lib/auth-navigation.ts";

test("organizers land in the organizer desk with their existing account role", () => {
  for (const role of ["admin", "superadmin", "owner"]) {
    assert.equal(loginDestination(null, role), "/events");
  }
});

test("participant and staff accounts land in the participant portal", () => {
  for (const role of ["user", "staff", undefined]) {
    assert.equal(loginDestination(null, role), "/sports-fest");
  }
});

test("login resumes the requested registration, including its category", () => {
  const path = "/sports-fest/register?event=Chess%7COpen%20Combined";
  assert.equal(loginDestination(path, "user"), path);
  assert.equal(loginDestination("/sports-fest/my-registrations/JSC-1", "user"), "/sports-fest/my-registrations/JSC-1");
  assert.equal(loginDestination("/events/registrations/JSC-1?show=review#documents", "admin"), "/events/registrations/JSC-1?show=review#documents");
});

test("return addresses cannot leave this app or loop back to the login page", () => {
  for (const path of [
    "https://example.com", "//example.com", "/\\example.com", "/\n/example.com",
    "/login", "/login?next=/login", "/logout", "/dashboard", "/events-other",
    "/sports-fest/../login", "/sports-fest/%2e%2e/login", "",
  ]) {
    assert.equal(loginDestination(path, "user"), "/sports-fest", path);
    assert.equal(loginDestination(path, "admin"), "/events", path);
  }
});

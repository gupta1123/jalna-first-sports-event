import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeRegistration,
  paymentMessage,
  paymentOf,
} from "../src/lib/carnival/model.ts";

const entry = (extra = {}) =>
  normalizeRegistration({ id: "E1", event: "Chess|Open", fee: 500, status: "awaiting_payment", paymentStatus: "pending", reviewStatus: "pending_review", players: [], ...extra });
const info = (extra = {}) => ({ state: "due", canPay: true, blocked: null, test: true, refundNeeded: false, reference: null, refundedAmount: 0, ...extra });

test("the server's payment summary is used as sent", () => {
  const item = entry({ paymentInfo: info({ state: "paid", canPay: false, reference: "pay_1" }) });
  assert.deepEqual(paymentOf(item), { ...info({ state: "paid", canPay: false }), reference: "pay_1" });
  assert.equal(entry({ paymentInfo: { state: "something" } }).paymentInfo, undefined);
});

test("without a summary the status decides", () => {
  assert.deepEqual([paymentOf(entry()).state, paymentOf(entry()).canPay], ["due", true]);
  for (const state of ["paid", "processing", "refunded"]) {
    const result = paymentOf(entry({ paymentStatus: state }));
    assert.deepEqual([result.state, result.canPay], [state, false]);
  }
  assert.equal(paymentOf(entry({ paymentStatus: "failed" })).canPay, true);
  assert.equal(paymentOf(entry({ fee: 0, paymentStatus: "not_required" })).state, "free");
  assert.deepEqual([paymentOf(entry({ status: "withdrawn" })).canPay, paymentOf(entry({ status: "withdrawn" })).blocked], [false, "inactive"]);
});

test("each state has its own message", () => {
  const say = (patch, extra) => paymentMessage(info(patch), entry(extra));
  assert.match(say({}), /pay now/i);
  assert.match(say({ state: "failed" }), /didn’t go through/);
  assert.match(say({ state: "processing", canPay: false }), /don’t pay again/);
  assert.match(say({ state: "refunded", canPay: false }), /refunded/);
  assert.equal(say({ state: "paid", canPay: false }), "Paid. Thank you.");
  assert.match(say({ state: "paid", canPay: false, refundNeeded: true }, { status: "withdrawn" }), /no longer active/);
  assert.match(say({ state: "paid", canPay: false, refundNeeded: true }), /second payment/);
  assert.match(say({ state: "paid", canPay: false, refundedAmount: 100 }), /100.*refunded/);
  assert.equal(say({ canPay: false, blocked: "not_open" }), "Online payment opens soon.");
  assert.match(say({ canPay: false, blocked: "stage" }), /closed/);
  assert.match(say({ canPay: false, blocked: "unavailable" }), /not available/);
  assert.match(say({ canPay: false, blocked: "inactive" }), /Nothing to pay/);
});

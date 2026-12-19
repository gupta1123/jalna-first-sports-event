import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { createDashboard } from "./server.mjs";
import { createHandler } from "./netlify/functions/registrations.mjs";
import { mockRegistrations } from "./fixtures/registrations.mjs";
import { createReportReader, paymentReport, registrationRows, filterRows } from "./carnival.mjs";
import { categoryGroups, fromPaise, paymentNotes, rupees } from "./public/payments.mjs";

const timestamp = "2026-12-16T11:20:00Z";
const games = ["Chess", "Table Tennis"];
const payment = {
  byStatus: { paid: 1, pending: 1, failed: 1, processing: 0, refunded: 0, not_required: 1 },
  free: 1, due: 2, duePaise: 100000, capturedLivePaise: 49950, capturedTestPaise: 1000,
  refundNeeded: 1, refundRecordedPaise: 500,
};

function kpis() {
  const registrations = {
    asOf: timestamp, overall: { registrations: { total: 4, active: 3 } },
    bySport: games.map((name, i) => ({
      name, registrations: { total: 2, active: 2 - i },
      byCategory: [{ name: "Open", event: name + "|Open", registrations: { total: 2, active: 2 - i } }],
    })),
  };
  const payments = {
    asOf: timestamp, overall: { payment },
    bySport: games.map((name, i) => {
      const p = {
        byStatus: { paid: 1 - i, pending: i, failed: i, processing: 0, refunded: 0, not_required: 1 - i },
        free: 1 - i, due: 2 * i, duePaise: i * 100000,
        capturedLivePaise: (1 - i) * 49950, capturedTestPaise: (1 - i) * 1000,
        refundNeeded: 1 - i, refundRecordedPaise: (1 - i) * 500,
      };
      return { name, payment: p, byCategory: [{ name: "Open", event: name + "|Open", payment: p }] };
    }).reverse(),
  };
  return { registrations, payments };
}

const workspace = {
  registrations: ["paid", "not_required", "pending", "failed"].map((paymentStatus, i) => ({
    paymentStatus, fee: i === 1 ? 0 : 500, event: games[Math.floor(i / 2)] + "|Open",
    name: "Test " + i, id: "JSF-" + i, status: i === 2 ? "withdrawn" : "submitted",
    players: [{ clubTeam: "Team " + i, photo: "private-file", dob: "private-dob" }],
    designatedContact: { mobile: "private-mobile" },
    contact: { mobile: "private-contact" },
    lastAttempt: { errorDescription: "Your UPI app took too long to respond. Please try again.", errorReason: "request_timed_out", paymentId: "private-id" },
    paymentInfo: { reference: "private-payment", refundNeeded: i === 0 },
  })),
  settings: { internal: "private-setting" },
};
function sample() {
  const { registrations, payments } = kpis();
  return { ...paymentReport(registrations, payments), registrations: registrationRows(workspace) };
}

test("sport and category totals use stable keys regardless of response order", () => {
  const report = sample();
  assert.equal(report.overall.All, 4);
  assert.equal(report.overall.active, 3);
  const chess = filterRows(report, { category: "Chess|Open" });
  assert.equal(chess.visible.length, 2);
  assert.equal(chess.summary.Free, 1);
  assert.equal(chess.summary.Paid, 1);
  assert.equal(chess.summary.duePaise, 0);
  assert.equal(filterRows(report, { sport: "Table Tennis" }).summary.duePaise, 100000);
});

test("archived categories stay out of search and empty choices without changing registration totals", () => {
  const { registrations, payments } = kpis();
  const chess = registrations.bySport[0];
  chess.byCategory[0].archived = true;
  chess.byCategory.push({
    name: "Junior", event: "Chess|Junior", archived: false, registrations: { total: 0, active: 0 },
  });
  payments.bySport.find(sport => sport.name === "Chess").byCategory.push({
    name: "Junior", event: "Chess|Junior", archived: true,
  });
  registrations.bySport[1].byCategory[0].archived = false;
  const report = { ...paymentReport(registrations, payments), registrations: registrationRows(workspace) };
  const { categories, summary, visible } = filterRows(report, { category: "Chess|Open" });
  assert.deepEqual(categories.map(item => item.event), ["Table Tennis|Open"]);
  assert.equal(categoryGroups(categories, "chess", true).groups.size, 0);
  assert.equal(categoryGroups(categories, "", true).emptyCount, 0);
  assert.equal(summary.All, 4);
  assert.equal(visible.length, 4);
  const scoped = filterRows(report, { sport: "Chess", category: "Chess|Open" });
  assert.deepEqual(scoped.categories, []);
  assert.equal(scoped.summary, report.bySport[0]);
  assert.equal(scoped.visible.length, 2);
});

test("category picker keeps identical names separate and hides categories with no registrations by default", () => {
  const { categories } = filterRows(sample(), { status: "Paid" });
  const empty = { event: "Chess|Under-14 Girls", name: "Under-14 Girls", All: 0, Paid: 0 };
  categories.push(empty);
  const { groups, canToggle, emptyCount } = categoryGroups(categories, "", false);
  assert.equal(canToggle, true);
  assert.equal(emptyCount, 1);
  assert.deepEqual(groups.get("Chess").map(item => item.event), ["Chess|Open"]);
  assert.equal(groups.get("Table Tennis")[0].Paid, 0);
  assert.equal(categoryGroups(categories, "", true).groups.get("Chess").length, 2);
  assert.deepEqual(categoryGroups(categories, "under 14 CHESS", false).groups.get("Chess"), [empty]);
  assert.equal(categoryGroups(categories, "absent", true).groups.size, 0);
});

test("category search respects the sport filter and keeps an entirely empty sport browsable", () => {
  const { categories } = filterRows(sample(), { sport: "Chess" });
  assert.equal(categoryGroups(categories, "tennis", true).groups.size, 0);
  categories[0].All = 0;
  const { groups, canToggle } = categoryGroups(categories, "", false);
  assert.equal(canToggle, false);
  assert.deepEqual(groups.get("Chess"), categories);
});

test("pending status is separate from due entries and closed entries stay identifiable", () => {
  const { summary, visible, mismatch } = filterRows(sample(), { status: "Pending" });
  assert.equal(summary.Pending, 1);
  assert.equal(summary.due, 2);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].closed, "withdrawn");
  assert.equal(mismatch, false);
});

test("paise, live captures, test captures, refunds and registration fees stay distinct", () => {
  const report = sample();
  assert.equal(fromPaise(50000), "₹500");
  assert.equal(fromPaise(report.overall.capturedLivePaise), "₹499.5");
  assert.equal(rupees(report.registrations[0].fee), "₹500");
  assert.equal(rupees(null), "—");
  assert.equal(paymentNotes(report.overall), "₹10 captured in test mode · 1 awaiting refund · ₹5 refunded");
  assert.ok(report.registrations[0].refundNeeded);
});

test("name, ID and team search leave the server totals intact", () => {
  const report = sample();
  for (const query of [" test 0 ", "JSF-0", "team 0"]) {
    const { visible, summary } = filterRows(report, { query });
    assert.equal(visible.length, 1);
    assert.equal(summary.All, 4);
  }
  assert.equal(filterRows(report, { query: "nobody" }).visible.length, 0);
  report.registrations.pop();
  assert.ok(filterRows(report, {}).mismatch);
});

test("processing, refunded and unverified payments are never presented as pending", () => {
  const paymentStatuses = ["processing", "refunded", "demo_unverified", "unknown"];
  const rows = registrationRows({ registrations: paymentStatuses.map(paymentStatus => ({
    ...workspace.registrations[0], paymentStatus, paymentInfo: { test: true },
  })) });
  assert.deepEqual(rows.map(r => r.status), ["Processing", "Refunded", "Unverified", "Unknown"]);
  assert.ok(rows.every(r => r.test));
});

test("missing amounts and invalid category matches do not become fabricated zeroes", () => {
  const { registrations, payments } = kpis();
  assert.throws(() => paymentReport(registrations, { ...payments, overall: { payment: { ...payment, duePaise: null } } }));
  payments.bySport[0].byCategory = [];
  assert.throws(() => paymentReport(registrations, payments));
});

async function start(t, server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return "http://127.0.0.1:" + server.address().port;
}

const request = { method: "POST", headers: { "X-Dashboard": "payments" } };
const credentials = { DASHBOARD_LOGIN_EMAIL: "demo@example.test", DASHBOARD_LOGIN_PASSWORD: "fixture-only" };
const root = "/api/carnival/v1";

async function fixture(t, overrides = {}, config = credentials) {
  const calls = [];
  let signIns = 0;
  const { registrations, payments } = kpis();
  const origin = await start(t, createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const call = { method: req.method, path: req.url, auth: req.headers.authorization, body: body ? JSON.parse(body) : null };
    calls.push(call);
    const auth = req.url === "/api/auth/login";
    if (auth) signIns++;
    res.setHeader("Set-Cookie", "ss_token=private-token");
    const status = overrides.status?.(call, signIns) ?? 200;
    res.writeHead(status, { "Content-Type": "application/json" });
    const result = {
      "/api/auth/login": { token: "private-token-" + signIns, user: { role: "admin" } },
      [root + "/kpi/registrations?days=1"]: registrations,
      [root + "/kpi/payments"]: payments,

    };
    const { pathname, searchParams } = new URL(req.url, "http://localhost");
    if (pathname === root + "/registrants") {
      const page = Number(searchParams.get("page"));
      result[req.url] = { totalAccounts: 2, pages: 2, page, accounts: [{
        name: "Creator " + page, mobile: "900000000" + page, email: "private-email", userId: "private-user",
        registrations: (page === 1 ? [2, 3] : [1, 0]).map(index => ({
          id: "JSF-" + index, athletes: [
            { name: "Player " + index, mobile: "910000000" + index },
            { name: "Other player", mobile: "" },
          ],
        })),
      }] };
    }
    if (pathname === root + "/kpi/payments/entries") {
      const filter = searchParams.get("paymentStatus");
      const sport = searchParams.get("sport");
      const items = workspace.registrations.filter(r => (!sport || r.event.startsWith(sport + "|")) &&
        (!filter || (filter === "total" ? ["paid", "not_required"].includes(r.paymentStatus)
          : r.paymentStatus === (filter === "free" ? "not_required" : filter))));
      const page = Number(searchParams.get("page"));
      // Deliberately cap each page at one record to exercise continuation.
      result[req.url] = { page, pages: items.length, total: items.length, entries: items.slice(page-1, page) };
    }
    if (pathname === root + "/kpi/payments") {
      const selected = payments.bySport.find(s => s.name === searchParams.get("sport"));
      result[req.url] = selected ? { ...payments, overall: selected, bySport: [selected] } : payments;
    }
    res.end(JSON.stringify(status === 200 ? result[req.url] : { error: "private-service-message" }));
  }));
  const base = await start(t, createDashboard({ ...config, NEXT_PUBLIC_API_BASE_URL: origin }));
  return { calls, base, origin, load: (options = {}) => fetch(base + "/api/registrations", { ...request, ...options }) };
}

test("automatic login uses only KPI GETs and reads all paid and free pages", async t => {
  const { base, calls, load } = await fixture(t);
  assert.equal((await fetch(base + "/.env.local")).status, 404);
  assert.equal((await load({ headers: {} })).status, 403);
  assert.equal((await load({ headers: { ...request.headers, origin: "https://example.test" } })).status, 403);
  assert.equal(calls.length, 0);
  const responses = await Promise.all([load(), load()]);
  for (const response of responses) {
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("set-cookie"), null);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const report = await response.json();
    assert.equal(report.summary.Total, 2);
    assert.equal(report.summary.Failed, 1);
    assert.equal(report.summary.Pending, 1);
    assert.deepEqual(report.registrations.map(row => row.status), ["Paid", "Free"]);
    assert.equal(report.mismatch, false);
    assert.doesNotMatch(JSON.stringify(report), /private-|fixture-only|@example/);
  }
  assert.deepEqual(calls[0].body, { email: credentials.DASHBOARD_LOGIN_EMAIL, password: credentials.DASHBOARD_LOGIN_PASSWORD });
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].path, "/api/auth/login");
  for (const call of calls.slice(1)) {
    assert.equal(call.auth, "Bearer private-token-1");
    assert.equal(call.method, "GET");
    assert.equal(call.body, null);
  }
  assert.ok(calls.some(c => c.path.endsWith("/payments?paymentStatus=total")));
  assert.ok(calls.some(c => c.path.endsWith("/entries?paymentStatus=total&page=2&limit=50")));
});

test("server forwards status and sport and exposes only the failure explanation", async t => {
  const { calls, load } = await fixture(t);
  const report = await (await load({ body: "paymentStatus=failed&sport=Table+Tennis&category=Table+Tennis%7COpen" })).json();
  assert.equal(report.summary.Total, 0);
  assert.equal(report.summary.Failed, 1);
  assert.equal(report.registrations.length, 1);
  assert.equal(report.registrations[0].failureReason, "The UPI app did not respond in time.");
  assert.doesNotMatch(JSON.stringify(report), /private-|paymentId|"contact"|designatedContact|lastAttempt/);
  assert.ok(calls.some(c => c.path.endsWith("/payments?paymentStatus=failed&sport=Table+Tennis")));
  assert.ok(calls.some(c => c.path.endsWith("/entries?paymentStatus=failed&sport=Table+Tennis&page=1&limit=50")));
  assert.equal((await load({ body: "paymentStatus=invalid" })).status, 400);
  for (const filter of ["pending","free","paid","processing","refunded","all"]) {
    const result = await (await load({ body: "paymentStatus=" + filter })).json();
    assert.equal(result.registrations.length, { pending:1, free:1, paid:1, processing:0, refunded:0, all:4 }[filter]);
  }
  assert.ok(calls.some(c => c.path.endsWith("/entries?page=1&limit=50")));
});

test("failure dropdown gives staff a short explanation without customer instructions", () => {
  const attempts = [
    { errorReason: "bank_unavailable" },
    { errorDescription: "Your bank declined the payment. Please try again." },
    { errorReason: "request_timed_out", method: "upi" },
    { errorReason: "insufficient_funds" },
    { errorDescription: "Please contact support with your payment ID." },
    null,
  ];
  const rows = registrationRows({ registrations: attempts.map(lastAttempt =>
    ({ ...workspace.registrations[3], lastAttempt })) });
  assert.deepEqual(rows.map(row => row.failureReason), [
    "The bank was unavailable.",
    "The bank declined the payment.",
    "The UPI payment timed out.",
    "The account had insufficient funds.",
    "No specific reason was provided.",
    "No specific reason was provided.",
  ]);
});

test("expired sign-in is renewed once for parallel reads", async t => {
  const { load, calls } = await fixture(t, { status: call => call.auth === "Bearer private-token-1" ? 401 : 200 });
  assert.equal((await load()).status, 200);
  assert.equal(calls.filter(c => c.path === "/api/auth/login").length, 2);
});

test("hosted reports require a private link or a valid session on the production site", async () => {
  const origin = "https://payments.example.test";
  const key = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(key).digest("hex");
  const authorization = "Bearer " + key;
  const makeRequest = (headers, host = origin) => new Request(host + "/api/registrations", {
    method: "POST", headers: { origin, "X-Dashboard": "payments", ...headers },
  });
  let reads = 0;
  const readReport = async () => { reads++; return { ok: true }; };
  let now = Date.now();
  const handle = createHandler({ origin, hash, readReport, clock: () => now });
  assert.equal((await handle(makeRequest())).status, 401);
  assert.equal((await handle(makeRequest({ authorization: "Bearer " + "a".repeat(43) }))).status, 401);
  assert.equal((await handle(makeRequest({ origin: "https://other.example.test", authorization }))).status, 403);
  assert.equal((await handle(makeRequest({ authorization }, "https://preview.example.test"))).status, 403);
  const unconfigured = createHandler({ origin, readReport });
  assert.equal((await unconfigured(makeRequest({ authorization }))).status, 403);
  assert.equal(reads, 0);

  const result = await handle(makeRequest({ authorization }));
  assert.deepEqual(await result.json(), { ok: true });
  assert.match(result.headers.get("cache-control"), /no-store/);
  const setCookie = result.headers.get("set-cookie");
  assert.match(setCookie, /^__Host-payments=.*Max-Age=2592000; Path=\/; Secure; HttpOnly; SameSite=Strict$/);
  assert.ok(!setCookie.includes(key) && !setCookie.includes(hash));
  const cookie = setCookie.split(";")[0];
  const day = 24 * 60 * 60 * 1000;
  now += 29 * day;
  const returning = await handle(makeRequest({ cookie }));
  assert.equal(returning.status, 200);
  const renewed = returning.headers.get("set-cookie").split(";")[0];
  assert.notEqual(renewed, cookie);
  assert.equal((await handle(makeRequest({ cookie: cookie + "x" }))).status, 401);
  const rotated = createHandler({ origin, hash: randomBytes(32).toString("hex"), readReport });
  assert.equal((await rotated(makeRequest({ cookie }))).status, 401);
  now += 2 * day;
  const expired = await handle(makeRequest({ cookie }));
  assert.equal(expired.status, 401);
  assert.equal(expired.headers.get("set-cookie"), null);
  assert.equal((await handle(makeRequest({ cookie: renewed }))).status, 200);
  assert.equal(reads, 3);
});

test("an unavailable names list still allows verified KPI totals", async t => {
  const { load } = await fixture(t, { status: c => c.path.includes("/payments/entries") ? 503 : 200 });
  const report = await (await load()).json();
  assert.equal(report.overall.Paid, 1);
  assert.equal(report.registrations, null);
});

test("wrong account, missing credentials and KPI errors fail without leaking data or using mocks", async t => {
  for (const [status, code] of [[401, 401], [403, 403], [404, 502], [503, 502]]) {
    const { load } = await fixture(t, { status: c => c.path.endsWith("/kpi/payments") ? status : 200 });
    const result = await load();
    assert.equal(result.status, code);
    assert.doesNotMatch(await result.text(), /private-|registrations|mock/);
  }
  assert.equal((await (await fixture(t, {}, {})).load()).status, 503);
  assert.equal((await (await fixture(t, { status: () => 401 })).load()).status, 401);
});

test("the original large fixture still filters by fee status without counting team members", () => {
  const registrations = mockRegistrations().map(row => ({
    ...row, event: row.sport + "|" + row.category, teamName: row.team,
    paymentStatus: row.status === "Free" ? "not_required" : row.status.toLowerCase(),
  }));
  const report = {
    overall: { All: 1284, Paid: 674, Free: 512, Pending: 98 },
    bySport: [],
    registrations: registrationRows({ registrations }),
  };
  for (const status of ["All", "Paid", "Free", "Pending"]) {
    const result = filterRows(report, { status });
    assert.equal(result.mismatch, false);
    assert.equal(result.visible.length, report.overall[status]);
  }
});

test("both links and returning payment sessions show contacts matched by registration ID", async t => {
  const { origin, calls } = await fixture(t);
  const readReport = createReportReader({ origin, email: "demo@example.test", password: "fixture-only" });
  const site = "https://payments.example.test";
  const regular = randomBytes(32).toString("base64url");
  const staff = randomBytes(32).toString("base64url");
  const digest = value => createHash("sha256").update(value).digest("hex");
  const handle = createHandler({ origin: site, hash: digest(regular), staffHash: digest(staff), readReport });
  const request = (key, body = "sport=Chess&paymentStatus=total", cookie = "") => handle(new Request(site + "/api/registrations", {
    method: "POST", body, headers: { origin: site, "X-Dashboard": "payments", cookie,
      ...(key && { authorization: "Bearer " + key }) },
  }));
  const [full, shared] = await Promise.all([request(staff), request(regular)]);
  assert.equal(full.headers.get("set-cookie"), null);
  const data = await full.json();
  assert.equal(data.includeContacts, true);
  assert.equal(data.registrations.length, 2);
  for (const row of data.registrations) {
    assert.deepEqual(row.creator, { name: "Creator 2", mobile: "9000000002" });
    assert.equal(row.athletes[0].name, "Player " + row.id.slice(-1));
    assert.equal(row.athletes[1].mobile, "");
  }
  assert.doesNotMatch(JSON.stringify(data), /private-|userId|email/);
  const cookie = shared.headers.get("set-cookie").split(";")[0];
  const regularData = await shared.json();
  assert.equal(regularData.includeContacts, true);
  assert.deepEqual(regularData.registrations, data.registrations);
  assert.equal((await request(null)).status, 401);
  const callsForContacts = calls.filter(c => c.path.includes("/registrants"));
  assert.equal(callsForContacts.length, 2);
  for (const call of callsForContacts) {
    assert.equal(call.method, "GET");
    assert.equal(call.body, null);
    assert.match(call.path, /registrants\?page=[12]&limit=200&sport=Chess$/);
  }
  const found = await (await request(null, "query=9100000001", cookie)).json();
  assert.deepEqual(found.registrations.map(r => r.id), ["JSF-1"]);
});

test("a registrant outage preserves payments and reports missing details", async t => {
  const { origin } = await fixture(t, { status: c => c.path.includes("/registrants") ? 503 : 200 });
  const read = createReportReader({ origin, email: "demo@example.test", password: "fixture-only" });
  const report = await read("", { includeContacts: true });
  assert.equal(report.contactsUnavailable, true);
  assert.equal(report.registrations.length, 2);
  assert.equal(report.summary.Total, 2);
});

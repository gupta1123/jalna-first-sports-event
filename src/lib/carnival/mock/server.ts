/**
 * A pretend Carnival backend that lives in the browser, for trying the screens without a real server.
 * Only loaded when NEXT_PUBLIC_CARNIVAL_MOCK=1. Changes live in this tab's session storage; nothing leaves the browser.
 */
import type { JsonRecord } from "../types";
import publicJson from "./public.json";
import { scoringFor } from "../scoring";
import { currentScenario, STATE_KEY, type ScenarioName } from "./scenarios";

type Side = { id: string; name: string };
type Match = {
  a: Side;
  b: Side;
  winner: string;
  score: string;
  scoreData?: JsonRecord;
  scheduledAt?: string;
  court?: string;
  bye?: boolean;
};
type Bracket = { event: string; published: boolean; rounds: Match[][] };
type Entry = JsonRecord & { id: string; event: string; accountId: string; reviewStatus: string; paymentStatus: string; registrationStatus: string; fee: number; name: string };
type State = { registrations: Entry[]; brackets: Bracket[]; audit: JsonRecord[]; stage: string };

export class MockError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}
const fail = (message: string, status = 400): never => {
  throw new MockError(message, status);
};

const ADMIN = { _id: "mock-admin", id: "mock-admin", name: "Mock Organizer", email: "organizer@mock.test", mobile: "9999999999", role: "admin" };
const PLAYER = { _id: "mock-player", id: "mock-player", name: "Mock Participant", email: "player@mock.test", mobile: "9999999998", role: "user" };
const EMPTY: Side = { id: "", name: "" };

/* ---------- Starting data ---------- */

function entry(n: number, event: string, name: string, over: Partial<Entry> = {}): Entry {
  const fee = (over.fee as number | undefined) ?? 0;
  const [first, ...rest] = name.split(" ");
  return {
    id: `MOCK-${String(n).padStart(3, "0")}`,
    event,
    name,
    accountId: "mock-other",
    designatedContact: { name: `${name} (contact)`, mobile: "9000000000", email: "contact@mock.test" },
    contactRelationship: "athlete",
    fee,
    paymentStatus: fee ? "paid" : "not_required",
    registrationStatus: fee ? "confirmed_paid" : "confirmed_free",
    reviewStatus: "approved",
    eligibilityStatus: "eligible",
    createdAt: "2026-12-01T08:00:00Z",
    athletes: [{ athleteId: `MOCK-${n}-a1`, first, last: rest.join(" "), dob: "2000-01-01", mobile: "9000000001", gender: "male", photo: "mock-photo", ageProofKey: "mock-proof", ageProofReview: { status: "accepted" } }],
    ...over,
  } as Entry;
}

let counter = 0;
const people = (event: string, names: string[], over: Partial<Entry> = {}) => names.map((name) => entry(++counter, event, name, over));

/* Where "today" falls in each stage. Dates are relative, so a running event always has matches today. */
const DAY = 86_400_000;
const istDate = (offsetDays = 0) => new Date(Date.now() + 19_800_000 + offsetDays * DAY).toISOString().slice(0, 10);
const TIMELINE: Record<string, { stage: string; opens: number; closes: number; start: number; end: number }> = {
  before: { stage: "registration_not_started", opens: 10, closes: 40, start: 50, end: 52 },
  open: { stage: "registration_open", opens: -10, closes: 20, start: 30, end: 32 },
  closed: { stage: "registration_closed", opens: -40, closes: -5, start: 5, end: 7 },
  live: { stage: "event_running", opens: -40, closes: -10, start: -1, end: 1 },
  over: { stage: "event_over", opens: -50, closes: -20, start: -5, end: -3 },
};
const timelineOf = (scenario: ScenarioName) =>
  TIMELINE[{ "not-started": "before", closed: "closed", "closed-fresh": "closed", "closed-drawn": "closed", live: "live", participant: "live", over: "over" }[scenario as string] ?? "open"];

/** Every entry the pretend event has. Each category is a different case to try. */
function allEntries(): Entry[] {
  counter = 0;
  return [
    ...people("Table Tennis|Open Men", ["Rahul M", "Payal Gupta"], { fee: 500 }), // ready
    ...people("Table Tennis|Open Men", ["Test K"], { fee: 500, paymentStatus: "pending", registrationStatus: "submitted" }), // unpaid
    ...people("Table Tennis|Open Men", ["Test Hh"], { fee: 500, paymentStatus: "pending", registrationStatus: "submitted", reviewStatus: "pending_review" }),
    ...people("Chess|Open Combined", ["Asha Patil", "Vikram Rao"], { fee: 500, reviewStatus: "pending_review" }), // waiting for review
    ...people("Chess|Under-14 Boys", ["Solo Player"]), // too few
    ...people("Lawn Tennis|Open Men", ["Arjun S", "Bilal K", "Chetan P", "Dev R", "Esha T", "Farah N"], { fee: 500 }), // 6 players: 2 free passes
    ...people("Chess|Under-17 Boys", ["Gita L", "Hari O", "Isha V", "Jay M"]),
    ...people("Chess|Under-17 Girls", ["Kavya A", "Lata B", "Mira C", "Nisha D"]),
    ...people("Archery|Under-14 Boys", ["Omkar W", "Pranav X"]),
    ...people("Cricket|Open Men", ["Jalna Lions", "Krida Kings", "Marathwada XI", "City Strikers"], { fee: 1000 }),
    ...people("Basketball|Open Men", ["Hoop Heroes", "Court Crushers", "Dunk Dynasty", "Net Ninjas"], { fee: 1000 }),
    ...people("Kho-Kho|Under-14 Boys", ["Tigers", "Panthers", "Falcons"]), // 3 teams: 1 free pass
  ];
}

const byEvent = (regs: Entry[], event: string) => regs.filter((e) => e.event === event).map((e) => ({ id: e.id, name: e.name }));

/** A winning score that fits the sport, so the result looks like one the organizer would have typed. */
function sampleScore(event: string): JsonRecord {
  const scoring = scoringFor({ name: event.split("|")[0] });
  if (scoring.type === "sets") return { sets: Array.from({ length: Math.ceil(scoring.bestOf / 2) }, (_, i) => [11 - (i % 2), 6 + i]) };
  if (scoring.type === "points") return { points: [10, 7] };
  return {};
}

/** Plays the first `share` of a draw's matches, round by round, with side A winning. */
function playThrough(bracket: Bracket, share: number) {
  const total = bracket.rounds.flat().filter((m) => !m.bye).length;
  let left = Math.ceil(total * share);
  bracket.rounds.forEach((round, r) =>
    round.forEach((m, i) => {
      if (left > 0 && !m.bye && m.a.id && m.b.id && !m.winner) {
        recordResult(bracket, r, i, m.a.id, sampleScore(bracket.event));
        left--;
      }
    }),
  );
}

function initial(scenario: ScenarioName): State {
  const { stage } = timelineOf(scenario);
  if (scenario === "not-started" || scenario === "no-players") return { registrations: [], brackets: [], audit: [], stage };
  const regs = allEntries();
  const brackets: Bracket[] = [];

  if (scenario === "closed-fresh") {
    // Entries are final but nothing is drawn. More teams and players have not paid, so each blocker shows up.
    regs.forEach((e) => {
      if (["City Strikers", "Farah N", "Net Ninjas"].includes(e.name)) Object.assign(e, { paymentStatus: "pending", registrationStatus: "submitted" });
    });
  }

  if (scenario === "closed-drawn") {
    // Almost every category with two or more players is drawn. Stages are spread so each button shows:
    // drawn only, timed but private, and public. The rest still wait on a review or on players.
    const events = [...new Set(regs.map((e) => e.event))];
    let n = 0;
    events.forEach((event) => {
      const ok = new Set(regs.filter((e) => e.event === event && e.reviewStatus === "approved" && (!e.fee || e.paymentStatus === "paid")).map((e) => e.id));
      const list = byEvent(regs, event).filter((e) => ok.has(e.id));
      if (list.length < 2) return;
      const bracket = makeBracket(event, list);
      const step = n++ % 3;
      if (step >= 1) assignTimes(bracket, 2, istDate(5 + (n % 2)));
      if (step === 2) bracket.published = true;
      brackets.push(bracket);
    });
  }

  if (scenario === "closed") {
    // Entries are final. A few categories are already drawn, so each step of the work is visible.
    brackets.push(makeBracket("Chess|Under-17 Boys", byEvent(regs, "Chess|Under-17 Boys"))); // drawn, no times
    const girls = makeBracket("Chess|Under-17 Girls", byEvent(regs, "Chess|Under-17 Girls")); // published
    girls.published = true;
    assignTimes(girls, 1, istDate(5));
    const archery = makeBracket("Archery|Under-14 Boys", byEvent(regs, "Archery|Under-14 Boys")); // timed, not published
    assignTimes(archery, 1, istDate(5));
    brackets.push(girls, archery);
  }

  if (scenario === "live" || scenario === "over" || scenario === "participant") {
    // Everyone is settled, every category with two or more players is drawn, timed and published.
    regs.forEach((e) => {
      e.reviewStatus = "approved";
      if (e.fee) Object.assign(e, { paymentStatus: "paid", registrationStatus: "confirmed_paid" });
    });
    const events = [...new Set(regs.map((e) => e.event))];
    events.forEach((event, index) => {
      const list = byEvent(regs, event);
      if (list.length < 2) return;
      const bracket = makeBracket(event, list);
      bracket.published = true;
      assignTimes(bracket, 2, istDate(scenario === "over" ? -5 : index % 2 === 0 ? 0 : 1));
      playThrough(bracket, scenario === "over" ? 1 : index % 3 === 0 ? 0 : 0.5);
      brackets.push(bracket);
    });
    if (scenario === "participant")
      regs.forEach((e) => {
        if (e.event === "Archery|Under-14 Boys" || e.event === "Chess|Under-17 Girls") e.accountId = "mock-player";
      });
  }
  return { registrations: regs, brackets, audit: [], stage };
}

/* ---------- Draw logic (mirrors what the real server does) ---------- */

const pow2 = (n: number) => {
  let size = 2;
  while (size < n) size *= 2;
  return size;
};

function shuffle<T>(items: T[]): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function makeBracket(event: string, entrants: Side[]): Bracket {
  const size = pow2(entrants.length);
  const order = shuffle(entrants);
  const first: Match[] = [];
  let at = 0;
  for (let i = 0; i < size / 2; i++) {
    if (i < size - entrants.length) {
      const a = order[at++];
      first.push({ a, b: EMPTY, winner: a.id, score: "", bye: true });
    } else {
      first.push({ a: order[at++], b: order[at++], winner: "", score: "" });
    }
  }
  const rounds: Match[][] = [first];
  for (let n = size / 4; n >= 1; n /= 2) rounds.push(Array.from({ length: n }, () => ({ a: EMPTY, b: EMPTY, winner: "", score: "" })));
  const bracket = { event, published: false, rounds };
  refill(bracket);
  return bracket;
}

/** Later rounds are made of earlier winners. A changed pairing loses its old result. */
function refill(bracket: Bracket) {
  const names = new Map<string, string>();
  bracket.rounds[0].forEach((m) => [m.a, m.b].forEach((s) => s.id && names.set(s.id, s.name)));
  for (let r = 1; r < bracket.rounds.length; r++) {
    bracket.rounds[r].forEach((m, i) => {
      const from = (k: number): Side => {
        const id = bracket.rounds[r - 1][k]?.winner ?? "";
        return id ? { id, name: names.get(id) ?? id } : EMPTY;
      };
      const a = from(i * 2);
      const b = from(i * 2 + 1);
      if (m.a.id !== a.id || m.b.id !== b.id) Object.assign(m, { a, b, winner: "", score: "", scoreData: undefined });
    });
  }
}

const scoreText = (data?: JsonRecord): string => {
  if (!data) return "";
  if (data.walkover) return "Walkover";
  const sets = data.sets as [number, number][] | undefined;
  if (sets?.length) return sets.map(([x, y]) => `${x}-${y}`).join(", ");
  const points = data.points as [number, number] | undefined;
  return points ? `${points[0]}-${points[1]}` : String(data.note ?? "");
};

function recordResult(bracket: Bracket, round: number, match: number, winner: string, data?: JsonRecord) {
  const m = bracket.rounds[round]?.[match];
  if (!m) return fail("That match does not exist.", 404);
  if (winner && (!m.a.id || !m.b.id)) fail("Both players must be known before a result is entered.");
  if (winner && winner !== m.a.id && winner !== m.b.id) fail("The winner must be one of the two players.");
  Object.assign(m, { winner, score: winner ? scoreText(data) : "", scoreData: winner ? data : undefined });
  refill(bracket);
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Gives every match without a result a date, time and court. 45-minute slots, 07:30 to 18:00. */
function assignTimes(bracket: Bracket, courts: number, firstDay: string = istDate(1)) {
  const perDay = 14;
  let k = 0;
  for (const round of bracket.rounds)
    for (const m of round) {
      if (m.bye || m.winner) continue;
      const slot = Math.floor(k / courts);
      const day = Math.floor(slot / perDay);
      const minutes = 7 * 60 + 30 + (slot % perDay) * 45;
      const date = new Date(Date.parse(`${firstDay}T00:00:00Z`) + day * DAY).toISOString().slice(0, 10);
      m.scheduledAt = `${date}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}:00+05:30`;
      m.court = String((k % courts) + 1);
      k++;
    }
}

const playedCount = (b: Bracket) => b.rounds.flat().filter((m) => !m.bye && m.winner).length;
const isTimed = (b: Bracket) => b.rounds.flat().every((m) => m.bye || m.winner || m.scheduledAt);
const eligible = (s: State, event: string) =>
  s.registrations.filter((e) => e.event === event && e.reviewStatus === "approved" && e.registrationStatus !== "withdrawn" && (e.fee === 0 || e.paymentStatus === "paid"));

/* ---------- State ---------- */

let state: State | null = null;
let stateFor = "";
function load(scenario: ScenarioName): State {
  if (state && stateFor === scenario) return state;
  const saved = window.sessionStorage.getItem(STATE_KEY);
  state = saved ? (JSON.parse(saved) as State) : initial(scenario);
  stateFor = scenario;
  return state;
}
const save = (s: State) => window.sessionStorage.setItem(STATE_KEY, JSON.stringify(s));

const categories = publicJson.sports.flatMap((sport) => sport.categories);
const scheduleOf = (scenario: ScenarioName) => {
  const t = timelineOf(scenario);
  return {
    registrationOpensAt: `${istDate(t.opens)}T00:00:00+05:30`,
    registrationClosesAt: `${istDate(t.closes)}T23:59:59+05:30`,
    eventStartDate: istDate(t.start),
    eventEndDate: istDate(t.end),
    archiveAfterDays: 30,
  };
};

function publicPayload(s: State, scenario: ScenarioName, admin: boolean) {
  const sched = scheduleOf(scenario);
  const event = {
    ...publicJson.event,
    dates: { ...publicJson.event.dates, start: sched.eventStartDate, end: sched.eventEndDate },
    registration: { ...publicJson.event.registration, opensAt: sched.registrationOpensAt, closesAt: sched.registrationClosesAt, status: s.stage === "registration_open" ? "open" : "closed" },
    stage: s.stage,
    stageInfo: { stage: s.stage, forced: s.stage !== timelineOf(scenario).stage, message: "" },
  };
  return { ...publicJson, event, draws: s.brackets.filter((b) => b.published), admin };
}

/* ---------- Requests ---------- */

export async function mockRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const scenario = currentScenario();
  if (scenario === "slow") await new Promise((resolve) => setTimeout(resolve, 2000));
  if (scenario === "server-error") throw new MockError("Mock server error: the Sports Fest service returned an unexpected response.", 500);
  const s = load(scenario);
  const method = (init?.method ?? "GET").toUpperCase();
  const url = new URL(path || "/", "http://mock.local");
  const route = url.pathname === "/" ? "" : url.pathname;
  const admin = scenario !== "participant";
  const user = admin ? ADMIN : PLAYER;
  const out = (value: unknown) => JSON.parse(JSON.stringify(value)) as T;

  if (method === "GET") {
    if (route === "") return out(publicPayload(s, scenario, admin));
    if (route === "/me") return out({ account: user, registrations: s.registrations.filter((e) => e.accountId === user.id), admin });
    if (route === "/contact-relationships") return out({ contactRelationships: [{ value: "athlete", label: "Athlete / player" }, { value: "parent_guardian", label: "Parent / guardian" }] });
    if (route === "/registration-policy") return out({ consentPolicyVersion: "mock-v1", policyDocument: { url: "", fileName: "policy.pdf", contentType: "application/pdf", size: 0 } });
    if (route === "/athletes") {
      const find = (url.searchParams.get("search") ?? "").toLowerCase();
      const list = s.registrations.flatMap((e) => (e.athletes as JsonRecord[]).map((a) => ({ ...a, registrationId: e.id, event: e.event, reviewStatus: e.reviewStatus, paymentStatus: e.paymentStatus }))).filter((a) => JSON.stringify(a).toLowerCase().includes(find));
      return out({ athletes: list, total: list.length, page: 1, pages: 1 });
    }
    return fail("Mock: this endpoint is not simulated.", 404);
  }

  const data = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as JsonRecord;
  const action = String(data.action ?? "");
  if (action === "register" || action === "createPaymentOrder" || action === "verifyPayment" || action === "refreshPayment" || route)
    return fail("Mock mode: registration, payment and uploads are not simulated.");
  if (!admin) return fail("Admin role required.", 403);

  const event = String(data.event ?? "");
  const bracket = s.brackets.find((b) => b.event === event);
  const need = () => bracket ?? fail("There is no draw for this category.", 404);
  const entryOf = () => s.registrations.find((e) => e.id === data.id) ?? fail("Entry not found.", 404);
  const reason = String(data.reason ?? "").trim();
  const risky = (b: Bracket) => b.published || playedCount(b) > 0;
  const confirmRisk = (b: Bracket, text: string) => {
    if (risky(b) && data.acknowledge !== true) fail(text, 409);
    if (risky(b) && !reason) fail("A reason is required while the draw is published or has results.");
  };

  switch (action) {
    case "adminData":
      return out({
        registrations: s.registrations,
        brackets: s.brackets,
        settings: {},
        categoryRules: categories.map((c) => ({ ...c, approved: true })),
        eventStage: { stage: s.stage, automaticStage: timelineOf(scenario).stage, override: s.stage === timelineOf(scenario).stage ? null : s.stage, forced: s.stage !== timelineOf(scenario).stage, schedule: scheduleOf(scenario), archiveAt: `${istDate(40)}T00:00:00+05:30` },
        tournament: { showPrizes: true, dayStart: "07:30", dayEnd: "18:00", breakMinutes: 0 },
      });
    case "auditLogs":
      return out({ auditLogs: s.audit, total: s.audit.length, pages: 1 });
    case "reviewRegistration": {
      const e = entryOf();
      e.reviewStatus = data.decision === "approve" ? "approved" : "rejected";
      break;
    }
    case "withdraw":
      entryOf().registrationStatus = "withdrawn";
      break;
    case "reviewDocument": {
      const a = (entryOf().athletes as JsonRecord[]).find((x) => x.athleteId === data.athleteId);
      if (a) a[data.documentType === "age_proof" ? "ageProofReview" : "guardianConsentReview"] = { status: data.decision, reason: data.reason };
      break;
    }
    case "draw": {
      if (bracket) fail("A draw already exists for this category.");
      if (scenario === "old-rule") {
        if (s.registrations.some((e) => e.event === event && e.reviewStatus === "pending_review" && e.registrationStatus !== "withdrawn")) fail("Finish eligibility reviews before generating the draw.");
        if (s.registrations.some((e) => e.event === event && e.reviewStatus === "approved" && e.registrationStatus !== "withdrawn" && e.fee > 0 && e.paymentStatus !== "paid"))
          fail("Complete payment or withdraw pending-payment entries before generating the draw.");
      }
      const list = eligible(s, event);
      if (list.length < 2 || list.length > 128) fail("A draw needs 2–128 confirmed entries.");
      s.brackets.push(makeBracket(event, list.map((e) => ({ id: e.id, name: e.name }))));
      break;
    }
    case "redraw": {
      const b = need();
      if (playedCount(b) > 0) fail("Matches have been played. Clear the draw to change who plays whom.", 409);
      confirmRisk(b, "Participants can already see this draw. Confirm to draw again.");
      const next = makeBracket(event, eligible(s, event).map((e) => ({ id: e.id, name: e.name })));
      b.rounds = next.rounds;
      b.published = false;
      break;
    }
    case "swapEntrants": {
      const b = need();
      if (playedCount(b) > 0) fail("Matches have been played. Clear the draw to change who plays whom.", 409);
      confirmRisk(b, "Participants can already see this draw. Confirm to swap.");
      const spots = b.rounds[0].flatMap((m) => [m.a, m.b]).filter((x) => x.id);
      const x = spots.find((p) => p.id === data.a);
      const y = spots.find((p) => p.id === data.b);
      if (!x || !y) fail("Both players must be in round 1.");
      else [x.id, x.name, y.id, y.name] = [y.id, y.name, x.id, x.name];
      b.rounds[0].forEach((m) => m.bye && (m.winner = m.a.id));
      refill(b);
      break;
    }
    case "schedule": {
      const b = need();
      const courts = Number(data.courts);
      if (!Number.isInteger(courts) || courts < 1 || courts > 16) fail("Courts must be between 1 and 16.");
      if (risky(b) && data.acknowledge !== true) fail("Participants can already see this draw. Confirm to change times.", 409);
      assignTimes(b, courts, s.stage === "event_running" ? istDate(0) : istDate(1));
      break;
    }
    case "matchTime": {
      const b = need();
      if (b.published && !reason) fail("A reason is required while the draw is published.");
      const m = b.rounds[Number(data.round)]?.[Number(data.match)] ?? fail("That match does not exist.", 404);
      const clash = b.rounds.flat().some((o) => o !== m && !o.winner && o.scheduledAt === data.time && o.court === String(data.court));
      if (clash && data.acknowledge !== true) fail("Another match is at this time and court.", 409);
      Object.assign(m, { scheduledAt: String(data.time), court: String(data.court) });
      break;
    }
    case "publish": {
      const b = need();
      if (data.published === true && !isTimed(b)) fail("Give every match a time before publishing.");
      b.published = data.published === true;
      break;
    }
    case "result": {
      const b = need();
      recordResult(b, Number(data.round), Number(data.match), String(data.winner ?? ""), data.scoreData as JsonRecord | undefined);
      // Like the server: the draw remembers the match length the scorer chose.
      if (data.winner && typeof data.bestOf === "number") (b as unknown as { bestOf: number }).bestOf = data.bestOf;
      break;
    }
    case "clearDraw": {
      const b = need();
      confirmRisk(b, `This removes the draw${playedCount(b) ? ` and ${playedCount(b)} result(s)` : ""}. Confirm to continue.`);
      s.brackets.splice(s.brackets.indexOf(b), 1);
      break;
    }
    case "eventStage":
      s.stage = data.stage === "auto" ? timelineOf(scenario).stage : String(data.stage);
      break;
    case "eventSchedule":
    case "settings":
    case "categoryRules":
    case "sportSave":
    case "categorySave":
    case "tournamentSettings":
      break;
    default:
      return fail(`Mock: the "${action}" action is not simulated.`);
  }
  s.audit.unshift({ id: `log-${s.audit.length + 1}`, action, actorName: ADMIN.name, event, registrationId: data.id, reason, createdAt: new Date().toISOString() });
  save(s);
  return out({ ok: true });
}

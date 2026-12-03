// Explicit, in-memory fixture service for local browser verification only.
// It is never imported by the app and does not contact the real Carnival API.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const publicData = JSON.parse(readFileSync(new URL("./carnival-public.json", import.meta.url), "utf8"));
const categories = publicData.sports.flatMap((sport) => sport.categories);
const users = { "fixture-admin": { _id: "fixture-admin", id: "fixture-admin", firstName: "Test", lastName: "Organizer", name: "Test Organizer", email: "admin@carnival.test", mobile: "9999999999", role: "admin", teams: [] }, "fixture-participant": { _id: "fixture-participant", id: "fixture-participant", firstName: "Test", lastName: "Participant", name: "Test Participant", email: "participant@carnival.test", mobile: "9999999998", role: "user", teams: [] } };
let sequence = 3;
const registrations = [1, 2].map((number) => ({ id: `JSC-TEST-${number}`, event: "Chess|Open Combined", name: `Test Entry ${number}`, accountId: "fixture-participant", designatedContact: users["fixture-participant"], contactRelationship: "athlete", fee: 500, paymentStatus: "paid", registrationStatus: "confirmed_paid", reviewStatus: "pending_review", eligibilityStatus: "pending", createdAt: "2026-11-30T08:00:00Z", athletes: [{ athleteId: `athlete-${number}`, first: "Test", last: `Athlete ${number}`, dob: "2000-01-01", mobile: "9999999998", gender: "male", photo: `photo-${number}`, ageProofKey: `proof-${number}`, ageProofReview: { status: "pending" } }] }));
const brackets = [];
const auditLogs = [];
const settings = {};
let policyVersion = "fixture-policy-v1";
let policyDocument = { url: "/api/carnival/v1/registration-policy/document", fileName: "test-policy.pdf", contentType: "application/pdf", size: 100 };
const log = (action, payload) => auditLogs.unshift({ id: `log-${auditLogs.length + 1}`, action, actorName: "Test Organizer", registrationId: payload.id, event: payload.event, reason: payload.reason, createdAt: new Date().toISOString() });
const send = (res, value, status = 200) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(value)); };
const fail = (res, message, status = 400) => send(res, { error: message }, status);
const server = createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && /^http:\/\/(localhost|127\.0\.0\.1):300[01]$/.test(origin)) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Access-Control-Allow-Credentials", "true"); res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type"); res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS"); }
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
  const url = new URL(req.url, "http://127.0.0.1");
  const chunks = []; for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  let data = {};
  if (req.headers["content-type"]?.startsWith("application/json")) { try { data = JSON.parse(body.toString()); } catch { return fail(res, "Invalid JSON"); } }
  const token = req.headers.authorization?.replace(/^Bearer /, "");
  const user = users[token];
  const admin = user?.role === "admin";
  if (url.pathname === "/api/auth/login") { const id = data.email === "admin@carnival.test" ? "fixture-admin" : data.email === "participant@carnival.test" ? "fixture-participant" : ""; if (!id || data.password !== "fixture-password") return fail(res, "Invalid fixture credentials", 401); return send(res, { token: id, user: users[id], message: "Fixture login" }); }
  if (url.pathname === "/api/users/me") return user ? send(res, { user }) : fail(res, "Not signed in", 401);
  const path = url.pathname.replace(/^\/api\/carnival\/v1/, "");
  if (!path && req.method === "GET") return send(res, { ...publicData, sports: publicData.sports.map((sport) => ({ ...sport, categories: sport.categories.map((c) => ({ ...c, ...settings[c.event], registrationOpen: !settings[c.event]?.closed })) })), draws: brackets.filter((bracket) => bracket.published), admin });
  if (path === "/sports" || path.startsWith("/sports/")) return send(res, path === "/sports" ? { sports: publicData.sports } : { sport: publicData.sports[0], categories });
  if (!user) return fail(res, "Fixture sign-in required", 401);
  const own = registrations.filter((entry) => entry.accountId === user.id);
  if (path === "/me") return send(res, { account: user, registrations: own, admin });
  if (path === "/contact-relationships") return send(res, { contactRelationships: [{ value: "athlete", label: "Athlete / player" }, { value: "parent_guardian", label: "Parent / guardian" }, { value: "team_captain", label: "Team captain" }, { value: "coach", label: "Coach" }] });
  if (path === "/registration-policy" && req.method === "GET") return send(res, { consentPolicyVersion: policyVersion, policyDocument });
  if (path === "/registration-policy" && req.method === "PUT") { if (!admin) return fail(res, "Admin required", 403); policyVersion = body.toString().match(/name="version"\r\n\r\n([^\r]+)/)?.[1] ?? policyVersion; log("policy_updated", {}); return send(res, { ok: true, consentPolicyVersion: policyVersion, policyDocument }); }
  if (req.method === "GET" && (path.includes("registration-policy/document") || path.startsWith("/age-proofs/") || path.startsWith("/guardian-consents/") || path.startsWith("/photos"))) { res.writeHead(200, { "Content-Type": "application/pdf" }); res.end("%PDF-1.4\n% Local fixture document\n%%EOF"); return; }
  if (req.method === "POST" && ["/photos", "/age-proofs", "/guardian-consents"].includes(path)) return send(res, { key: `fixture-file-${Date.now()}`, kind: path === "/age-proofs" ? "age_proof" : "guardian_consent" });
  if (path === "/athletes") { const list = (admin ? registrations : own).flatMap((entry) => entry.athletes.map((athlete) => ({ ...athlete, registrationId: entry.id, event: entry.event, reviewStatus: entry.reviewStatus, paymentStatus: entry.paymentStatus }))).filter((athlete) => JSON.stringify(athlete).toLowerCase().includes((url.searchParams.get("search") ?? "").toLowerCase())); return send(res, { athletes: list, total: list.length, page: 1, pages: 1 }); }
  if (path.startsWith("/athletes/")) {
    const athleteId = path.split("/")[2];
    const entry = registrations.find((item) => item.athletes.some((athlete) => athlete.athleteId === athleteId));
    if (!entry || (!admin && entry.accountId !== user.id)) return fail(res, "Athlete not found", 404);
    const athlete = entry.athletes.find((item) => item.athleteId === athleteId);
    if (req.method === "PATCH") Object.assign(athlete, data.changes);
    if (req.method === "PUT") { const kind = path.split("/")[3]; if (kind === "photo") athlete.photo = `new-photo-${Date.now()}`; else athlete[kind === "age-proof" ? "ageProofReview" : "guardianConsentReview"] = { status: "pending" }; }
    if (req.method === "DELETE") entry.athletes = entry.athletes.filter((item) => item.athleteId !== athleteId);
    entry.reviewStatus = "pending_review";
    return send(res, { ok: true, athleteId, reviewStatus: "pending_review" });
  }
  if (path || req.method !== "POST") return fail(res, "Fixture endpoint not found", 404);
  if (data.action === "register") {
    const category = categories.find((item) => item.event === data.event);
    if (!category || !Array.isArray(data.players) || data.players.length < category.rosterMin || data.players.length > category.rosterMax) return fail(res, "Wrong roster size");
    const categoryFee = settings[data.event]?.fee ?? category.fee;
    const entry = { ...data, id: `JSC-TEST-${sequence++}`, accountId: user.id, designatedContact: user, fee: categoryFee, paymentStatus: categoryFee ? "pending" : "not_required", registrationStatus: "submitted", reviewStatus: "pending_review", createdAt: new Date().toISOString(), athletes: data.players.map((player, index) => ({ ...player, athleteId: `athlete-new-${sequence}-${index}`, ageProofReview: { status: "pending" }, guardianConsentReview: { status: player.guardianConsentKey ? "pending" : "not_required" } })) };
    registrations.push(entry); return send(res, { ok: true, id: entry.id, fee: entry.fee, paymentStatus: entry.paymentStatus, athletes: entry.athletes });
  }
  if (["createPaymentOrder", "verifyPayment"].includes(data.action)) return fail(res, "Payments are disabled in the local browser fixture. No charges can be made.");
  if (!admin) return fail(res, "Admin role required", 403);
  const entry = registrations.find((item) => item.id === data.id);
  const bracket = brackets.find((item) => item.event === data.event);
  switch (data.action) {
    case "adminData": return send(res, { registrations, brackets, settings, categoryRules: categories.map((category) => ({ ...category, approved: category.rulesApproved })) });
    case "auditLogs": { const filtered = auditLogs.filter((item) => JSON.stringify(item).toLowerCase().includes((data.search ?? "").toLowerCase()) && (!data.logAction || item.action === data.logAction)); return send(res, { auditLogs: filtered, total: filtered.length, pages: 1 }); }
    case "reviewDocument": { if (!entry) return fail(res, "Entry not found", 404); const athlete = entry.athletes.find((item) => item.athleteId === data.athleteId); if (!athlete) return fail(res, "Athlete not found", 404); athlete[data.documentType === "age_proof" ? "ageProofReview" : "guardianConsentReview"] = { status: data.decision, reason: data.reason }; break; }
    case "reviewRegistration": if (!entry) return fail(res, "Entry not found", 404); if (data.decision === "approve" && entry.athletes.some((athlete) => athlete.ageProofReview.status !== "accepted")) return fail(res, "Accept age proof for every athlete before approving this entry."); entry.reviewStatus = data.decision === "approve" ? "approved" : "rejected"; break;
    case "editRoster": if (!entry) return fail(res, "Entry not found", 404); Object.assign(entry.athletes.find((athlete) => athlete.athleteId === data.athleteId), data.changes); entry.reviewStatus = "pending_review"; break;
    case "withdraw": if (!entry) return fail(res, "Entry not found", 404); entry.registrationStatus = "withdrawn"; break;
    case "settings": settings[data.key] = { ...settings[data.key], ...data.value }; break;
    case "categoryRules": Object.assign(categories.find((category) => category.event === data.event), data.rules, { rulesApproved: data.rules.approved }); break;
    case "draw": { const eligible = registrations.filter((item) => item.event === data.event && item.reviewStatus === "approved" && (item.fee === 0 || item.paymentStatus === "paid")); if (eligible.length < 2) return fail(res, "At least two eligible entries are required."); brackets.push({ event: data.event, published: false, rounds: [[{ a: { id: eligible[0].id, name: eligible[0].name }, b: { id: eligible[1].id, name: eligible[1].name }, winner: "", score: "" }]] }); break; }
    case "schedule": if (!bracket) return fail(res, "No draw"); bracket.rounds[0][0].scheduledAt = "2027-01-08T09:00:00+05:30"; break;
    case "result": if (!bracket) return fail(res, "No draw"); Object.assign(bracket.rounds[data.round][data.match], { winner: data.winner, score: data.score }); break;
    case "publish": if (!bracket) return fail(res, "No draw"); bracket.published = data.published; break;
    case "clearDraw": if (bracket) brackets.splice(brackets.indexOf(bracket), 1); break;
    default: return fail(res, "Unsupported fixture action");
  }
  log(data.action, data); return send(res, { ok: true, reviewStatus: entry?.reviewStatus });
});
server.listen(Number(process.env.CARNIVAL_FIXTURE_PORT ?? 5010), "127.0.0.1", () => console.log(`Carnival fixture: http://127.0.0.1:${server.address().port} (in-memory test data only)`));

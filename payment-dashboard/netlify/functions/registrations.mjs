import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createReportReader, DashboardError } from "../../carnival.mjs";

export const config = { path: "/api/registrations" };

const cookieName = "__Host-payments";
const lifetime = 30 * 24 * 60 * 60;
const privateLink = "This link is incomplete or expired. Ask the sender to use Share on the dashboard.";

function equal(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// Rotating the access hash also invalidates every outstanding session.
function signature(hash, expires) {
  return createHmac("sha256", hash).update("payments:" + expires).digest("base64url");
}

function hasSession(request, hash, now) {
  const cookie = request.headers.get("cookie")?.split(/;\s*/).find(c => c.startsWith(cookieName + "="));
  if (!cookie) return false;
  const [expires, mac] = cookie.slice(cookieName.length + 1).split(".");
  return Boolean(mac && Number(expires) > now && equal(signature(hash, expires), mac));
}

export function createHandler({ origin, hash, staffHash, readReport, clock = Date.now }) {
  return async request => {
    const headers = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
    const reply = (status, data) => Response.json(data, { status, headers });
    if (request.method !== "POST") return reply(405, { error: "POST required." });
    if (!origin || new URL(request.url).origin !== origin || request.headers.get("origin") !== origin ||
        request.headers.get("x-dashboard") !== "payments" || !/^[a-f0-9]{64}$/.test(hash ?? "")) {
      return reply(403, { error: privateLink });
    }

    const now = Math.floor(clock() / 1000);
    const authorization = request.headers.get("authorization");
    let staff = false;
    if (authorization) {
      const key = /^Bearer ([\w-]{43})$/.exec(authorization)?.[1];
      const digest = key && createHash("sha256").update(key).digest("hex");
      staff = Boolean(digest && staffHash && staffHash !== hash && equal(digest, staffHash));
      if (!staff && (!digest || !equal(digest, hash))) {
        return reply(401, { error: privateLink });
      }
    } else if (!hasSession(request, hash, now)) {
      return reply(401, { error: privateLink });
    }
    // A staff link never upgrades a browser cookie or the ordinary payment link.
    if (!staff) {
      const expires = now + lifetime;
      headers.set("Set-Cookie", cookieName + "=" + expires + "." + signature(hash, expires) +
        "; Max-Age=" + lifetime + "; Path=/; Secure; HttpOnly; SameSite=Strict");
    }
    try {
      const body = await request.text();
      if (body.length > 10000) return reply(413, { error: "Filters too long." });
      return reply(200, await readReport(body, { staff }));
    } catch (error) {
      if (error instanceof DashboardError) return reply(error.status, { error: error.message });
      return reply(502, { error: "Couldn’t load the Sports Fest payment report." });
    }
  };
}

export default createHandler({
  origin: process.env.URL,
  hash: process.env.DASHBOARD_ACCESS_HASH,
  staffHash: process.env.DASHBOARD_STAFF_HASH,
  readReport: createReportReader({
    email: process.env.DASHBOARD_LOGIN_EMAIL,
    password: process.env.DASHBOARD_LOGIN_PASSWORD,
  }),
});

import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createReportReader, DashboardError } from "./carnival.mjs";

// Serve only dashboard assets. The account and token stay on the server.
const assets = new Map([
  ["/", "index.html", "text/html"],
  ["/favicon.svg", "favicon.svg", "image/svg+xml"],
  ["/style.css", "style.css", "text/css"],
  ["/dashboard.mjs", "dashboard.mjs", "text/javascript"],
  ["/payments.mjs", "payments.mjs", "text/javascript"],
].map(([path, file, type]) => [path, {
  body: readFileSync(new URL("./public/" + file, import.meta.url)),
  type: type + "; charset=utf-8",
}]));

export function createDashboard({
  DASHBOARD_LOGIN_EMAIL: email,
  DASHBOARD_LOGIN_PASSWORD: password,
  NEXT_PUBLIC_API_BASE_URL: origin,
} = process.env) {
  const readReport = createReportReader({ origin, email, password });

  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const path = req.url.split("?")[0];
    const asset = assets.get(path);
    if (req.method === "GET" && asset) {
      res.writeHead(200, { "Content-Type": asset.type });
      return res.end(asset.body);
    }
    function reply(status, body) {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    }
    if (path !== "/api/registrations" || req.method !== "POST") {
      return reply(404, { error: "Not found" });
    }
    // This auto-login display is local. Do not expose registration names
    // via a public hostname or allow another origin to trigger reads.
    const host = req.headers.host ?? "";
    const local = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(host);
    if (!local || req.headers["x-dashboard"] !== "payments" ||
        (req.headers.origin && req.headers.origin !== "http://" + host) ||
        req.headers["sec-fetch-site"] === "cross-site") {
      return reply(403, { error: "Open the local payment dashboard to continue." });
    }
    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 10000) return reply(413, { error: "Filters too long." });
      }
      return reply(200, await readReport(body, { includeContacts: true }));
    } catch (error) {
      if (error instanceof DashboardError) return reply(error.status, { error: error.message });
      return reply(502, { error: "Couldn’t load the Sports Fest payment report." });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 3002);
  const host = "127.0.0.1";
  createDashboard().listen(port, host, () => {
    console.log("Payment dashboard running at http://" + host + ":" + port);
  });
}

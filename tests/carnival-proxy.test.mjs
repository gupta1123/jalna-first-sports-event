import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { forwardCarnivalRequest } from "../src/lib/carnival/proxy.ts";

let server;
let base;
let lastRequest;
test.before(async () => {
  server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    lastRequest = {
      url: req.url,
      method: req.method,
      headers: req.headers,
      body: Buffer.concat(chunks),
    };
    if (req.url.includes("age-proofs/private-file")) {
      res.writeHead(200, {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="proof.pdf"',
      });
      res.end("%PDF-test");
      return;
    }
    if (req.url.includes("athletes/missing")) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Athlete not found." }));
      return;
    }
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Set-Cookie": "should-not-leak=1",
    });
    res.end(JSON.stringify({ ok: true, url: req.url }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => server.close(resolve)));

const request = (path, init = {}) =>
  new Request(`http://localhost:3000/api/carnival/v1${path}`, init);
const auth = { cookie: "ss_token=test-jwt", origin: "http://localhost:3000" };

test("public data is accessible, with private caching and no upstream cookies", async () => {
  const response = await forwardCarnivalRequest(request(""), [], base);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal(lastRequest.headers.authorization, undefined);
});

test("private data and mutations require login; mock login cannot be proxied", async () => {
  assert.equal(
    (await forwardCarnivalRequest(request("/me"), ["me"], base)).status,
    401,
  );
  assert.equal(
    (await forwardCarnivalRequest(request("?document=private"), [], base))
      .status,
    401,
  );
  assert.equal(
    (
      await forwardCarnivalRequest(
        request("", { method: "POST", body: "{}" }),
        [],
        base,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await forwardCarnivalRequest(
        request("/dev/login"),
        ["dev", "login"],
        base,
      )
    ).status,
    404,
  );
});

test("admin review payload and bearer token reach the exact Carnival namespace", async () => {
  const payload = {
    action: "reviewRegistration",
    id: "JSC-TEST",
    decision: "approve",
  };
  const response = await forwardCarnivalRequest(
    request("", {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify(payload),
    }),
    [],
    base,
  );
  assert.equal(response.status, 200);
  assert.equal(lastRequest.url, "/api/carnival/v1");
  assert.equal(lastRequest.headers.authorization, "Bearer test-jwt");
  assert.deepEqual(JSON.parse(lastRequest.body.toString()), payload);
});

test("same-origin requests work when Next's internal URL differs from the browser Host", async () => {
  const response = await forwardCarnivalRequest(
    request("", {
      method: "POST",
      headers: {
        ...auth,
        host: "127.0.0.1:3000",
        origin: "http://127.0.0.1:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        action: "reviewRegistration",
        id: "JSC-TEST",
        decision: "approve",
      }),
    }),
    [],
    base,
  );
  assert.equal(response.status, 200);
  const rejected = await forwardCarnivalRequest(
    request("", {
      method: "POST",
      headers: {
        ...auth,
        host: "127.0.0.1:3000",
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({ action: "reviewRegistration" }),
    }),
    [],
    base,
  );
  assert.equal(rejected.status, 403);
});

test("cross-origin changes, unknown actions, and path escapes are rejected", async () => {
  assert.equal(
    (
      await forwardCarnivalRequest(
        request("", {
          method: "POST",
          headers: {
            ...auth,
            origin: "https://untrusted.example",
            "content-type": "application/json",
          },
          body: JSON.stringify({ action: "reviewRegistration" }),
        }),
        [],
        base,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await forwardCarnivalRequest(
        request("", {
          method: "POST",
          headers: { ...auth, "content-type": "application/json" },
          body: JSON.stringify({ action: "adminLogin" }),
        }),
        [],
        base,
      )
    ).status,
    400,
  );
  assert.equal(
    (await forwardCarnivalRequest(request("/sports/x"), ["..", "x"], base))
      .status,
    400,
  );
});

test("private files retain their content type without exposing credentials", async () => {
  const response = await forwardCarnivalRequest(
    request("/age-proofs/private-file", { headers: auth }),
    ["age-proofs", "private-file"],
    base,
  );
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.equal(
    response.headers.get("content-disposition"),
    'inline; filename="proof.pdf"',
  );
  assert.equal(await response.text(), "%PDF-test");
});

test("multipart uploads preserve file bytes and policy fields", async () => {
  const form = new FormData();
  form.set(
    "file",
    new Blob(["%PDF-policy"], { type: "application/pdf" }),
    "policy.pdf",
  );
  form.set("version", "test-v2");
  form.set("reason", "Test policy replacement");
  const response = await forwardCarnivalRequest(
    request("/registration-policy", {
      method: "PUT",
      headers: auth,
      body: form,
    }),
    ["registration-policy"],
    base,
  );
  assert.equal(response.status, 200);
  assert.match(
    lastRequest.headers["content-type"],
    /^multipart\/form-data; boundary=/,
  );
  assert.match(lastRequest.body.toString(), /%PDF-policy/);
  assert.match(lastRequest.body.toString(), /test-v2/);
});

test("athlete filters are forwarded and backend error messages are preserved", async () => {
  await forwardCarnivalRequest(
    request("/athletes?search=Test&ageProofStatus=rejected&page=2", {
      headers: auth,
    }),
    ["athletes"],
    base,
  );
  assert.equal(
    lastRequest.url,
    "/api/carnival/v1/athletes?search=Test&ageProofStatus=rejected&page=2",
  );
  const response = await forwardCarnivalRequest(
    request("/athletes/missing", { headers: auth }),
    ["athletes", "missing"],
    base,
  );
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Athlete not found." });
});
